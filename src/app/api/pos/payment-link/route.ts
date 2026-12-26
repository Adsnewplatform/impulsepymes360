import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { ensurePaymentTable } from '@/lib/ensure-payment-tables'
import { payphoneConfigured, preparePayPhonePayment } from '@/lib/services/payphone'

// POST /api/pos/payment-link — genera un cobro PayPhone desde el POS (link/QR).
//
// Crea la orden PENDING/UNPAID SIN descontar stock ni crear comisiones todavía.
// Cuando el cliente paga: PayPhone devuelve a dimarclub.com/?pago=payphone&order=...
// (en el teléfono del cliente) o el cajero toca "Verificar pago" → ambos caminos
// llaman /api/payments/payphone/confirm → finalizeOrderPayment confirma la orden,
// descuenta stock, genera comisiones N1-N3 y notifica. Idempotente.
export async function POST(req: NextRequest) {
  const auth = await requireRole('SUPPLIER', 'ADMIN')
  if (auth instanceof NextResponse) return auth

  if (!payphoneConfigured()) {
    return NextResponse.json(
      { error: 'PayPhone aún no está activado en Dimarclub. Cobra con efectivo o transferencia por ahora.' },
      { status: 400 }
    )
  }

  const body = await req.json().catch(() => null)
  if (!body || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'Items vacíos' }, { status: 400 })
  }

  const {
    items,
    customerName,
    customerPhone,
    affiliateCode,
  }: {
    items: { productId: string; quantity: number; price: number }[]
    customerName?: string
    customerPhone?: string
    affiliateCode?: string
  } = body

  // Resolver el supplier del usuario autenticado (igual que /api/pos/sell)
  const supplier = await db.supplier.findUnique({
    where: { userId: auth.id },
    select: { id: true, companyName: true, userId: true, city: true },
  })
  if (!supplier) {
    return NextResponse.json({ error: 'Tu usuario no tiene proveedor asociado' }, { status: 403 })
  }

  // Validar productos: mismos permisos que /api/pos/sell
  const productIds = items.map((it) => it.productId)
  const products = await db.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, supplierId: true, name: true, stock: true, price: true },
  })

  if (products.length !== productIds.length) {
    return NextResponse.json({ error: 'Uno o más productos no existen' }, { status: 400 })
  }

  if (auth.role === 'SUPPLIER') {
    const owned = products.every((p) => p.supplierId === supplier.id)
    if (!owned) {
      return NextResponse.json({ error: 'Solo puedes vender productos de tu propio catálogo' }, { status: 403 })
    }
  }

  for (const it of items) {
    const p = products.find((x) => x.id === it.productId)
    if (!p) continue
    if (it.quantity <= 0) {
      return NextResponse.json({ error: `Cantidad inválida para ${p.name}` }, { status: 400 })
    }
    if (p.stock < it.quantity) {
      return NextResponse.json({ error: `Stock insuficiente para ${p.name} (disponible: ${p.stock})` }, { status: 400 })
    }
  }

  // Resolver el "buyer": con código de afiliado → ese cliente; si no, el almacén
  let buyerUser: { id: string; name: string; email: string } | null = null
  if (affiliateCode && affiliateCode.trim()) {
    const code = affiliateCode.trim().toUpperCase()
    const found = await db.user.findFirst({
      where: { affiliateCode: code },
      select: { id: true, name: true, email: true },
    })
    if (!found) {
      return NextResponse.json({ error: `Código de afiliado inválido: ${code}` }, { status: 400 })
    }
    buyerUser = found
  }
  if (!buyerUser) {
    buyerUser = await db.user.findUnique({
      where: { id: supplier.userId },
      select: { id: true, name: true, email: true },
    })
  }
  if (!buyerUser) {
    return NextResponse.json({ error: 'No se pudo resolver el comprador' }, { status: 500 })
  }

  const subtotal = +items.reduce((s, it) => s + it.price * it.quantity, 0).toFixed(2)
  if (!(subtotal > 0)) {
    return NextResponse.json({ error: 'El total debe ser mayor a $0.00' }, { status: 400 })
  }

  const orderNumber = 'DM-' + String(2000 + Math.floor(Math.random() * 7999))
  const customerLabel = [customerName, customerPhone].filter(Boolean).join(' · ')
  // Prefijo POS → finalizeOrderPayment no crea delivery para ventas de mostrador
  const shippingAddress = `POS · ${customerLabel || supplier.companyName}`

  const order = await db.order.create({
    data: {
      orderNumber,
      userId: buyerUser.id,
      subtotal,
      commission: +(subtotal * 0.03).toFixed(2),
      total: subtotal,
      status: 'PENDING',
      paymentStatus: 'UNPAID',
      paymentMethod: 'PAYPHONE',
      shippingAddress,
      city: supplier.city || undefined,
      items: {
        create: items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          price: it.price,
        })),
      },
    },
  })

  await ensurePaymentTable()

  const proto = req.headers.get('x-forwarded-proto') || 'https'
  const reqHost = req.headers.get('host') || 'dimarclub.com'
  const siteUrl = `${proto}://${reqHost}`

  try {
    const prep = await preparePayPhonePayment({
      amountUsd: subtotal,
      orderId: order.id,
      orderNumber,
      siteUrl,
      email: buyerUser.email,
    })
    await db.payment.create({
      data: {
        orderId: order.id,
        method: 'PAYPHONE',
        status: 'PENDING',
        amount: subtotal,
        gatewayTxId: prep.clientTransactionId,
      },
    })
    return NextResponse.json(
      {
        ok: true,
        orderId: order.id,
        orderNumber,
        total: subtotal,
        payUrl: prep.payUrl,
        paymentMethod: 'PAYPHONE',
      },
      { status: 201 }
    )
  } catch (payErr: any) {
    console.error('[pos/payment-link] prepare error:', payErr?.message || payErr)
    await db.order.update({ where: { id: order.id }, data: { status: 'CANCELLED' } }).catch(() => null)
    await db.payment.delete({ where: { orderId: order.id } }).catch(() => null)
    return NextResponse.json(
      { error: 'No se pudo generar el cobro con PayPhone. Intenta de nuevo o cobra por transferencia.' },
      { status: 502 }
    )
  }
}
