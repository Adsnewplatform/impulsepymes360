import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * GET /api/products/bootstrap-publibags
 *
 * Crea (una sola vez, idempotente) los 4 PAQUETES DE BOLSOS PERSONALIZADOS
 * con la marca del cliente.
 *
 * Escalera de precios acordada (base $5.00, mínimo $4.20):
 *   100 bolsos  -> $4.90 c/u  -> $490.00 el paquete
 *   300 bolsos  -> $4.75 c/u  -> $1,425.00 el paquete
 *   500 bolsos  -> $4.55 c/u  -> $2,275.00 el paquete
 *   1000 bolsos -> $4.20 c/u  -> $4,200.00 el paquete
 *
 * MÍNIMO DE COMPRA: el precio del producto es el del PAQUETE COMPLETO
 * (igual que el combo PubliBags). Así nadie puede comprar 1 solo bolso a
 * precio de escalón: la unidad mínima de venta es 1 paquete.
 *
 * Estado: ACTIVE (aprobado por la administración dic-2026: la escalera se
 * carga ya publicada en el marketplace y comisiona 3% x 3 niveles sobre el
 * subtotal como cualquier otra venta).
 *
 * Idempotente con auto-corrección: si el producto existe con el precio viejo
 * por unidad (< $100), se actualiza al precio por paquete y se publica. Si ya
 * tiene el precio correcto NO se toca (las ediciones de la admin se respetan).
 */
const PACKAGES = [
  { slug: 'bolso-personalizado-100', qty: 100, unit: 4.9, pkg: 490, sku: 'BOLSO-PERS-100' },
  { slug: 'bolso-personalizado-300', qty: 300, unit: 4.75, pkg: 1425, sku: 'BOLSO-PERS-300' },
  { slug: 'bolso-personalizado-500', qty: 500, unit: 4.55, pkg: 2275, sku: 'BOLSO-PERS-500' },
  { slug: 'bolso-personalizado-1000', qty: 1000, unit: 4.2, pkg: 4200, sku: 'BOLSO-PERS-1000' },
]

export async function GET(_req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  const results: string[] = []

  // ---------- 1. Categoría propia ----------
  let cat = await db.category.findUnique({ where: { slug: 'publibags-personalizados' } })
  if (!cat) {
    cat = await db.category.create({
      data: { name: 'PubliBags Personalizados', slug: 'publibags-personalizados', icon: 'ShoppingBag', color: '#2E7D32', parentId: null },
    })
    results.push('Categoría "PubliBags Personalizados" creada')
  }

  // ---------- 2. Supplier: el mismo del combo PubliBags ----------
  const combo = await db.product.findUnique({ where: { slug: 'combo-publibags' }, select: { supplierId: true } })
  let supplierId = combo?.supplierId
  if (!supplierId) {
    const anySupplier = await db.supplier.findFirst({ where: { verified: true }, select: { id: true } })
    supplierId = anySupplier?.id
  }
  if (!supplierId) {
    return NextResponse.json({ error: 'No hay supplier para asignar. Ejecuta /api/setup primero.' }, { status: 400 })
  }

  // ---------- 3. Crear / corregir los 4 paquetes ----------
  for (const p of PACKAGES) {
    const existing = await db.product.findUnique({ where: { slug: p.slug } })
    const name = `Paquete ${p.qty} Bolsos Personalizados con tu Marca`
    const description = `${p.qty} bolsos ecológicos personalizados con la marca de tu negocio (impresión DTF full color). $${p.unit.toFixed(2)} por bolso — total $${p.pkg.toFixed(2)} el paquete.`
    const longDescription = `Mínimo de compra: 1 paquete de ${p.qty} bolsos PubliBags personalizados con la marca de tu cliente: tela reciclada, impresión DTF full color (10×5 cm) y costura reforzada. Precio escalonado por volumen: $${p.unit.toFixed(2)} por bolso (precio normal $5.00). Total del paquete: $${p.pkg.toFixed(2)}. El arte de la marca se coordina por WhatsApp después de la compra. Producción según pedido.`

    if (existing) {
      // Auto-corrección solo si quedó con el precio viejo POR UNIDAD (< $100).
      // Si ya tiene el precio por paquete (o la admin lo editó), no se toca.
      if (existing.price < 100) {
        await db.product.update({
          where: { id: existing.id },
          data: {
            name,
            description,
            longDescription,
            price: p.pkg,
            costPrice: +(p.qty * 2.5).toFixed(2),
            compareAtPrice: p.qty * 5,
            status: 'ACTIVE',
          },
        })
        results.push(`${p.sku}: CORREGIDO a precio por paquete $${p.pkg.toFixed(2)} y publicado`)
      } else if (existing.status !== 'ACTIVE') {
        await db.product.update({ where: { id: existing.id }, data: { status: 'ACTIVE' } })
        results.push(`${p.sku}: publicado (ya tenía precio por paquete)`)
      } else {
        results.push(`${p.sku}: ya existe publicado en $${existing.price.toFixed(2)} (no modificado)`)
      }
      continue
    }

    await db.product.create({
      data: {
        name,
        slug: p.slug,
        description,
        longDescription,
        price: p.pkg,
        costPrice: +(p.qty * 2.5).toFixed(2),
        compareAtPrice: p.qty * 5,
        stock: 999999,
        sku: p.sku,
        imageUrl: '/images/publibags/bolso-vertical.jfif',
        categoryId: cat.id,
        supplierId,
        status: 'ACTIVE',
        featured: false,
      },
    })
    results.push(`${p.sku}: creado y publicado ($${p.unit.toFixed(2)}/bolso, paquete de ${p.qty} = $${p.pkg.toFixed(2)})`)
  }

  return NextResponse.json({
    ok: true,
    message: 'Escalera de bolsos personalizados lista en el marketplace (mínimo de compra = 1 paquete).',
    results,
  })
}
