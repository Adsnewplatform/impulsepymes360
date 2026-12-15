import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * GET /api/crm/contacts
 *
 * ADMIN/SADMIN: ve todos los contactos CRM.
 * SUPPLIER: ve solo sus contactos propios (assignedTo = su userId).
 *
 * POST /api/crm/contacts
 *
 * ADMIN/SADMIN: crea contacto global.
 * SUPPLIER: crea contacto propio (assignedTo = su userId, source = SUPPLIER).
 *   Soporta crear 1 en 1 o hasta 4 en 1 (array de contactos).
 */
export async function GET() {
  const auth = await requireRole('ADMIN', 'SADMIN', 'SUPPLIER')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string }

  const where = user.role === 'ADMIN' || user.role === 'SADMIN'
    ? {}
    : { assignedTo: user.id }

  const contacts = await db.crmContact.findMany({
    where,
    include: { activities: true },
    orderBy: { createdAt: 'desc' },
    take: 200,
  })
  return NextResponse.json(contacts)
}

export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN', 'SADMIN', 'SUPPLIER')
  if (auth instanceof NextResponse) return auth
  const user = auth as { id: string; role: string }

  const body = await req.json()

  // Soporta 1 contacto (objeto) o hasta 4 (array)
  const contacts = Array.isArray(body) ? body : [body]
  if (contacts.length > 4) {
    return NextResponse.json(
      { error: 'Máximo 4 contactos por creación' },
      { status: 400 }
    )
  }

  const created = []
  for (const c of contacts) {
    if (!c.name?.trim() || !c.email?.trim()) continue // saltar inválidos

    const contact = await db.crmContact.create({
      data: {
        name: c.name.trim(),
        email: c.email.trim().toLowerCase(),
        phone: c.phone?.trim() || null,
        company: c.company?.trim() || null,
        stage: c.stage || 'LEAD',
        value: c.value || 0,
        source: user.role === 'SUPPLIER' ? 'SUPPLIER' : (c.source || 'WEB'),
        notes: c.notes?.trim() || null,
        tags: c.tags ? JSON.stringify(c.tags) : null,
        assignedTo: user.role === 'SUPPLIER' ? user.id : (c.assignedTo || user.id),
      },
    })
    created.push(contact)
  }

  return NextResponse.json(
    created.length === 1 ? created[0] : created,
    { status: 201 }
  )
}
