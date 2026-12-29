import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * POST /api/admin/dayzero — La llave del Día 0 (v4).
 *
 * Definición de Dimar para el Día 0: se ponen en cero SOLO los números y los
 * dólares (transacciones que podrían contaminar los resultados reales):
 * pedidos, pagos, comisiones, entregas, carritos, escaneos de tarjetas,
 * postulaciones, la red de referidos, ventas de la grilla, vistas/clicks/
 * escaneos y saldos de cooperativa.
 *
 * El CONTENIDO del marketplace NUNCA se toca: proveedores, productos,
 * categorías, ofertas, banners, webs express, usuarios y códigos de afiliado.
 * Todo eso es editable desde el panel admin. El modo "CERO TOTAL" (wipe) fue
 * eliminado en v4 para que esto no pueda volver a pasar.
 *
 * Acciones (body JSON):
 *  - { action: 'inventory' }                → conteos (incluye contenido)
 *  - { action: 'backup' }                   → respaldo completo JSON
 *  - { action: 'reset', confirm: 'DIA-CERO-CONFIRMADO' }      → números a cero
 *  - { action: 'restore', confirm: 'RESTAURAR-CONTENIDO',
 *      tables: { Tabla: [filas] } }         → reinserta contenido de un respaldo
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

// Tablas de contenido que restore puede reinsertar, en orden seguro de FKs.
// Cada transform limpia métricas/dinero para no traer resultados falsos.
const RESTORE_TABLES: { name: string; transform?: (r: any) => any }[] = [
  { name: 'User', transform: (r) => ({ ...r, sponsorId: null }) }, // 0 referidos
  { name: 'Supplier' },
  { name: 'SupplierBranch' },
  { name: 'Provider' },
  { name: 'WebsiteExpress', transform: (r) => ({ ...r, views: 0 }) },
  { name: 'Product' },
  { name: 'Offer' },
  {
    name: 'QRCode',
    transform: (r) => ({ ...r, scans: 0, uniqueScans: 0, lastScanAt: null, scanLogs: null }),
  },
  {
    name: 'GridSpace',
    transform: (r) => ({
      ...r,
      status: 'AVAILABLE',
      ownerId: null,
      buyerName: null,
      buyerEmail: null,
      buyerPhone: null,
      qrCode: null,
      qrUrl: null,
      salePrice: null,
      ownedAt: null,
      soldAt: null,
      soldBy: null,
      reimbursedToOwner: false,
      imageUrl: null,
      websiteSlug: null,
    }),
  },
  { name: 'Courier' },
  {
    name: 'CooperativeAccount',
    transform: (r) => ({ ...r, balance: 0, totalContributed: 0, totalEarned: 0, totalWithdrawn: 0 }),
  },
  { name: 'AutomationRule' },
]

