import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/security/auth'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'
import { finalizeOrderPayment } from '@/lib/services/order-completion'
import { PAYMENT_INSTRUCTIONS_KEY } from '@/lib/services/payment-config'

async function requireAdmin() {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth
  if (auth.role !== 'ADMIN' && auth.role !== 'SADMIN') {
    return NextResponse.json({ error: 'Solo administradores' }, { status: 403 })
  }
  return auth
}

// GET /api/admin/payments — lista de cobros para el módulo Cobros (admin).
export async function GET() {
  const auth = await requireAdmin()
  if (auth instanceof NextResponse) return auth

  await ensurePaymentTable()
  const payments = await db.payment.findMany({
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      order: {
        include: { user: { select: { name: true, email: true, phone: true } } },
      },
    },
  })

  return NextResponse.json({
    ok: true,
    payments: payments.map((p) => ({
      id: p.id,
      orderId: p.orderId,
      orderNumber: p.order?.orderNumber,
      buyerName: p.order?.user?.name,
      buyerEmail: p.order?.user?.email,
      buyerPhone: p.order?.user?.phone,
      method: p.method,
      status: p.status,
      amount: p.amount,
      reference: p.reference,
      payerName: p.payerName,
      receiptUrl: p.receiptUrl,
      reviewNote: p.reviewNote,
      reviewedAt: p.reviewedAt,
      gatewayTxId: p.gatewayTxId,
      orderStatus: p.order?.status,
      paymentStatus: p.order?.paymentStatus,
      createdAt: p.createdAt,
    })),
  })
}

// POST /api/admin/payments — validar/rechazar un cobro, o guardar las
// instrucciones de transferencia que ve el cliente en el checkout.
export async function POST(req: NextRequest) {
  const auth = await requireAdmin()
  if (auth instanceof NextResponse) return auth

  const body = await req.json()
  const { paymentId, action, note, instructions } = body as {
    paymentId?: string
    action?: 'approve' | 'reject' | 'save-instructions'
    note?: string
    instructions?: string
  }

  // ---- Guardar instrucciones de transferencia ----
  if (action === 'save-instructions') {
    const value = (instructions || '').slice(0, 2000)
    const existing = await db.siteSettings.findUnique({ where: { key: PAYMENT_INSTRUCTIONS_KEY } })
    if (existing) {
      await db.siteSettings.update({ where: { key: PAYMENT_INSTRUCTIONS_KEY }, data: { value } })
    } else {
      await db.siteSettings.create({ data: { key: PAYMENT_INSTRUCTIONS_KEY, value } })
    }
    return NextResponse.json({ ok: true })
  }

  // ---- Validar / rechazar comprobante ----
  if (!paymentId || !action || action === 'save-instructions') {
    return NextResponse.json({ error: 'Faltan paymentId y action' }, { status: 400 })
  }

  await ensurePaymentTable()
  const payment = await db.payment.findUnique({ where: { id: paymentId } })
  if (!payment) return NextResponse.json({ error: 'Pago no encontrado' }, { status: 404 })

  if (action === 'approve') {
    if (payment.status === 'APPROVED') {
      return NextResponse.json({ ok: true, already: true })
    }
    await db.payment.update({
      where: { id: paymentId },
      data: { status: 'APPROVED', reviewedBy: auth.id, reviewedAt: new Date(), reviewNote: note },
    })
    const result = await finalizeOrderPayment(payment.orderId)
    if (!result.ok) {
      return NextResponse.json({ error: result.error || 'Error al confirmar la orden' }, { status: 500 })
    }

    // Avisar al cliente
    const order = await db.order.findUnique({ where: { id: payment.orderId }, select: { userId: true, orderNumber: true } })
    if (order) {
      await db.notification
        .create({
          data: {
            userId: order.userId,
            type: 'PAYMENT_VALIDATION',
            title: `Pago validado — ${order.orderNumber}`,
            message: 'Tu comprobante fue validado. Tu pedido está confirmado y en preparación.',
            link: '/?module=marketplace',
          },
        })
        .catch(() => null)
    }
    return NextResponse.json({ ok: true, orderNumber: result.orderNumber })
  }

  if (action === 'reject') {
    if (payment.status === 'APPROVED') {
      return NextResponse.json({ error: 'Este pago ya fue aprobado y no se puede rechazar' }, { status: 400 })
    }
    await db.payment.update({
      where: { id: paymentId },
      data: { status: 'REJECTED', reviewedBy: auth.id, reviewedAt: new Date(), reviewNote: note },
    })
    await db.order.update({
      where: { id: payment.orderId },
      data: { status: 'CANCELLED', paymentStatus: 'UNPAID' },
    })
    const order = await db.order.findUnique({ where: { id: payment.orderId }, select: { userId: true, orderNumber: true } })
    if (order) {
      await db.notification
        .create({
          data: {
            userId: order.userId,
            type: 'PAYMENT_VALIDATION',
            title: `Comprobante no validado — ${order.orderNumber}`,
            message: `No pudimos validar tu comprobante${note ? `: ${note}` : ''}. Puedes volver a pagar tu pedido.`,
            link: '/?module=marketplace',
          },
        })
        .catch(() => null)
    }
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
}
