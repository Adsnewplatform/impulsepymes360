import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'
import { finalizeOrderPayment } from '@/lib/services/order-completion'
import { payphoneConfigured, getPayPhoneTransaction } from '@/lib/services/payphone'

// POST /api/payments/payphone/webhook — notificación servidor→servidor de PayPhone.
//
// Opcional: se configura la URL https://dimarclub.com/api/payments/payphone/webhook
// en el panel de negocio de PayPhone. Es un respaldo del flujo de retorno
// (?pago=payphone) por si el teléfono del cliente no vuelve al sitio.
// Nunca se confía en el cuerpo del webhook: la verdad se re-consulta a la API
// de PayPhone. Idempotente: si el pago ya está aprobado no vuelve a ejecutar nada.
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return NextResponse.json({ ok: false, error: 'cuerpo inválido' }, { status: 400 })

    // PayPhone puede enviar distintas formas según canal; extraemos con defensas
    const clientTxId =
      (typeof body.clientTransactionId === 'string' && body.clientTransactionId) ||
      (typeof body.client_transaction_id === 'string' && body.client_transaction_id) ||
      (typeof body.transactionId === 'string' && body.transactionId) ||
      (typeof body.id === 'string' && body.id) ||
      null
    const reference = typeof body.reference === 'string' ? body.reference : null
    const rawStatus = String(body.transactionStatus || body.status || '').toLowerCase()

    if (!clientTxId && !reference) {
      return NextResponse.json({ ok: true, handled: false, reason: 'sin identificadores' })
    }

    await ensurePaymentTable()

    let payment: { id: string; orderId: string; method: string; status: string; gatewayTxId: string | null } | null = null
    if (clientTxId) {
      payment = await db.payment.findFirst({ where: { gatewayTxId: clientTxId } })
    }
    if (!payment && reference) {
      payment = await db.payment.findUnique({ where: { orderId: reference } })
    }
    if (!payment || payment.method !== 'PAYPHONE') {
      return NextResponse.json({ ok: true, handled: false, reason: 'pago no encontrado' })
    }
    if (payment.status === 'APPROVED') {
      return NextResponse.json({ ok: true, handled: true, already: true })
    }

    // Doble verificación contra la API de PayPhone (nunca confiar solo en el webhook)
    const txId = clientTxId || payment.gatewayTxId
    if (!txId) return NextResponse.json({ ok: true, handled: false, reason: 'sin txId' })

    const tx = await getPayPhoneTransaction(txId)
    await db.payment
      .update({
        where: { id: payment.id },
        data: { gatewayData: JSON.stringify({ webhook: body, tx: tx.raw }).slice(0, 4000) },
      })
      .catch(() => null)

    if (tx.approved) {
      await db.payment.update({
        where: { id: payment.id },
        data: { status: 'APPROVED', gatewayTxId: txId },
      })
      const result = await finalizeOrderPayment(payment.orderId)
      return NextResponse.json({ ok: true, handled: true, approved: true, orderNumber: result.orderNumber })
    }

    const statusLower = tx.status.toLowerCase()
    const canceled = ['canceled', 'cancelled', 'rejected', 'denied', 'declined'].some((s) =>
      statusLower.includes(s)
    ) || ['canceled', 'cancelled', 'rejected', 'denied', 'declined'].includes(rawStatus)

    if (canceled && payment.status === 'PENDING') {
      await db.payment.update({
        where: { id: payment.id },
        data: { status: 'REJECTED', gatewayTxId: txId },
      })
      await db.order
        .update({ where: { id: payment.orderId }, data: { status: 'CANCELLED', paymentStatus: 'UNPAID' } })
        .catch(() => null)
      return NextResponse.json({ ok: true, handled: true, canceled: true })
    }

    // Aún pendiente en PayPhone → no hacemos nada
    return NextResponse.json({ ok: true, handled: true, status: tx.status })
  } catch (err: any) {
    // Respondemos 200 para evitar reintentos infinitos de PayPhone; el detalle va al log
    console.error('[payments/payphone/webhook] error:', err?.message || err)
    return NextResponse.json({ ok: false, error: 'error interno' }, { status: 200 })
  }
}
