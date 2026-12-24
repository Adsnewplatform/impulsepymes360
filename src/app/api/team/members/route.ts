import { randomBytes } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { requireRole } from '@/lib/security/auth'
import { ensureTeamColumns } from '@/lib/ensure-team-columns'

// ---------- POST /api/team/members ----------
// Añade un miembro al equipo del admin autenticado.
// Dos modos según si el email ya existe en Dimarclub:
//  1. Existe → se asigna a su equipo (adminId). Si makeSoper y su rol era
//     CLIENT/AFFILIATE, se promueve a SOPER. No se toca su red (sponsorId).
//  2. No existe → se crea cuenta SOPER nueva con contraseña temporal
//     "dimar123", entra a la red del admin como N1 (sponsorId = admin)
//     y queda bajo su mando (adminId = admin).
export async function POST(req: NextRequest) {
  await ensureTeamColumns()
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 255) : ''
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 40) : ''
  const city = typeof body.city === 'string' ? body.city.trim().slice(0, 100) : ''
  const makeSoper = body.makeSoper === true

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Ingresa un email válido' }, { status: 400 })
  }

  const admin = await db.user.findUnique({ where: { id: auth.id } })
  if (!admin) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })

  try {
    const existing = await db.user.findUnique({ where: { email } })

    // ----- Modo 1: usuario existente → asignar al equipo -----
    if (existing) {
      if (existing.id === admin.id) {
        return NextResponse.json({ error: 'No puedes agregarte a ti mismo' }, { status: 400 })
      }
      if (existing.adminId && existing.adminId !== admin.id) {
        return NextResponse.json(
          { error: `${existing.name} ya pertenece al equipo de otro admin` },
          { status: 409 },
        )
      }
      if (existing.role === 'ADMIN' || existing.role === 'SADMIN') {
        return NextResponse.json({ error: 'No puedes agregar otro admin a tu equipo' }, { status: 400 })
      }

      const becomesSoper =
        makeSoper && (existing.role === 'CLIENT' || existing.role === 'AFFILIATE')
      const updated = await db.user.update({
        where: { id: existing.id },
        data: {
          adminId: admin.id,
          ...(becomesSoper ? { role: 'SOPER' } : {}),
        },
        select: { id: true, name: true, email: true, role: true },
      })
      return NextResponse.json({
        member: updated,
        created: false,
        message: becomesSoper
          ? `${updated.name} ahora es soper de tu proyecto`
          : `${updated.name} se unió a tu equipo`,
      })
    }

    // ----- Modo 2: usuario nuevo → crear soper -----
    if (!name) {
      return NextResponse.json(
        { error: 'El email no está registrado: escribe el nombre para crear la cuenta del soper' },
        { status: 400 },
      )
    }

    const affiliatePrefix = name.replace(/[^a-z0-9]/gi, '').slice(0, 4).toUpperCase() || 'SOPER'
    let affiliateCode = ''
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `${affiliatePrefix}-${randomBytes(4).toString('hex').toUpperCase()}`
      const duplicate = await db.user.findFirst({ where: { affiliateCode: candidate } })
      if (!duplicate) {
        affiliateCode = candidate
        break
      }
    }
    if (!affiliateCode) {
      return NextResponse.json({ error: 'No se pudo generar el código; intenta de nuevo' }, { status: 503 })
    }

    const created = await db.user.create({
      data: {
        email,
        name,
        password: await bcrypt.hash('dimar123', 12),
        role: 'SOPER',
        phone: phone || null,
        city: city || null,
        // Red: el soper entra como N1 bajo el admin; y opera bajo su mando.
        sponsorId: admin.id,
        adminId: admin.id,
        affiliateCode,
      },
      select: { id: true, name: true, email: true, role: true, affiliateCode: true },
    })

    return NextResponse.json({
      member: created,
      created: true,
      tempPassword: 'dimar123',
      message: `Soper ${created.name} creado. Envíale su contraseña temporal: dimar123`,
    }, { status: 201 })
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      return NextResponse.json({ error: 'Ese email ya está registrado' }, { status: 409 })
    }
    return NextResponse.json({ error: 'No se pudo completar la operación' }, { status: 500 })
  }
}

// ---------- DELETE /api/team/members?memberId=... ----------
// Quita a un miembro del equipo del admin (no borra la cuenta ni la red).
export async function DELETE(req: NextRequest) {
  await ensureTeamColumns()
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  const memberId = req.nextUrl.searchParams.get('memberId')
  if (!memberId) {
    return NextResponse.json({ error: 'Falta el miembro a quitar' }, { status: 400 })
  }

  const member = await db.user.findUnique({ where: { id: memberId } })
  if (!member || member.adminId !== auth.id) {
    return NextResponse.json({ error: 'Ese usuario no está en tu equipo' }, { status: 404 })
  }

  await db.user.update({ where: { id: memberId }, data: { adminId: null } })
  return NextResponse.json({ ok: true, message: `${member.name} salió de tu equipo (su cuenta y red quedan intactas)` })
}
