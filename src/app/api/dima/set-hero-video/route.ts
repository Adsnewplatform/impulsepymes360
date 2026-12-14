import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/dima/set-hero-video?token=dimar-setup-2024&slug=<slug>&url=<youtube-url>
 *
 * Actualiza el heroVideoUrl de un WebsiteExpress por su slug.
 * Útil para setear el video de YouTube sin tener que pasar por el editor
 * (ej: cuando el bug anterior no lo guardaba).
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')
    const expected = process.env.SETUP_TOKEN || 'dimar-setup-2024'
    if (token !== expected) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const slug = req.nextUrl.searchParams.get('slug')
    const url = req.nextUrl.searchParams.get('url')

    if (!slug) {
      return NextResponse.json({ error: 'slug requerido' }, { status: 400 })
    }

    const site = await db.websiteExpress.findUnique({ where: { slug } })
    if (!site) {
      return NextResponse.json({ error: 'Sitio no encontrado' }, { status: 404 })
    }

    // Si no se pasa url, limpiar el campo (null)
    const heroVideoUrl = url || null

    const updated = await db.websiteExpress.update({
      where: { id: site.id },
      data: { heroVideoUrl },
    })

    return NextResponse.json({
      ok: true,
      message: url ? 'Video actualizado' : 'Video eliminado (null)',
      site: {
        id: updated.id,
        slug: updated.slug,
        heroVideoUrl: updated.heroVideoUrl,
      },
    })
  } catch (error) {
    console.error('[set-hero-video] error:', error)
    return NextResponse.json(
      { error: 'Error', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
