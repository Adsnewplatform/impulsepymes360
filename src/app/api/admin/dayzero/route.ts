import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * POST /api/admin/dayzero — La llave del Día 0.
 *
 * Pone el ecosistema a cero para el arranque oficial (lunes 4 de enero):
 * 0 escaneos de prueba, 0 pedidos, 0 pagos, 0 comisiones, 0 carritos.
 *
 * SE CONSERVA SIEMPRE: usuarios, proveedores, productos, categorías,
 * ofertas, banners, ajustes del sitio y los CÓDIGOS DE AFILIADO
 * (affiliateCode) — sin ellos las tarjetas Dima ya impresas dejarían
 * de registrar.
 *
 * Acciones (body JSON):
 *  - { action: 'inventory' }                       → solo conteos (no toca nada)
 *  - { action: 'backup' }                          → descarga JSON de todo lo que se va a borrar
 *  - { action: 'reset', confirm: 'DIA-CERO-CONFIRMADO', network?: boolean }
 *      network=true también pone en cero la red de referidos (sponsorId),
 *      manteniendo los affiliateCode. Por defecto network=false.
 *
 * Solo ADMIN. Reset exige frase de confirmación exacta.
 */

export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  let body: { action?: string; confirm?: string; network?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const action = body.action || 'inventory'

  if (action === 'inventory') {
    const [refHits, orders, payments, commissions, carts, cartItems, deliveries, applications, users, networkUsers, products, suppliers] =
      await Promise.all([
        db.refHit.count(),
        db.order.count(),
        db.payment.count(),
        db.commission.count(),
        db.cart.count(),
        db.cartItem.count(),
        db.delivery.count(),
        db.application.count(),
        db.user.count(),
        db.user.count({ where: { sponsorId: { not: null } } }),
        db.product.count(),
        db.supplier.count(),
      ])
    const byStatus = await db.order.groupBy({ by: ['status'], _count: { status: true } })
    const hitsByCode = await db.refHit.groupBy({ by: ['code'], _count: { code: true }, orderBy: { _count: { code: 'desc' } }, take: 15 })
    return NextResponse.json({
      ok: true,
      version: 2,
      inventory: {
        refHits,
        hitsByCode: hitsByCode.map((h) => ({ code: h.code, count: h._count.code })),
        orders,
        ordersByStatus: byStatus.map((o) => ({ status: o.status, count: o._count.status })),
        payments,
        commissions,
        carts,
        cartItems,
        deliveries,
        applications,
        users,
        networkUsers,
        products,      // se conserva
        suppliers,     // se conserva
      },
    })
  }

  if (action === 'backup') {
    const [orders, commissions, refHits, deliveries] = await Promise.all([
      db.order.findMany({ include: { items: true, payment: true, user: { select: { email: true, name: true } } }, orderBy: { createdAt: 'desc' } }),
      db.commission.findMany({ orderBy: { createdAt: 'desc' } }),
      db.refHit.findMany({ orderBy: { createdAt: 'desc' } }),
      db.delivery.findMany(),
    ])
    return NextResponse.json({
      ok: true,
      exportedAt: new Date().toISOString(),
      orders,
      commissions,
      refHits,
      deliveries,
    })
  }

  if (action === 'reset') {
    if (body.confirm !== 'DIA-CERO-CONFIRMADO') {
      return NextResponse.json({ error: 'Frase de confirmación incorrecta. No se borró nada.' }, { status: 403 })
    }
    const network = body.network === true

    const result = await db.$transaction(async (tx) => {
      const commissions = await tx.commission.deleteMany()
      const payments = await tx.payment.deleteMany()
      const orderItems = await tx.orderItem.deleteMany()
      const orders = await tx.order.deleteMany()
      const deliveries = await tx.delivery.deleteMany()
      const cartItems = await tx.cartItem.deleteMany()
      const carts = await tx.cart.deleteMany()
      const refHits = await tx.refHit.deleteMany()
      const applications = await tx.application.deleteMany()
      let networkCleared = 0
      if (network) {
        const up = await tx.user.updateMany({ data: { sponsorId: null } })
        networkCleared = up.count
      }
      return { commissions, payments, orderItems, orders, deliveries, cartItems, carts, refHits, applications, networkCleared }
    })

    return NextResponse.json({
      ok: true,
      message: 'Sistema en cero para el Día 0. Los códigos de afiliado y el catálogo quedaron intactos.',
      deleted: {
        comisiones: result.commissions.count,
        pagos: result.payments.count,
        lineasDePedido: result.orderItems.count,
        pedidos: result.orders.count,
        entregas: result.deliveries.count,
        carritos: result.carts.count,
        lineasDeCarrito: result.cartItems.count,
        escaneos: result.refHits.count,
        postulaciones: result.applications.count,
        redPuestaACero: network,
      },
      conservado: ['usuarios', 'proveedores', 'productos', 'categorías', 'ofertas', 'banners', 'ajustes', 'códigos de afiliado (affiliateCode)'],
    })
  }

  return NextResponse.json({ error: 'Acción no reconocida. Usa inventory | backup | reset.' }, { status: 400 })
}
