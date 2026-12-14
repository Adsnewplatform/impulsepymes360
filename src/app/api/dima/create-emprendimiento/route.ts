import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

/**
 * POST /api/dima/create-emprendimiento
 *
 * Crea un nuevo emprendimiento completo en una transacción:
 * - User (con el rol indicado: SADMIN, SUPPLIER, etc.)
 * - Supplier (la empresa/emprendimiento)
 * - Provider (para Web Express)
 * - WebExpress (sitio web con plantilla classic)
 *
 * Body:
 *   - companyName: string (requerido) — nombre del emprendimiento
 *   - email: string (requerido) — email del encargado
 *   - name: string (requerido) — nombre del encargado
 *   - phone?: string
 *   - city?: string
 *   - address?: string
 *   - category?: string (ej: Víveres, Servicios, Restaurantes)
 *   - role?: 'SADMIN' | 'SUPPLIER' (default: SUPPLIER)
 *   - password?: string (default: dimar123)
 *   - sponsorEmail?: string (email del patrocinador, opcional)
 *   - createWebsite?: boolean (default: true)
 *
 * Auth: requiere token de admin (SETUP_TOKEN) o rol ADMIN/SADMIN
 */
export async function POST(req: NextRequest) {
  try {
    // Auth: token OR sesión de admin
    const token = req.nextUrl.searchParams.get('token')
    const expected = process.env.SETUP_TOKEN || 'dimar-setup-2024'
    const hasToken = token === expected

    let authUserId: string | null = null
    if (!hasToken) {
      // Intentar auth por sesión (requireSession manual)
      const { requireRole } = await import('@/lib/security/auth')
      const auth = await requireRole('ADMIN', 'SADMIN')
      if (auth instanceof NextResponse) return auth
      authUserId = (auth as { id: string }).id
    }

    const body = await req.json()
    const {
      companyName,
      email,
      name,
      phone,
      city,
      address,
      category,
      role = 'SUPPLIER',
      password = 'dimar123',
      sponsorEmail,
      createWebsite = true,
    } = body as {
      companyName: string
      email: string
      name: string
      phone?: string
      city?: string
      address?: string
      category?: string
      role?: 'SADMIN' | 'SUPPLIER'
      password?: string
      sponsorEmail?: string
      createWebsite?: boolean
    }

    // Validaciones
    if (!companyName || !email || !name) {
      return NextResponse.json(
        { error: 'companyName, email y name son requeridos' },
        { status: 400 }
      )
    }

    const validRoles = ['SADMIN', 'SUPPLIER']
    if (!validRoles.includes(role)) {
      return NextResponse.json(
        { error: `role debe ser SADMIN o SUPPLIER` },
        { status: 400 }
      )
    }

    // Verificar que el email no exista
    const existingUser = await db.user.findUnique({ where: { email: email.toLowerCase() } })
    if (existingUser) {
      return NextResponse.json(
        { error: `Ya existe un usuario con el email ${email}` },
        { status: 409 }
      )
    }

    // Buscar patrocinador si se especifica
    let sponsorId: string | null = null
    if (sponsorEmail) {
      const sponsor = await db.user.findUnique({ where: { email: sponsorEmail.toLowerCase() } })
      if (!sponsor) {
        return NextResponse.json(
          { error: `Patrocinador no encontrado: ${sponsorEmail}` },
          { status: 400 }
        )
      }
      sponsorId = sponsor.id
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10)

    // Generar slug único
    const slugify = (s: string) =>
      s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    let baseSlug = slugify(companyName) || `emp-${Date.now().toString(36)}`
    let slug = baseSlug
    let slugIdx = 1
    while (await db.websiteExpress.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${slugIdx++}`
    }

    // Crear todo en una transacción
    const result = await db.$transaction(async (tx) => {
      // 1. Crear User
      const user = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          name,
          phone: phone || null,
          city: city || null,
          password: hashedPassword,
          role,
          sponsorId,
          affiliateCode: slugify(name).slice(0, 8).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(),
        },
      })

      // 2. Crear Supplier
      const supplier = await tx.supplier.create({
        data: {
          userId: user.id,
          companyName,
          phone: phone || null,
          address: address || null,
          city: city || null,
          category: category || 'Otro',
        },
      })

      let website = null
      if (createWebsite) {
        // 3. Crear Provider
        const provider = await tx.provider.create({
          data: {
            userId: user.id,
            companyName,
            phone: phone || null,
            address: address || null,
            city: city || null,
            category: category || 'Otro',
            websiteSlug: slug,
            affiliateRate: 3,
            status: 'ACTIVE',
          },
        })

        // 4. Crear WebExpress
        website = await tx.websiteExpress.create({
          data: {
            providerId: provider.id,
            slug,
            template: 'classic',
            primaryColor: '#00A886',
            accentColor: '#F5A623',
            heroTitle: companyName,
            heroSubtitle: `${category || 'Proveedor'} en ${city || 'Ecuador'}`,
            contactEmail: email.toLowerCase(),
            contactPhone: phone || '',
            contactAddress: address || '',
            published: true,
          },
        })
      }

      return { user, supplier, website }
    })

    // Notificar al admin (si no fue el admin quien lo creó)
    if (!hasToken && authUserId) {
      try {
        await db.notification.create({
          data: {
            userId: authUserId,
            type: 'ORDER_RECEIVED',
            title: `Emprendimiento creado: ${companyName}`,
            message: `Se creó el emprendimiento "${companyName}" con encargado ${name} (${email}). ${
              result.website ? `Sitio web: /w/${result.website.slug}` : 'Sin sitio web'
            }`,
            link: '/?module=suppliers',
          },
        })
      } catch { /* noop */ }
    }

    return NextResponse.json({
      ok: true,
      message: 'Emprendimiento creado exitosamente',
      emprendimiento: {
        companyName,
        encargado: {
          name,
          email: email.toLowerCase(),
          role,
        },
        supplier: {
          id: result.supplier.id,
          category: category || 'Otro',
          city: city || null,
        },
        website: result.website
          ? {
              slug: result.website.slug,
              url: `https://dimarclub.com/w/${result.website.slug}`,
            }
          : null,
        credentials: {
          email: email.toLowerCase(),
          password,
        },
      },
      instrucciones: [
        `1. El encargado entra a dimarclub.com con ${email} / ${password}`,
        `2. Su backoffice está en "Mi Backoffice" (si es SUPPLIER) o en el panel admin (si es SADMIN)`,
        result.website ? `3. Su sitio web público está en dimarclub.com/w/${result.website.slug}` : `3. Sin sitio web (createWebsite=false)`,
        `4. Puede empezar a crear productos, ofertas y tareas CPA`,
      ],
    }, { status: 201 })
  } catch (error) {
    console.error('[create-emprendimiento] error:', error)
    return NextResponse.json(
      { error: 'Error al crear emprendimiento', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
