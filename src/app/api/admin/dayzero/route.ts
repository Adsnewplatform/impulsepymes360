import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * POST /api/admin/dayzero — La llave del Día 0.
 *
 * Pone el ecosistema a cero para el arranque oficial. Dos alcances:
 *
 * 1. reset normal (wipe=false): borra transacciones y rastros — pedidos,
 *    pagos, comisiones, carritos, entregas, escaneos, postulaciones y
 *    (opcional network=true) la red de referidos.
 *
 * 2. wipe=true — CERO TOTAL: además borra TODOS los datos de usuarios
 *    (proveedores de prueba, catálogo de prueba, cursos, CRM, chat, QR…)
 *    y deja solo las cuentas ADMIN/SADMIN. Lo que queda intacto es la
 *    estructura del sitio (lista blanca): categorías, banners, logos,
 *    planes, publicidad/inventario de espacios, precios de cooperativa,
 *    campañas/config (rifas, grilla, ferias, salas, directorio, tareas
 *    CPA, stickers, frases de Dima), ajustes y artículos de contenido.
 *
 * Las contraseñas y cuentas admin jamás se tocan. Solo ADMIN puede usar
 * este endpoint y el reset exige frase de confirmación exacta.
 *
 * Acciones (body JSON):
 *  - { action: 'inventory' }                                   → conteos
 *  - { action: 'backup', wipe?: boolean }                      → JSON completo (wipe=true exporta TODAS las tablas)
 *  - { action: 'reset', confirm: 'DIA-CERO-CONFIRMADO',
 *      network?: boolean, wipe?: boolean }                     → borrar
 */

// Tablas que SOBREVIVEN al borrado total: estructura y contenido del sitio.
const KEEP = new Set([
  '_prisma_migrations',
  'User',
  'Category',
  'SiteSettings',
  'Banner',
  'BrandLogo',
  'Plan',
  'Advertisement',
  'AdSpace',
  'AdEdition',
  'MaterialPrice',
  'MaterialInventory',
  'Raffle',
  'GridCampaign',
  'GridPage',
  'Fair',
  'Room',
  'DirectoryEntry',
  'CpaTask',
  'Sticker',
  'SearchPhrase',
  'ContentArticle',
])

async function publicTables(): Promise<string[]> {
  const rows = await db.$queryRawUnsafe<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT LIKE '\\_%' ORDER BY tablename`
  )
  return rows.map((r) => r.tablename)
}

const jsonSafe = (v: unknown) =>
  JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? x.toString() : x))

export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  let body: { action?: string; confirm?: string; network?: boolean; wipe?: boolean }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const action = body.action || 'inventory'

  if (action === 'inventory') {
    const [refHits, orders, payments, commissions, carts, cartItems, deliveries, applications, users, networkUsers, products, suppliers, admins] =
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
        db.user.count({ where: { role: { in: ['ADMIN', 'SADMIN'] } } }),
      ])
    const byStatus = await db.order.groupBy({ by: ['status'], _count: { status: true } })
    const hitsByCode = await db.refHit.groupBy({ by: ['code'], _count: { code: true }, orderBy: { _count: { code: 'desc' } }, take: 15 })
    return NextResponse.json({
      ok: true,
      version: 3,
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
        admins,
        networkUsers,
        products,
        suppliers,
      },
    })
  }

  if (action === 'backup') {
    const tables = await publicTables()
    const dump: Record<string, unknown> = { exportedAt: new Date().toISOString(), wipeMode: body.wipe === true, tables: {} }
    for (const t of tables) {
      const rows = await db.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${t}"`)
      dump.tables[t] = rows
    }
    return new NextResponse(jsonSafe(dump), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    })
  }

  if (action === 'reset') {
    if (body.confirm !== 'DIA-CERO-CONFIRMADO') {
      return NextResponse.json({ error: 'Frase de confirmación incorrecta. No se borró nada.' }, { status: 403 })
    }
    const network = body.network === true
    const wipe = body.wipe === true

    if (!wipe) {
      // Reset de transacciones (modo suave, igual que v2)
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
        version: 3,
        message: 'Transacciones y rastros en cero. Usuarios, catálogo y códigos intactos.',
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
      })
    }

    // CERO TOTAL: borrar todo menos la lista blanca y dejar solo admins.
    const tables = await publicTables()
    const toTruncate = tables.filter((t) => !KEEP.has(t))
    const result = await db.$transaction(async (tx) => {
      // 1. Jamás quedarnos sin admin: verificar ANTES de borrar
      const admins = (await tx.$queryRawUnsafe<{ c: bigint }[]>(
        `SELECT COUNT(*)::bigint AS c FROM "User" WHERE role IN ('ADMIN','SADMIN')`
      )) as unknown as { c: bigint }[]
      if (!admins[0] || Number(admins[0].c) < 1) {
        throw new Error('No hay ninguna cuenta ADMIN/SADMIN: cancelado por seguridad.')
      }
      // 2. Borrar de golpe todas las tablas de datos (CASCADE resuelve FKs)
      if (toTruncate.length > 0) {
        await tx.$executeRawUnsafe(`TRUNCATE TABLE ${toTruncate.map((t) => `"${t}"`).join(', ')} CASCADE`)
      }
      // 3. Dejar solo superadmins
      const usersDeleted = await tx.$executeRawUnsafe(`DELETE FROM "User" WHERE role NOT IN ('ADMIN','SADMIN')`)
      // 4. Los admins que quedan fuera de cualquier red
      await tx.$executeRawUnsafe(`UPDATE "User" SET "sponsorId" = NULL WHERE "sponsorId" IS NOT NULL`)
      return { usersDeleted }
    })

    return NextResponse.json({
      ok: true,
      version: 3,
      message: 'CERO TOTAL para el Día 0: solo queda el superadmin y la estructura del sitio.',
      tablesTruncated: toTruncate,
      usuariosEliminados: Number(result.usersDeleted),
      conservado: [
        'cuenta(s) ADMIN/SADMIN',
        'categorías',
        'ajustes del sitio',
        'banners y logos',
        'planes',
        'publicidad y espacios',
        'precios e inventario de cooperativa',
        'config de rifas, grilla, ferias, salas, directorio, tareas CPA, stickers',
        'frases de Dima y artículos de contenido',
      ],
    })
  }

  return NextResponse.json({ error: 'Acción no reconocida. Usa inventory | backup | reset.' }, { status: 400 })
}
