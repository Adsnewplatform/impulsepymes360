import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * GET /api/pos/lookup
 *
 * Identifica al cliente en la caja del POS:
 *  - ?code=DIMAR-001 → busca por código de afiliado (case-insensitive)
 *  - ?phone=099...   → busca por teléfono (contiene los dígitos)
 *  - ?email=x@y.com  → busca por email
 *
 * El cajero puede escribir el código O el teléfono del cliente Dimarclub.
 * Solo operadores del POS (SUPPLIER / ADMIN / SADMIN).
 */
export async function GET(req: NextRequest) {
  const auth = await requireRole('SUPPLIER', 'ADMIN')
  if (auth instanceof NextResponse) return auth

  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')?.trim()
  const phone = searchParams.get('phone')?.trim()
  const email = searchParams.get('email')?.trim().toLowerCase()

  if (!code && !phone && !email) {
    return NextResponse.json({ error: 'Indica código, teléfono o email del cliente' }, { status: 400 })
  }

  const where = code
    ? { affiliateCode: { equals: code.toUpperCase() } }
    : email
      ? { email }
      : { phone: { contains: phone } }

  const client = await db.user.findFirst({
    where,
    select: { id: true, name: true, affiliateCode: true, city: true, phone: true, role: true },
  })

  if (!client) {
    return NextResponse.json({ found: false, error: 'Cliente no encontrado en Dimarclub' })
  }

  return NextResponse.json({
    found: true,
    id: client.id,
    name: client.name,
    affiliateCode: client.affiliateCode,
    city: client.city,
    phone: client.phone,
    role: client.role,
  })
}
