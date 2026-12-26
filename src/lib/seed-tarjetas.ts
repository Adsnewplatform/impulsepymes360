import { db } from '@/lib/db'

/**
 * Seed idempotente de los paquetes de tarjetas magnéticas Dima.
 *
 * Modelo de negocio (decisión de la fundadora):
 *  - Reciclarte (emprendimiento de Dimarclub) fabrica las tarjetas.
 *  - Los afiliados NO pagan por usar Dima: su consumo mensual es comprar
 *    packs de tarjetas con su QR para regalar y construir su red.
 *  - Precio escala por volumen: $0.50/unidad (pack 10) → $0.35/unidad (pack 100).
 *  - Cualquier rol (cliente, proveedor, soper) puede comprar packs y armar su red:
 *    el QR usa su affiliateCode, que ya se genera en el registro para todos.
 *
 * Se ejecuta una sola vez por instancia (guard en SiteSettings + caché de módulo)
 * cuando la tienda consulta productos, así llega a producción sin pasos manuales.
 */

export const DIMA_CARDS_SEED_KEY = 'seed_dima_card_packs_v1'

export const DIMA_CARD_PACKS = [
  {
    slug: 'pack-10-tarjetas-dima',
    name: 'Pack 10 tarjetas Dima',
    price: 5.0, // $0.50 c/u
    description:
      '10 tarjetas magnéticas con tu código QR único para regalar y construir tu red. El que escanea entra a Dimarclub bajo tu enlace — tú ganas 3% de las compras de tu red en 3 niveles. Fabricadas por Reciclarte.',
  },
  {
    slug: 'pack-25-tarjetas-dima',
    name: 'Pack 25 tarjetas Dima',
    price: 11.25, // $0.45 c/u
    description:
      '25 tarjetas magnéticas con tu código QR único para regalar y construir tu red. El que escanea entra a Dimarclub bajo tu enlace — tú ganas 3% de las compras de tu red en 3 niveles. Fabricadas por Reciclarte.',
  },
  {
    slug: 'pack-50-tarjetas-dima',
    name: 'Pack 50 tarjetas Dima',
    price: 20.0, // $0.40 c/u
    description:
      '50 tarjetas magnéticas con tu código QR único para regalar y construir tu red. El que escanea entra a Dimarclub bajo tu enlace — tú ganas 3% de las compras de tu red en 3 niveles. Fabricadas por Reciclarte.',
  },
  {
    slug: 'pack-100-tarjetas-dima',
    name: 'Pack 100 tarjetas Dima',
    price: 35.0, // $0.35 c/u
    description:
      '100 tarjetas magnéticas con tu código QR único para regalar y construir tu red. El que escanea entra a Dimarclub bajo tu enlace — tú ganas 3% de las compras de tu red en 3 niveles. Fabricadas por Reciclarte.',
  },
] as const

let seededInThisInstance = false

export async function ensureDimaCardPacks(): Promise<{ created: number }> {
  if (seededInThisInstance) return { created: 0 }

  const flag = await db.siteSettings.findUnique({ where: { key: DIMA_CARDS_SEED_KEY } })
  if (flag) {
    seededInThisInstance = true
    return { created: 0 }
  }

  // 1. Usuario proveedor Reciclarte (emprendimiento interno)
  const user =
    (await db.user.findUnique({ where: { email: 'reciclarte@dimarclub.com' } })) ??
    (await db.user.create({
      data: {
        email: 'reciclarte@dimarclub.com',
        name: 'Reciclarte',
        role: 'SUPPLIER',
        city: 'Guayaquil',
      },
    }))

  // 2. Proveedor asociado
  const supplier =
    (await db.supplier.findUnique({ where: { userId: user.id } })) ??
    (await db.supplier.create({
      data: {
        userId: user.id,
        companyName: 'Reciclarte',
        category: 'Tarjetas y papelería',
        verified: true,
        city: 'Guayaquil',
      },
    }))

  // 3. Categoría de tienda para los packs
  const category =
    (await db.category.findUnique({ where: { slug: 'tarjetas-dima' } })) ??
    (await db.category.create({
      data: { name: 'Tarjetas Dima', slug: 'tarjetas-dima' },
    }))

  // 4. Los 4 packs (idempotente por slug)
  let created = 0
  for (const pack of DIMA_CARD_PACKS) {
    const exists = await db.product.findUnique({ where: { slug: pack.slug } })
    if (exists) continue
    await db.product.create({
      data: {
        name: pack.name,
        slug: pack.slug,
        description: pack.description,
        price: pack.price,
        stock: 9999,
        imageUrl: '/images/dima-cards-pack.png',
        categoryId: category.id,
        supplierId: supplier.id,
        featured: false,
        commissionRate: 9, // 3% × 3 niveles de red
        tags: JSON.stringify(['dima', 'tarjetas', 'red', 'reciclarte']),
      },
    })
    created += 1
  }

  await db.siteSettings.create({ data: { key: DIMA_CARDS_SEED_KEY, value: new Date().toISOString() } })
  seededInThisInstance = true
  return { created }
}
