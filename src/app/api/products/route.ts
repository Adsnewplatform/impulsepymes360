import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { ensureDimaCardPacks } from '@/lib/seed-tarjetas'

export async function GET(req: NextRequest) {
  // Seed idempotente de los packs de tarjetas Dima (una sola vez por instancia)
  try {
    await ensureDimaCardPacks()
  } catch (seedErr) {
    console.error('[products] seed tarjetas:', seedErr)
  }

  const { searchParams } = new URL(req.url)
  const q = searchParams.get('q') || ''
  const categoryId = searchParams.get('categoryId')
  const supplierId = searchParams.get('supplierId')
  const featured = searchParams.get('featured') === 'true'
  const sort = searchParams.get('sort') || 'newest'
  const limit = parseInt(searchParams.get('limit') || '100')

  const where: Record<string, unknown> = { status: 'ACTIVE' }

  // Busqueda en lenguaje natural: "secadoras de cacao en sto domingo" debe
  // encontrar "Secadoras de cacao". Separamos en palabras clave (sin
  // stopwords), cualquier palabra puede matchear nombre, descripcion,
  // tienda o ciudad del proveedor, y rankeamos por cuantas coinciden.
  const STOPWORDS = new Set(['por', 'con', 'para', 'los', 'las', 'del', 'que', 'sin', 'sus', 'mas', 'hay', 'donde', 'como'])
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const words = q.split(/[\s,]+/).map(norm).filter((w) => w.length >= 3 && !STOPWORDS.has(w)).slice(0, 6)

  let ranked = false
  if (q) {
    if (words.length > 0) {
      where.OR = words.map((w) => ({
        OR: [
          { name: { contains: w, mode: 'insensitive' } },
          { description: { contains: w, mode: 'insensitive' } },
          { supplier: { is: { companyName: { contains: w, mode: 'insensitive' } } } },
          { supplier: { is: { city: { contains: w, mode: 'insensitive' } } } },
        ],
      }))
      ranked = true
    } else {
      // Frase sin palabras utiles (ej. "de en"): fallback a frase exacta
      where.name = { contains: q, mode: 'insensitive' }
    }
  }

  if (categoryId) where.categoryId = categoryId
  if (supplierId) where.supplierId = supplierId
  if (featured) where.featured = true

  let orderBy: Record<string, string> = { createdAt: 'desc' }
  if (sort === 'price-asc') orderBy = { price: 'asc' }
  if (sort === 'price-desc') orderBy = { price: 'desc' }
  if (sort === 'rating') orderBy = { rating: 'desc' }

  const products = await db.product.findMany({
    where,
    orderBy,
    take: limit,
    include: { category: true, supplier: { select: { companyName: true, city: true } } },
  })

  // Relevancia primero cuando hay busqueda y el usuario no pidió un orden explícito:
  // gana el producto que matchea más palabras de la consulta.
  if (ranked && sort === 'newest') {
    const score = (p: (typeof products)[number]) => {
      const hay = norm(`${p.name} ${p.description || ''} ${p.supplier?.companyName || ''} ${p.supplier?.city || ''}`)
      return words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0)
    }
    products.sort((a, b) => score(b) - score(a))
  }

  return NextResponse.json(products)
}

export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN', 'SUPPLIER')
  if (auth instanceof NextResponse) return auth
  const body = await req.json()
  const slugify = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  // Derivar supplierId del usuario autenticado cuando es SUPPLIER (no se permite spoofing desde el cliente)
  let supplierId = body.supplierId
  if (!supplierId && auth.role === 'SUPPLIER') {
    const supplier = await db.supplier.findUnique({ where: { userId: auth.id }, select: { id: true } })
    if (!supplier) return NextResponse.json({ error: 'No tienes proveedor asociado' }, { status: 403 })
    supplierId = supplier.id
  }
  if (!supplierId) {
    return NextResponse.json({ error: 'supplierId es requerido' }, { status: 400 })
  }

  const { supplierId: _omit, ...rest } = body
  const product = await db.product.create({
    data: {
      ...rest,
      supplierId,
      slug: body.slug || slugify(`${body.name}-${body.sku || Date.now()}`),
      compareAtPrice: body.compareAtPrice === '' || body.compareAtPrice == null ? null : Number(body.compareAtPrice),
      tags: body.tags ? JSON.stringify(body.tags) : null,
      status: body.status || 'ACTIVE',
    },
  })
  return NextResponse.json(product, { status: 201 })
}
