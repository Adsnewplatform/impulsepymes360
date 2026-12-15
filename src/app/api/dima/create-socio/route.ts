import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'

/**
 * GET /api/dima/create-socio?token=dimar-setup-2024
 *
 * Crea un usuario PARTNER (socio inversionista) de prueba.
 * Credenciales: socio@dimarclub.com / dimar123
 * Patrocinador: admin@dimarclub.com
 *
 * Si ya existe, resetea la contraseña a dimar123.
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')
    const expected = process.env.SETUP_TOKEN || 'dimar-setup-2024'
    if (token !== expected) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const PASSWORD = 'dimar123'
    const hashedPassword = await bcrypt.hash(PASSWORD, 10)

    // Buscar admin para asignar como patrocinador
    const admin = await db.user.findUnique({ where: { email: 'admin@dimarclub.com' } })

    // Verificar si ya existe el socio
    const existing = await db.user.findUnique({ where: { email: 'socio@dimarclub.com' } })

    if (existing) {
      // Resetear contraseña
      await db.user.update({
        where: { id: existing.id },
        data: {
          password: hashedPassword,
          role: 'PARTNER',
          name: 'Socio Inversionista Demo',
          phone: '099555555',
          city: 'Guayaquil',
        },
      })
      // Crear Partner si no existe
      const existingPartner = await db.partner.findUnique({ where: { userId: existing.id } })
      if (!existingPartner) {
        await db.partner.create({
          data: {
            userId: existing.id,
            totalContribution: 1000,
            totalReturns: 0,
            status: 'ACTIVE',
          },
        })
      }
      return NextResponse.json({
        ok: true,
        message: 'Socio actualizado (dimar123)',
        credentials: {
          email: 'socio@dimarclub.com',
          password: 'dimar123',
          role: 'PARTNER',
        },
      })
    }

    // Crear nuevo socio
    const socio = await db.user.create({
      data: {
        email: 'socio@dimarclub.com',
        name: 'Socio Inversionista Demo',
        role: 'PARTNER',
        phone: '099555555',
        city: 'Guayaquil',
        affiliateCode: 'SOCIO-001',
        sponsorId: admin?.id || null,
        password: hashedPassword,
      },
    })

    // Crear registro Partner (socio capitalista)
    const partner = await db.partner.create({
      data: {
        userId: socio.id,
        totalContribution: 1000, // $1000 de inversión inicial demo
        totalReturns: 0,
        status: 'ACTIVE',
      },
    })

    return NextResponse.json({
      ok: true,
      message: 'Socio inversionista creado',
      credentials: {
        email: 'socio@dimarclub.com',
        password: 'dimar123',
        role: 'PARTNER',
      },
      partner: {
        id: partner.id,
        inversion: '$1,000',
        tasaInteres: '5% mensual',
        saldo: '$1,000',
        patrocinador: admin?.name || 'Admin',
      },
      backoffice: 'https://dimarclub.com/?module=partner-backoffice',
    })
  } catch (error) {
    console.error('[create-socio] error:', error)
    return NextResponse.json(
      { error: 'Error', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
