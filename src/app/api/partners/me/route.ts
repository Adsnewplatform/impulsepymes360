import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSessionUser } from '@/lib/security/auth'

/**
 * GET /api/partners/me
 *
 * Devuelve el perfil del socio inversionista (Partner) autenticado,
 * incluyendo sus contribuciones de capital.
 */
export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json(null)

  const partner = await db.partner.findUnique({
    where: { userId: user.id },
    include: {
      contributions: {
        orderBy: { date: 'desc' },
      },
    },
  })

  if (!partner) return NextResponse.json(null)

  // Calcular retorno mensual estimado (5% según lo acordado)
  const monthlyRate = 5
  const monthlyReturn = (partner.totalContribution * monthlyRate) / 100

  return NextResponse.json({
    ...partner,
    monthlyRate,
    monthlyReturn,
    contributions: partner.contributions.map((c) => ({
      ...c,
      returnRate: c.returnRate || monthlyRate,
      monthlyReturn: (c.amount * (c.returnRate || monthlyRate)) / 100,
    })),
  })
}
