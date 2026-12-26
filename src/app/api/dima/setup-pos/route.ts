import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

/**
 * GET /api/dima/setup-pos?token=dimar-setup-2024
 *
 * Crea (o resetea) la cuenta del DESPACHADOR/CAJERO del Almacén para operar
 * el Punto de Venta tipo app (pos-app). El despachador queda como miembro de
 * Dimarclub (tiene su propio código de afiliado) y su cuenta va ligada al
 * proveedor "Almacén", que es el catálogo que vende por el POS.
 *
 * Parámetros opcionales (query):
 *  - email        (default pos@dimarclub.com)
 *  - password     (default dimar123)
 *  - name         (default Caja Almacén)
 *  - companyName  (default Almacén Central Dimarclub)
 *  - city         (default Guayaquil)
 *  - phone        (default 099555666)
 *
 * Si el Almacén no tiene productos, siembra 4 productos demo para que la caja
 * se pueda usar de inmediato (se pueden editar/eliminar desde el backoffice).
 * IDEMPOTENTE: se puede ejecutar varias veces sin duplicar nada.
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')
    const expected = process.env.SETUP_TOKEN || 'dimar-setup-2024'
    if (token !== expected) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const q = req.nextUrl.searchParams
    const EMAIL = (q.get('email') || 'pos@dimarclub.com').toLowerCase().trim()
    const PASSWORD = q.get('password') || 'dimar123'
    const NAME = (q.get('name') || 'Caja Almacén').trim()
    const COMPANY = (q.get('companyName') || 'Almacén Central Dimarclub').trim()
    const CITY = (q.get('city') || 'Guayaquil').trim()
    const PHONE = (q.get('phone') || '099555666').trim()

    const results: string[] = []
    const hashedPassword = await bcrypt.hash(PASSWORD, 10)

    // 1. Crear o actualizar al despachador (miembro Dimarclub con código propio)
    const existingUser = await db.user.findUnique({ where: { email: EMAIL } })
    let userId: string
    if (existingUser) {
      await db.user.update({
        where: { id: existingUser.id },
        data: { password: hashedPassword, role: 'SUPPLIER', name: NAME, phone: PHONE, city: CITY },
      })
      userId = existingUser.id
      results.push(`${EMAIL} actualizado (SUPPLIER, ${PASSWORD})`)
    } else {
      const code = await generateCode('POS')
      const newUser = await db.user.create({
        data: {
          email: EMAIL,
          name: NAME,
          role: 'SUPPLIER',
          phone: PHONE,
          city: CITY,
          affiliateCode: code,
          password: hashedPassword,
        },
      })
      userId = newUser.id
      results.push(`${EMAIL} creado (SUPPLIER, código ${code})`)
    }

    // Asegurar que el despachador tenga código de afiliado propio
    const userFinal = await db.user.findUnique({ where: { id: userId }, select: { affiliateCode: true } })
    if (!userFinal?.affiliateCode) {
      const code = await generateCode('POS')
      await db.user.update({ where: { id: userId }, data: { affiliateCode: code } })
      results.push(`Código de afiliado asignado: ${code}`)
    }

    // 2. Crear o actualizar el Almacén (proveedor) ligado a su cuenta
    let supplier = await db.supplier.findUnique({ where: { userId } })
    if (supplier) {
      supplier = await db.supplier.update({
        where: { id: supplier.id },
        data: { companyName: COMPANY, city: CITY, phone: PHONE, verified: true },
      })
      results.push(`Almacén actualizado: ${COMPANY}`)
    } else {
      supplier = await db.supplier.create({
        data: { userId, companyName: COMPANY, city: CITY, phone: PHONE, verified: true, category: 'Almacén' },
      })
      results.push(`Almacén creado: ${COMPANY}`)
    }

    // 3. Si el Almacén no tiene productos, sembrar catálogo demo (editable después)
    let demoCreated = 0
    const productCount = await db.product.count({ where: { supplierId: supplier.id } })
    if (productCount === 0) {
      const categoryId = await ensureCategory()
      const demo = [
        { name: 'Bolso PubliBags Dimarclub', slug: 'pos-bolso-publibags', price: 25, stock: 50 },
        { name: 'Álbum de Cromos Dimarclub', slug: 'pos-album-cromos', price: 10, stock: 100 },
        { name: 'Sticker Pack Dimarclub', slug: 'pos-sticker-pack', price: 3, stock: 200 },
        { name: 'Kit Emprendedor Dimarclub', slug: 'pos-kit-emprendedor', price: 15, stock: 30 },
      ]
      for (const p of demo) {
        const exists = await db.product.findUnique({ where: { slug: p.slug } })
        if (exists) {
          // Reasignar al almacén si el slug quedó huérfano de otra corrida
          if (exists.supplierId !== supplier.id) {
            await db.product.update({ where: { id: exists.id }, data: { supplierId: supplier.id, stock: p.stock, status: 'ACTIVE' } })
            demoCreated += 1
          }
          continue
        }
        await db.product.create({
          data: {
            name: p.name,
            slug: p.slug,
            description: 'Producto demo del Punto de Venta. Edítalo o elimínalo desde el backoffice del almacén.',
            price: p.price,
            stock: p.stock,
            categoryId,
            supplierId: supplier.id,
            status: 'ACTIVE',
            commissionRate: 5,
          },
        })
        demoCreated += 1
      }
      if (demoCreated > 0) results.push(`Catálogo demo creado: ${demoCreated} productos (editables desde el backoffice)`)
    }

    const finalUser = await db.user.findUnique({
      where: { id: userId },
      select: { affiliateCode: true, name: true },
    })

    return NextResponse.json({
      ok: true,
      message: 'Cuenta del Punto de Venta creada/actualizada',
      results,
      credentials: {
        email: EMAIL,
        password: PASSWORD,
        rol: 'SUPPLIER',
        almacen: COMPANY,
        ciudad: CITY,
        codigo_afiliado_despachador: finalUser?.affiliateCode || null,
        app_url: 'https://dimarclub.com/?module=pos-app',
      },
      instrucciones: [
        '1. En la computadora/tablet del almacén abre: dimarclub.com/?module=pos-app',
        '2. La app abre directa en su propia pantalla de login (sin backoffice)',
        '3. Inicia sesión con el email y password de arriba',
        '4. La caja queda abierta: escanea/carga productos, identifica al cliente con su código Dimarclub y cobra',
        '5. Para dejarla siempre a mano: Ctrl+D (favorito) o "Añadir a pantalla de inicio" en tablet',
        '6. Los productos demo se pueden editar/eliminar con esa misma cuenta (Módulo Proveedor → Productos)',
      ],
    })
  } catch (error) {
    console.error('[setup-pos] error:', error)
    return NextResponse.json(
      { error: 'Error al crear la cuenta del POS', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}

/** Genera un código de afiliado único con el prefijo dado (ej: POS-123) */
async function generateCode(prefix: string): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const num = Math.floor(100 + Math.random() * 900)
    const code = `${prefix}-${num}`
    const taken = await db.user.findFirst({ where: { affiliateCode: code }, select: { id: true } })
    if (!taken) return code
  }
  return `${prefix}-${Date.now().toString().slice(-6)}`
}

/** Busca una categoría para los productos demo (crea "Almacén Dimarclub" si no hay ninguna usable) */
async function ensureCategory(): Promise<string> {
  const any = await db.category.findFirst({ orderBy: { name: 'asc' }, select: { id: true } })
  if (any) return any.id
  const created = await db.category.create({
    data: { name: 'Almacén Dimarclub', slug: 'almacen-dimarclub', icon: 'Warehouse' },
  })
  return created.id
}