const delegateFor = (tableName: string): any =>
  (db as any)[tableName.charAt(0).toLowerCase() + tableName.slice(1)]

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

  let body: { action?: string; confirm?: string; tables?: Record<string, any[]> }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const action = body.action || 'inventory'

  if (action === 'inventory') {
    const [refHits, orders, payments, commissions, carts, cartItems, deliveries, applications, users, networkUsers, products, suppliers, providers, webExpress, gridSpaces, gridSold, qrCodes, coopAccounts] =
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
        db.provider.count(),
        db.websiteExpress.count(),
        db.gridSpace.count(),
        db.gridSpace.count({ where: { status: { not: 'AVAILABLE' } } }),
        db.qRCode.count(),
        db.cooperativeAccount.count(),
      ])
    const byStatus = await db.order.groupBy({ by: ['status'], _count: { status: true } })
    const hitsByCode = await db.refHit.groupBy({ by: ['code'], _count: { code: true }, orderBy: { _count: { code: 'desc' } }, take: 15 })
    return NextResponse.json({
      ok: true,
      version: 4,
      inventory: {
        // dinero y números (esto es lo que el Día 0 pone en cero)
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
        networkUsers,
        // contenido del marketplace (esto se conserva siempre)
        users,
        products,
        suppliers,
        providers,
        webExpress,
        gridSpaces,
        gridSold,
        qrCodes,
        coopAccounts,
      },
    })
  }

  if (action === 'backup') {
    const tables = await publicTables()
    const dump: Record<string, unknown> = { exportedAt: new Date().toISOString(), tables: {} }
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

    const result = await db.$transaction(async (tx) => {
      // 1) Transacciones y dólares
      const commissions = await tx.commission.deleteMany()
      const payments = await tx.payment.deleteMany()
      const orderItems = await tx.orderItem.deleteMany()
      const orders = await tx.order.deleteMany()
      const deliveries = await tx.delivery.deleteMany()
      const cartItems = await tx.cartItem.deleteMany()
      const carts = await tx.cart.deleteMany()
      const refHits = await tx.refHit.deleteMany()
      const applications = await tx.application.deleteMany()
      // 2) Números acumulados → cero (sin borrar contenido)
      const red = await tx.user.updateMany({ data: { sponsorId: null } }) // 0 referidos
      const grid = await tx.gridSpace.updateMany({
        data: {
          status: 'AVAILABLE', ownerId: null, buyerName: null, buyerEmail: null,
          buyerPhone: null, qrCode: null, qrUrl: null, salePrice: null,
          ownedAt: null, soldAt: null, soldBy: null, reimbursedToOwner: false,
          imageUrl: null, websiteSlug: null,
        },
      })
      const ads = await tx.advertisement.updateMany({ data: { clicks: 0, impressions: 0 } })
      const web = await tx.websiteExpress.updateMany({ data: { views: 0 } })
      const qr = await tx.qRCode.updateMany({ data: { scans: 0, uniqueScans: 0, lastScanAt: null, scanLogs: null } })
      const coop = await tx.cooperativeAccount.updateMany({
        data: { balance: 0, totalContributed: 0, totalEarned: 0, totalWithdrawn: 0 },
      })
      return { commissions, payments, orderItems, orders, deliveries, cartItems, carts, refHits, applications, red, grid, ads, web, qr, coop }
    })

    return NextResponse.json({
      ok: true,
      version: 4,
      message: 'Dólares y números en cero. El contenido del marketplace queda intacto.',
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
      },
      puestoACero: {
        redDeReferidos: result.red.count,
        espaciosGrillaVuelvenALibre: result.grid.count,
        clicksDePublicidad: result.ads.count,
        vistasWebExpress: result.web.count,
        escaneosQR: result.qr.count,
        cuentasCooperativaSaldoACero: result.coop.count,
      },
      conservado: [
        'usuarios y cuentas (editables desde el admin)',
        'proveedores (Supplier y Provider) y sus sucursales',
        'productos, categorías y ofertas',
        'webs express de los proveedores',
        'grilla: espacios disponibles y configuración',
        'banners, logos, planes, precios de cooperativa',
        'rifas, ferias, salas, directorio, tareas CPA, stickers',
        'ajustes del sitio y artículos de contenido',
        'códigos de afiliado de las tarjetas impresas',
      ],
    })
  }

  if (action === 'restore') {
    if (body.confirm !== 'RESTAURAR-CONTENIDO') {
      return NextResponse.json({ error: 'Frase de confirmación incorrecta. No se restauró nada.' }, { status: 403 })
    }
    const incoming = body.tables
    if (!incoming || typeof incoming !== 'object') {
      return NextResponse.json({ error: 'Falta el objeto tables con las filas del respaldo.' }, { status: 400 })
    }
    const results: Record<string, { inserted: number; skippedExisting: number; error?: string }> = {}
    let ok = true
    for (const t of RESTORE_TABLES) {
      const rows: any[] = Array.isArray(incoming[t.name]) ? incoming[t.name] : []
      if (rows.length === 0) continue
      try {
        const delegate = delegateFor(t.name)
        // No duplicar: reinsertar solo filas cuyo id aún no exista
        const existing = await delegate.findMany({ select: { id: true } })
        const existingIds = new Set(existing.map((e: { id: string }) => e.id))
        const missing = rows.filter((r) => r && typeof r.id === 'string' && !existingIds.has(r.id))
        if (missing.length === 0) {
          results[t.name] = { inserted: 0, skippedExisting: rows.length }
          continue
        }
        const data = missing.map((r) => (t.transform ? t.transform(r) : r))
        const created = await delegate.createMany({ data })
        results[t.name] = { inserted: created.count, skippedExisting: rows.length - missing.length }
      } catch (e) {
        ok = false
        results[t.name] = { inserted: 0, skippedExisting: 0, error: e instanceof Error ? e.message : 'error desconocido' }
      }
    }
    return NextResponse.json({
      ok,
      version: 4,
      message: 'Contenido restaurado desde el respaldo (métricas y dinero a cero).',
      restored: results,
    })
  }

  return NextResponse.json({ error: 'Acción no reconocida. Usa inventory | backup | reset | restore.' }, { status: 400 })
}
