import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * GET /api/pos/bootstrap
 *
 * App del Punto de Venta (pos-app). Devuelve en una sola llamada todo lo que
 * la caja necesita al abrir turno:
 *  - user: cajero/despachador (nombre, email, rol, su código de afiliado)
 *  - supplier: el Almacén/proveedor asociado a su cuenta
 *  - products: catálogo ACTIVO del almacén (máx 500)
 *  - salesToday: nº de ventas y total facturado hoy por este almacén
 *
 * Estados:
 *  - 401: sin sesión  → la app muestra su propia pantalla de login
 *  - 403: rol sin permiso (no es SUPPLIER/ADMIN)
 *  - 200 + noSupplier: cuenta sin Almacén asociado
 */
export async function GET() {
  const auth = await requireRole('SUPPLIER', 'ADMIN')
  if (auth instanceof NextResponse) return auth

  const user = await db.user.findUnique({
    where: { id: auth.id },
    select: { id: true, name: true, email: true, role: true, affiliateCode: true, phone: true },
  })
  if (!user) {
    return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  }

  const supplier = await db.supplier.findUnique({
    where: { userId: user.id },
    select: { id: true, companyName: true, city: true, phone: true, verified: true },
  })

  if (!supplier) {
    return NextResponse.json({
      noSupplier: true,
      user,
      error: 'Tu cuenta no tiene un Almacén/Caja asociado. El admin debe ejecutar el setup del POS.',
    })
  }

  const [products, todayOrders] = await Promise.all([
    db.product.findMany({
      where: { supplierId: supplier.id, status: 'ACTIVE' },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        price: true,
        stock: true,
        sku: true,
        imageUrl: true,
        category: { select: { name: true } },
      },
      take: 500,
    }),
    db.order.findMany({
      where: {
        createdAt: { gte: startOfToday() },
        paymentStatus: 'PAID',
        items: { some: { product: { supplierId: supplier.id } } },
      },
      select: { total: true },
    }),
  ])

  return NextResponse.json({
    user,
    supplier,
    products,
    salesToday: {
      count: todayOrders.length,
      total: +todayOrders.reduce((s, o) => s + o.total, 0).toFixed(2),
    },
  })
}

function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}
