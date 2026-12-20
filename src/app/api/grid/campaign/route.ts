import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']
const SPACES_PER_PAGE = 300

/**
 * POST /api/grid/campaign  (ADMIN)
 * Body opcional: { year?: number }  — default: año actual
 *
 * Crea la campaña Grid PubliBags del año con sus 12 páginas mensuales
 * (Enero–Diciembre) y 300 espacios QR por página ($20 cada uno).
 *
 * Es IDEMPOTENTE y AUTO-REPARABLE: si ya existe una campaña ACTIVE la
 * reutiliza, crea los meses que falten y completa los espacios que
 * falten (por si una creación previa quedó incompleta). Nunca duplica.
 */
export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  const body = await req.json().catch(() => ({}))
  const year = typeof body.year === 'number' && body.year > 2000 ? Math.floor(body.year) : new Date().getFullYear()

  let campaign = await db.gridCampaign.findFirst({ where: { status: 'ACTIVE' } })
  let created = false
  if (!campaign) {
    campaign = await db.gridCampaign.create({
      data: { name: `Grid PubliBags ${year}`, year, status: 'ACTIVE' },
    })
    created = true
  }

  // Asegurar las 12 páginas mensuales (crear solo las que falten)
  const existingPages = await db.gridPage.findMany({ where: { campaignId: campaign.id } })
  const pagesByMonth = new Map(existingPages.map((p) => [p.month, p]))
  let spacesCreated = 0
  for (let month = 1; month <= 12; month += 1) {
    let page = pagesByMonth.get(month)
    if (!page) {
      page = await db.gridPage.create({
        data: { campaignId: campaign.id, month, monthName: MONTHS[month - 1], totalSpaces: SPACES_PER_PAGE },
      })
    }

    // Completar espacios faltantes de la página (auto-reparación)
    const count = await db.gridSpace.count({ where: { pageId: page.id } })
    const total = page.totalSpaces || SPACES_PER_PAGE
    if (count < total) {
      const maxPos = await db.gridSpace.aggregate({ where: { pageId: page.id }, _max: { position: true } })
      const start = (maxPos._max.position || 0) + 1
      const missing = total - count
      const result = await db.gridSpace.createMany({
        data: Array.from({ length: missing }, (_, i) => ({
          pageId: page.id,
          position: start + i,
          status: 'AVAILABLE',
          purchasePrice: 20,
        })),
      })
      spacesCreated += result.count
    }
  }

  return NextResponse.json(
    {
      campaign,
      created,
      spacesCreated,
      message: created
        ? `Campaña ${campaign.name} creada con 12 meses × ${SPACES_PER_PAGE} espacios`
        : spacesCreated > 0
          ? `Campaña verificada y completada (+${spacesCreated} espacios)`
          : 'La campaña ya estaba completa',
    },
    { status: created ? 201 : 200 },
  )
}
