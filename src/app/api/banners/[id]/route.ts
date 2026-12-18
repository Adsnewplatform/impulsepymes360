import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { setBannerDuration, removeBannerDuration } from '@/lib/media-store'

/**
 * PATCH /api/banners/[id]
 *
 * Whitelist de campos editables (evita que campos desconocidos rompan Prisma).
 * `durationSec` (3–60) se guarda en SiteSettings.banner_durations.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth
  const { id } = await params
  const body = await req.json()

  const data: Record<string, unknown> = {}
  if (typeof body.title === 'string') data.title = body.title
  if (body.imageUrl !== undefined) data.imageUrl = body.imageUrl || null
  if (body.videoUrl !== undefined) data.videoUrl = body.videoUrl || null
  if (body.gifUrl !== undefined) data.gifUrl = body.gifUrl || null
  if (body.linkUrl !== undefined) data.linkUrl = body.linkUrl || null
  if (typeof body.placement === 'string') data.placement = body.placement
  if (typeof body.width === 'number') data.width = body.width
  if (typeof body.height === 'number') data.height = body.height
  if (typeof body.active === 'boolean') data.active = body.active
  if (typeof body.order === 'number') data.order = body.order
  if (body.endDate !== undefined) data.endDate = body.endDate ? new Date(body.endDate) : null

  const banner = await db.banner.update({ where: { id }, data })

  if (typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)) {
    const sec = await setBannerDuration(id, body.durationSec)
    return NextResponse.json({ ...banner, durationSec: sec })
  }
  return NextResponse.json(banner)
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth
  const { id } = await params
  await db.banner.delete({ where: { id } })
  await removeBannerDuration(id)
  return NextResponse.json({ ok: true })
}
