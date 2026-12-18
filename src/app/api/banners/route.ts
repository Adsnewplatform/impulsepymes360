import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { getBannerDurations, mergeDurations, setBannerDuration } from '@/lib/media-store'

// GET /api/banners?all=true → TODOS los banners (para admin)
// GET /api/banners → solo activos (para el marketplace)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const showAll = searchParams.get('all') === 'true'

  const [banners, durations] = await Promise.all([
    db.banner.findMany({
      where: showAll ? {} : { active: true },
      orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
    }),
    getBannerDurations(),
  ])
  return NextResponse.json(mergeDurations(banners, durations))
}

export async function POST(req: Request) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth
  const body = await req.json()
  const banner = await db.banner.create({
    data: {
      title: body.title, imageUrl: body.imageUrl || null, videoUrl: body.videoUrl || null,
      gifUrl: body.gifUrl || null, linkUrl: body.linkUrl || null, placement: body.placement || 'HOME_MAIN',
      width: body.width || 1320, height: body.height || 330, active: body.active ?? true, order: body.order || 0,
      endDate: body.endDate ? new Date(body.endDate) : null,
    },
  })
  // Duración personalizada del banner en el carrusel (3–60s, default 8)
  if (typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)) {
    await setBannerDuration(banner.id, body.durationSec)
  }
  return NextResponse.json({ ...banner, durationSec: body.durationSec || 8 }, { status: 201 })
}
