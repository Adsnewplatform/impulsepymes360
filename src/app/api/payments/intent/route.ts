import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/security/auth'
import { getPaymentProvider } from '@/lib/services/payment'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'
import { payphoneConfigured, preparePayPhonePayment } from '@/lib/services/payphone'

// Crear intención de pago para un carrito.
// method = 'PAYPHONE'  → prepara el botón de pago y devuelve payUrl para redirigir.
// method = 'TRANSFER'  → crea la orden + registro de pago manual (comprobante pendiente).
// sin method           → flujo legacy (provider test/auto-confirm) para compatibilidad.
export async function POST(req: NextRequest) {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth
  const userId = (auth as { id: string }).id

  const body = await req.json()
  const { items, shippingAddress, city, method } = body as {
    items: { productId: string; quantity: number }[]
    shippingAddress?: string
    city?: string
    method?: 'PAYPHONE' | 'TRANSFER'
  }

  if (!items || items.length === 0) {
    return NextResponse.json({ error: 'El carrito está vacío' }, { status: 400 })
  }

  // Calcular total desde la DB (no confiar en el cliente)
  const productIds = items.map((i) => i.productId)
  const products = await db.product.findMany({ where: { id: { in: productIds } } })
  let subtotal = 0
  const orderItems: { productId: string; quantity: number; price: number }[] = []
  for (const it of items) {
    const p = products.find((x) => x.id === it.productId)
    if (!p || p.stock < it.quantity) {
      return NextResponse.json({ error: `Producto no disponible o sin stock: ${it.productId}` }, { status: 400 })
    }
    subtotal += p.price * it.quantity
    orderItems.push({ productId: it.productId, quantity: it.quantity, price: p.price })
  }

  // Comisión de red de referencia: 3% × 3 niveles sobre el subtotal (combo incluido).
  // Las comisiones reales por nivel las crea lib/commissions.ts al confirmarse el pago.
  const commission = +(subtotal * 0.09).toFixed(2)
  const orderNumber = 'DM-' + String(1000 + Math.floor(Math.random() * 9000))

  // ---------- PAYPHONE (cobro automático) ----------
  if (method === 'PAYPHONE') {
    if (!payphoneConfigured()) {
      return NextResponse.json(
        {
          error: 'PayPhone aún no está activado en Dimarclub. Usa cobro por transferencia.',
          payphoneAvailable: false,
        },
        { status: 400 }
      )
    }
    await ensurePaymentTable()

    const proto = req.headers.get('x-forwarded-proto') || 'https'
    const reqHost = req.headers.get('host') || 'dimarclub.com'
    const siteUrl = `${proto}://${reqHost}`

    // Crear la orden primero para tener el id
    const order = await db.order.create({
      data: {
        orderNumber,
        userId,
        subtotal,
        commission,
        total: +subtotal.toFixed(2),
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        paymentMethod: 'PAYPHONE',
        shippingAddress,
        city,
        items: { create: orderItems },
      },
    })

    try {
      const prep = await preparePayPhonePayment({
        amountUsd: +subtotal.toFixed(2),
        orderId: order.id,
        orderNumber,
        siteUrl,
        email: (auth as { email?: string }).email,
      })
      await db.payment.create({
        data: {
          orderId: order.id,
          method: 'PAYPHONE',
          status: 'PENDING',
          amount: +subtotal.toFixed(2),
          gatewayTxId: prep.clientTransactionId,
        },
      })
      return NextResponse.json({
        orderId: order.id,
        orderNumber,
        payUrl: prep.payUrl,
        provider: 'payphone',
        amount: subtotal,
      })
    } catch (payErr: any) {
      console.error('[payments/intent] payphone prepare error:', payErr?.message || payErr)
      await db.order
        .update({ where: { id: order.id }, data: { status: 'CANCELLED' } })
        .catch(() => null)
      return NextResponse.json(
        { error: 'No se pudo iniciar el pago con PayPhone. Intenta de nuevo o usa transferencia.' },
        { status: 502 }
      )
    }
  }

  // ---------- TRANSFERENCIA (comprobante + validación admin) ----------
  if (method === 'TRANSFER') {
    await ensurePaymentTable()
    const order = await db.order.create({
      data: {
        orderNumber,
        userId,
        subtotal,
        commission,
        total: +subtotal.toFixed(2),
        status: 'PENDING',
        paymentStatus: 'UNPAID',
        paymentMethod: 'TRANSFER',
        shippingAddress,
        city,
        items: { create: orderItems },
      },
    })
    await db.payment.create({
      data: {
        orderId: order.id,
        method: 'MANUAL',
        status: 'PENDING',
        amount: +subtotal.toFixed(2),
      },
    })
    return NextResponse.json({
      orderId: order.id,
      orderNumber,
      provider: 'manual',
      manual: true,
      amount: subtotal,
    })
  }

  // ---------- Legacy (provider test/stripe, auto-confirm) ----------
  const provider = getPaymentProvider()
  const intent = await provider.createIntent(subtotal, 'usd', { userId, itemCount: String(items.length) })

  const order = await db.order.create({
    data: {
      orderNumber,
      userId,
      subtotal,
      commission,
      total: +subtotal.toFixed(2),
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      paymentMethod: 'CARD',
      shippingAddress,
      city,
      items: { create: orderItems },
    },
  })

  return NextResponse.json({
    orderId: order.id,
    orderNumber: order.orderNumber,
    paymentIntentId: intent.id,
    clientSecret: intent.clientSecret,
    amount: subtotal,
    provider: process.env.PAYMENT_PROVIDER || 'test',
  })
}
