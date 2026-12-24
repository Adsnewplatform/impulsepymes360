import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/security/auth'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'

// POST /api/payments/manual — el cliente registra su comprobante de
// transferencia/depósito/PayPhone-app. La orden queda en VALIDATING hasta que
// un admin la valide desde Admin → Cobros.
export async function POST(req: NextRequest) {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth
  const userId = (auth as { id: string }).id

  const body = await req.json()
  const { orderId, reference, payerName, receiptUrl } = body as {
    orderId: string
    reference?: string
    payerName?: string
    receiptUrl?: string
  }

  if (!orderId) return NextResponse.json({ error: 'Falta orderId' }, { status: 400 })
  if (!reference && !receiptUrl) {
    return NextResponse.json(
      { error: 'Incluye el número de referencia o una foto del comprobante' },
      { status: 400 }
    )
  }

  const order = await db.order.findUnique({ where: { id: orderId } })
  if (!order) return NextResponse.json({ error: 'Orden no encontrada' }, { status: 404 })
  if (order.userId !== userId && auth.role !== 'ADMIN') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  if (order.paymentStatus === 'PAID') {
    return NextResponse.json({ error: 'Esta orden ya fue pagada' }, { status: 400 })
  }

  await ensurePaymentTable()

  // Upsert del registro de pago (la orden ya trae su Payment del intent)
  const existing = await db.payment.findUnique({ where: { orderId } })
  if (existing && (existing.status === 'APPROVED' || existing.status === 'REJECTED')) {
    return NextResponse.json(
      { error: 'Este pago ya fue revisado. Crea un nuevo pedido.' },
      { status: 400 }
    )
  }
  if (existing) {
    await db.payment.update({
      where: { orderId },
      data: { reference, payerName, receiptUrl, status: 'PENDING' },
    })
  } else {
    await db.payment.create({
      data: {
        orderId,
        method: 'MANUAL',
        status: 'PENDING',
        amount: order.total,
        reference,
        payerName,
        receiptUrl,
      },
    })
  }

  await db.order.update({
    where: { id: orderId },
    data: { paymentStatus: 'VALIDATING', paymentMethod: 'TRANSFER' },
  })

  // Avisar a los admins que hay un comprobante por validar
  try {
    const admins = await db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
    if (admins.length > 0) {
      await db.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: 'PAYMENT_VALIDATION',
          title: `Comprobante pendiente — ${order.orderNumber}`,
          message: `${(payerName || 'El cliente').slice(0, 60)} envió comprobante por $${order.total.toFixed(2)}. Valídalo en Cobros.`,
          link: '/?module=pagos',
        })),
      })
    }
  } catch (e) {
    console.error('[payments/manual] notify error (non-blocking):', e)
  }

  return NextResponse.json({ ok: true, orderNumber: order.orderNumber })
}
