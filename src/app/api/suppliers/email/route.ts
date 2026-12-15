import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { getEmailProvider } from '@/lib/services/email'

/**
 * GET /api/suppliers/email
 * Devuelve los destinatarios disponibles (miembros de la comunidad) y el
 * historial de emails enviados por el proveedor.
 *
 * Acceso: SUPPLIER + ADMIN/SADMIN
 */
export async function GET() {
  const auth = await requireRole('SUPPLIER', 'ADMIN', 'SADMIN')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string; name: string }

  try {
    // Miembros de la comunidad: todos los usuarios activos (sin contar COURIER)
    const members = await db.user.findMany({
      where: { role: { not: 'COURIER' } },
      select: {
        id: true, name: true, email: true, role: true, city: true,
      },
      orderBy: { name: 'asc' },
      take: 500,
    })

    // Conteos por rol para los filtros
    const counts = {
      total: members.length,
      clients: members.filter((m) => m.role === 'CLIENT').length,
      affiliates: members.filter((m) => m.role === 'AFFILIATE' || m.role === 'SOPER').length,
      suppliers: members.filter((m) => m.role === 'SUPPLIER').length,
      partners: members.filter((m) => m.role === 'PARTNER').length,
      admins: members.filter((m) => m.role === 'ADMIN' || m.role === 'SADMIN').length,
    }

    return NextResponse.json({
      ok: true,
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        role: m.role,
        city: m.city,
      })),
      counts,
      sender: {
        name: user.name,
      },
    })
  } catch (error) {
    console.error('[suppliers/email GET] error:', error)
    return NextResponse.json({ error: 'Error al cargar miembros' }, { status: 500 })
  }
}

/**
 * POST /api/suppliers/email
 * Envía un email a los miembros de la comunidad seleccionados.
 *
 * Body:
 *   - subject: string (requerido)
 *   - content: string (requerido, HTML o texto)
 *   - recipients: 'ALL' | 'CLIENTS' | 'AFFILIATES' | 'SUPPLIERS' | 'PARTNERS' | 'ADMINS' (default ALL)
 *   - specificEmails?: string[] (emails específicos si recipients = 'CUSTOM')
 *
 * El email se envía desde el proveedor con el template de Dimarclub.
 * Acceso: SUPPLIER + ADMIN/SADMIN
 */
export async function POST(req: NextRequest) {
  const auth = await requireRole('SUPPLIER', 'ADMIN', 'SADMIN')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string; name: string }

  try {
    const body = await req.json()
    const { subject, content, recipients = 'ALL', specificEmails } = body as {
      subject: string
      content: string
      recipients?: 'ALL' | 'CLIENTS' | 'AFFILIATES' | 'SUPPLIERS' | 'PARTNERS' | 'ADMINS' | 'CUSTOM'
      specificEmails?: string[]
    }

    if (!subject?.trim() || !content?.trim()) {
      return NextResponse.json(
        { error: 'El asunto y el contenido son obligatorios' },
        { status: 400 }
      )
    }

    // Obtener destinatarios
    let members: { email: string; name: string }[] = []
    if (recipients === 'CUSTOM' && Array.isArray(specificEmails) && specificEmails.length > 0) {
      // Buscar los emails específicos
      const found = await db.user.findMany({
        where: { email: { in: specificEmails.map((e) => e.toLowerCase()) } },
        select: { email: true, name: true },
      })
      members = found
    } else {
      const roleFilter: Record<string, string[]> = {
        CLIENTS: ['CLIENT'],
        AFFILIATES: ['AFFILIATE', 'SOPER'],
        SUPPLIERS: ['SUPPLIER'],
        PARTNERS: ['PARTNER'],
        ADMINS: ['ADMIN', 'SADMIN'],
        ALL: ['CLIENT', 'AFFILIATE', 'SOPER', 'SUPPLIER', 'PARTNER', 'ADMIN', 'SADMIN'],
      }
      const roles = roleFilter[recipients] || roleFilter.ALL
      const found = await db.user.findMany({
        where: { role: { in: roles } },
        select: { email: true, name: true },
        take: 500, // límite de seguridad
      })
      members = found
    }

    if (members.length === 0) {
      return NextResponse.json(
        { error: 'No hay destinatarios para enviar' },
        { status: 400 }
      )
    }

    // Enviar emails
    const provider = getEmailProvider()
    let sent = 0
    let failed = 0
    const errors: string[] = []
    const isHtml = content.includes('<') // detectar si es HTML

    const html = `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(120deg, #00A886, #F5A623); padding: 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">Dimarclub</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 4px 0 0; font-size: 12px;">Mensaje de ${user.name}</p>
        </div>
        <div style="padding: 24px; background: #ffffff;">
          <h2 style="color: #0f766e; margin: 0 0 16px;">${subject}</h2>
          <div style="color: #374151; line-height: 1.6;">${isHtml ? content : content.replace(/\n/g, '<br/>')}</div>
        </div>
        <div style="padding: 16px; text-align: center; font-size: 11px; color: #9ca3af; background: #f9fafb;">
          <p>Recibiste este correo porque eres miembro de la comunidad Dimarclub.</p>
          <p>© ${new Date().getFullYear()} Dimarclub — dimarclub.com</p>
        </div>
      </div>
    `

    // Enviar en lotes de 5 para no saturar
    for (let i = 0; i < members.length; i += 5) {
      const batch = members.slice(i, i + 5)
      const results = await Promise.all(
        batch.map((m) =>
          provider.send({
            to: m.email,
            subject: `[Dimarclub] ${subject}`,
            html: html.replace(/{nombre}/g, m.name || 'estimado miembro'),
            text: content.replace(/{nombre}/g, m.name || 'estimado miembro'),
          })
        )
      )
      for (const r of results) {
        if (r.success) sent++
        else {
          failed++
          if (r.error) errors.push(r.error.substring(0, 100))
        }
      }
    }

    return NextResponse.json({
      ok: true,
      message: `Email enviado a ${sent} de ${members.length} miembros${failed > 0 ? ` (${failed} fallidos)` : ''}`,
      sent,
      failed,
      total: members.length,
      provider: process.env.EMAIL_PROVIDER || 'dev',
      errors: errors.slice(0, 5),
    })
  } catch (error) {
    console.error('[suppliers/email POST] error:', error)
    return NextResponse.json(
      { error: 'Error al enviar el email', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
