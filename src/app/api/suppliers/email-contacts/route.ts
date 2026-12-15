import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { getEmailProvider } from '@/lib/services/email'

/**
 * GET /api/suppliers/email-contacts
 * Devuelve los contactos propios del proveedor (CRM contacts con
 * assignedTo = userId).
 *
 * POST /api/suppliers/email-contacts
 * Envía un email a los contactos propios del proveedor (SIN aprobación
 * del admin, porque son sus contactos privados).
 *
 * Body:
 *   - subject: string (requerido)
 *   - content: string (requerido)
 *   - contactIds?: string[] (IDs específicos de contactos; si vacío, envía a todos)
 */
export async function GET() {
  const auth = await requireRole('SUPPLIER', 'ADMIN', 'SADMIN')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string }

  try {
    const where = user.role === 'ADMIN' || user.role === 'SADMIN'
      ? {}
      : { assignedTo: user.id }

    const contacts = await db.crmContact.findMany({
      where,
      select: { id: true, name: true, email: true, phone: true, company: true, stage: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })

    return NextResponse.json({ ok: true, contacts, total: contacts.length })
  } catch (error) {
    console.error('[suppliers/email-contacts GET] error:', error)
    return NextResponse.json({ ok: true, contacts: [], total: 0 })
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole('SUPPLIER', 'ADMIN', 'SADMIN')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string; name: string }

  try {
    const body = await req.json()
    const { subject, content, contactIds } = body as {
      subject: string
      content: string
      contactIds?: string[]
    }

    if (!subject?.trim() || !content?.trim()) {
      return NextResponse.json(
        { error: 'El asunto y el contenido son obligatorios' },
        { status: 400 }
      )
    }

    // Obtener los contactos del proveedor
    const where: Record<string, unknown> =
      user.role === 'ADMIN' || user.role === 'SADMIN'
        ? {}
        : { assignedTo: user.id }

    if (contactIds && Array.isArray(contactIds) && contactIds.length > 0) {
      where.id = { in: contactIds }
    }

    const contacts = await db.crmContact.findMany({
      where,
      select: { id: true, name: true, email: true },
      take: 200,
    })

    if (contacts.length === 0) {
      return NextResponse.json(
        { error: 'No tienes contactos para enviar. Agrega contactos desde el CRM.' },
        { status: 400 }
      )
    }

    // Enviar emails
    const provider = getEmailProvider()
    let sent = 0
    let failed = 0
    const errors: string[] = []
    const isHtml = content.includes('<')

    const html = (contactName: string) => `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(120deg, #00A886, #F5A623); padding: 20px; text-align: center;">
          <h1 style="color: white; margin: 0; font-size: 22px;">${user.name}</h1>
          <p style="color: rgba(255,255,255,0.8); margin: 4px 0 0; font-size: 12px;">vía Dimarclub</p>
        </div>
        <div style="padding: 24px; background: #ffffff;">
          <h2 style="color: #0f766e; margin: 0 0 16px;">${subject}</h2>
          <div style="color: #374151; line-height: 1.6;">${isHtml ? content : content.replace(/\n/g, '<br/>')}</div>
        </div>
        <div style="padding: 16px; text-align: center; font-size: 11px; color: #9ca3af; background: #f9fafb;">
          <p>Este correo fue enviado por ${user.name} a través de Dimarclub.</p>
          <p>© ${new Date().getFullYear()} Dimarclub — dimarclub.com</p>
        </div>
      </div>
    `

    // Enviar en lotes de 5
    for (let i = 0; i < contacts.length; i += 5) {
      const batch = contacts.slice(i, i + 5)
      const results = await Promise.all(
        batch.map((c) =>
          provider.send({
            to: c.email,
            subject: subject,
            html: html(c.name || 'estimado contacto'),
            text: content.replace(/{nombre}/g, c.name || 'estimado contacto'),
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
      message: `Email enviado a ${sent} de ${contacts.length} contactos${failed > 0 ? ` (${failed} fallidos)` : ''}`,
      sent,
      failed,
      total: contacts.length,
    })
  } catch (error) {
    console.error('[suppliers/email-contacts POST] error:', error)
    return NextResponse.json(
      { error: 'Error al enviar el email', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
