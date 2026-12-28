import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * GET /api/products/bootstrap-publibags
 *
 * Crea (una sola vez, idempotente) los 4 PAQUETES DE BOLSOS PERSONALIZADOS
 * con la marca del cliente. Se crean en estado DRAFT: NO aparecen en la tienda
 * hasta que la administración los publique (status ACTIVE desde productos).
 *
 * Escalera de precios acordada (base $5.00, mínimo $4.20):
 *   100 bolsos  -> $4.90 c/u
 *   300 bolsos  -> $4.75 c/u
 *   500 bolsos  -> $4.55 c/u
 *   1000 bolsos -> $4.20 c/u
 *
 * Idempotente NO destructivo: si el producto ya existe NO se modifica
 * (así las ediciones de la admin nunca se pisan). Los slugs usados:
 * bolso-personalizado-100 / -300 / -500 / -1000
 */
const PACKAGES = [
  { slug: 'bolso-personalizado-100', qty: 100, price: 4.9, sku: 'BOLSO-PERS-100' },
  { slug: 'bolso-personalizado-300', qty: 300, price: 4.75, sku: 'BOLSO-PERS-300' },
  { slug: 'bolso-personalizado-500', qty: 500, price: 4.55, sku: 'BOLSO-PERS-500' },
  { slug: 'bolso-personalizado-1000', qty: 1000, price: 4.2, sku: 'BOLSO-PERS-1000' },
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

  // ---------- 3. Crear los 4 paquetes en DRAFT ----------
  for (const p of PACKAGES) {
    const existing = await db.product.findUnique({ where: { slug: p.slug } })
    if (existing) {
      results.push(`${p.sku}: ya existe (no modificado)`)
      continue
    }
    await db.product.create({
      data: {
        name: `${p.qty} Bolsos Personalizados con tu Marca`,
        slug: p.slug,
        description: `${p.qty} bolsos ecológicos personalizados con la marca de tu negocio (impresión DTF full color). $${p.price.toFixed(2)} por bolso.`,
        longDescription: `Paquete de ${p.qty} bolsos PubliBags personalizados con la marca de tu cliente: tela reciclada, impresión DTF full color (10×5 cm) y costura reforzada. Precio escalonado por volumen: $${p.price.toFixed(2)} por bolso (precio normal $5.00). El arte de la marca se coordina por WhatsApp después de la compra. Producción según pedido.`,
        price: p.price,
        costPrice: 2.5,
        compareAtPrice: 5,
        stock: 999999,
        sku: p.sku,
        imageUrl: '/images/publibags/bolso-vertical.jfif',
        categoryId: cat.id,
        supplierId,
        status: 'DRAFT', // No visible hasta que la admin publique
        featured: false,
      },
    })
    results.push(`${p.sku}: creado en DRAFT ($${p.price.toFixed(2)}/bolso, paquete de ${p.qty})`)
  }

  return NextResponse.json({
    ok: true,
    message: 'Paquetes de bolsos listos en DRAFT. Publícalos cuando quieras desde el backoffice de productos.',
    results,
  })
}
