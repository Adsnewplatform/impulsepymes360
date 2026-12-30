import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import bcrypt from 'bcryptjs'

/**
 * POST /api/admin/users/[id]/password
 * Body: { password: string }
 *
 * Permite al admin fijar una contraseña nueva a cualquier usuario
 * (ej. proveedor que olvidó su clave de acceso al backoffice).
 *
 * Seguridad:
 * - Solo ADMIN / SADMIN (requireRole)
 * - Mínimo 6 caracteres
 * - Guarda hasheada con bcrypt y limpia cualquier token de recuperación pendiente
 * - Nunca devuelve el hash anterior
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const password = String(body.password || '')

  if (password.length < 6) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 6 caracteres' },
      { status: 400 }
    )
  }

  const user = await db.user.findUnique({ where: { id }, select: { id: true, email: true, name: true, role: true } })
  if (!user) {
    return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  }

  const hashed = await bcrypt.hash(password, 10)
  await db.user.update({
    where: { id: user.id },
    data: {
      password: hashed,
      resetToken: null,
      resetTokenExpiresAt: null,
    },
  })

  return NextResponse.json({
    ok: true,
    message: `Contraseña actualizada para ${user.name} (${user.email})`,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  })
}
