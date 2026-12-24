import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'
import { finalizeOrderPayment } from '@/lib/services/order-completion'
import { payphoneConfigured, getPayPhoneTransaction } from '@/lib/services/payphone'

// POST /api/payments/payphone/confirm — validación del pago tras el redirect
// de PayPhone (/?pago=payphone&order=...). No requiere sesión: el cliente
// vuelve de la pasarela; la verdad se consulta a la API de PayPhone, nunca al
// cliente. Idempotente: si el pago ya está aprobado no vuelve a ejecutar nada.
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const { orderId, clientTransactionId } = body as {
      orderId: string
      clientTransactionId?: string
    }

    if (!orderId) return NextResponse.json({ error: 'Falta orderId' }, { status: 400 })
    if (!payphoneConfigured()) {
      return NextResponse.json({ error: 'PayPhone no está configurado' }, { status: 400 })
    }

    await ensurePaymentTable()
    const payment = await db.payment.findUnique({ where: { orderId } })
    if (!payment || payment.method !== 'PAYPHONE') {
      return NextResponse.json({ error: 'No hay pago PayPhone para esta orden' }, { status: 404 })
    }
    if (payment.status === 'APPROVED') {
      return NextResponse.json({ success: true, already: true, orderNumber: payment.orderId })
    }
    if (payment.status === 'REJECTED') {
      return NextResponse.json({ success: false, status: 'REJECTED' }, { status: 402 })
    }

    const txId = clientTransactionId || payment.gatewayTxId
    if (!txId) {
      return NextResponse.json({ error: 'Falta el id de transacción' }, { status: 400 })
    }

    const tx = await getPayPhoneTransaction(txId)
    await db.payment
      .update({
        where: { orderId },
        data: { gatewayData: JSON.stringify(tx.raw).slice(0, 4000) },
      })
      .catch(() => null)

    if (!tx.approved) {
      return NextResponse.json(
        { success: false, status: tx.status, error: 'El pago aún no aparece aprobado en PayPhone' },
        { status: 402 }
      )
    }

    await db.payment.update({
      where: { orderId },
      data: { status: 'APPROVED', gatewayTxId: txId },
    })

    const result = await finalizeOrderPayment(orderId)
    if (!result.ok) {
      return NextResponse.json({ error: result.error || 'Error al confirmar la orden' }, { status: 500 })
    }

    return NextResponse.json({ success: true, orderNumber: result.orderNumber, warning: result.warning })
  } catch (err: any) {
    console.error('[payments/payphone/confirm] error:', err?.message || err)
    return NextResponse.json(
      { error: 'No pudimos validar el pago con PayPhone. Si ya pagaste, contáctanos y lo revisamos.' },
      { status: 502 }
    )
  }
}
