// Inventario para el Día 0 (lectura pura, no modifica nada).
// La URL de conexión se lee de PRODUCTION.md y JAMÁS se imprime ni se loguea.
import { readFileSync } from 'fs'
import { PrismaClient } from '@prisma/client'

const md = readFileSync('/home/z/my-project/PRODUCTION.md', 'utf8')
const m = md.match(/postgres(?:ql)?:\/\/[^"\s]+/)
if (!m) { console.error('No hay URL en PRODUCTION.md'); process.exit(1) }
process.env.DATABASE_URL = m[0]

const db = new PrismaClient()

const count = async (name, fn) => {
  try { console.log(`${name.padEnd(34)} ${await fn()}`) }
  catch (e) { console.log(`${name.padEnd(34)  } ERROR: ${e.message.split('\n')[0]}`) }
}

async function main() {
  console.log('=== INVENTARIO PRODUCCIÓN (solo lectura) ===\n')
  await count('Escaneos RefHit (total)', () => db.refHit.count())
  const hits = await db.refHit.groupBy({ by: ['code'], _count: { code: true }, orderBy: { _count: { code: 'desc' } }, take: 12 })
  for (const h of hits) console.log(`   escaneo ${h.code.padEnd(16)} x${h._count.code}`)

  await count('Pedidos Order (total)', () => db.order.count())
  const orders = await db.order.groupBy({ by: ['status'], _count: { status: true } })
  for (const o of orders) console.log(`   estado ${o.status.padEnd(12)} x${o._count.status}`)
  await count('Pagos Payment', () => db.payment.count())
  await count('Comisiones Commission', () => db.commission.count())
  await count('Carritos Cart', () => db.cart.count())
  await count('Entregas Delivery', () => db.delivery.count())
  await count('Postulaciones Application', () => db.application.count())
  await count('Socios Partner', () => db.partner.count())
  await count('Aportes PartnerContribution', () => db.partnerContribution.count())
  await count('Suscriptores EmailSubscriber', () => db.emailSubscriber.count())

  console.log('\n=== USUARIOS ===')
  await count('Usuarios User (total)', () => db.user.count())
  const byRole = await db.user.groupBy({ by: ['role'], _count: { role: true } })
  for (const r of byRole) console.log(`   ${r.role.padEnd(12)} x${r._count.role}`)
  await count('En la red con sponsor', () => db.user.count({ where: { sponsorId: { not: null } } }))
  await count('Con código de afiliado', () => db.user.count({ where: { affiliateCode: { not: null } } }))

  console.log('\n=== CATÁLOGO (esto SE CONSERVA) ===')
  await count('Productos Product', () => db.product.count())
  await count('Categorías Category', () => db.category.count())
  await count('Proveedores Supplier', () => db.supplier.count())
  await count('Ofertas Offer', () => db.offer.count())

  await db.$disconnect()
}
main()
