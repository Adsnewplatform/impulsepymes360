import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

/**
 * GET /api/dima/delete-ad?token=dimar-setup-2024&id=<advertisement-id>
 *
 * Borra un Advertisement por su ID. Útil para limpiar anuncios huerfanos
 * (ej: un Advertisement con placement HEADER que se unifico en el carrusel
 * y ya no se quiere mostrar).
 *
 * Si no se pasa id, lista todos los Advertisement con sus placements para
 * que el admin pueda verlos y elegir cual borrar.
 */
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('token')
    const expected = process.env.SETUP_TOKEN || 'dimar-setup-2024'
    if (token !== expected) {
      return NextResponse.json({ error: 'Token inválido' }, { status: 401 })
    }

    const id = req.nextUrl.searchParams.get('id')

    // Modo lista: mostrar todos los Advertisement
    if (!id) {
      const ads = await db.advertisement.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true, title: true, placement: true, imageUrl: true,
          status: true, createdAt: true,
        },
        take: 50,
      })
      return NextResponse.json({
        ok: true,
        message: 'No se pasó id. Mostrando todos los Advertisement.',
        total: ads.length,
        ads,
        usage: 'Para borrar: /api/dima/delete-ad?token=dimar-setup-2024&id=<id>',
      })
    }

    // Modo borrar: eliminar el Advertisement por id
    const existing = await db.advertisement.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: 'Advertisement no encontrado', id }, { status: 404 })
    }

    await db.advertisement.delete({ where: { id } })

    return NextResponse.json({
      ok: true,
      message: 'Advertisement borrado',
      deleted: {
        id: existing.id,
        title: existing.title,
        placement: existing.placement,
        imageUrl: existing.imageUrl,
      },
    })
  } catch (error) {
    console.error('[delete-ad] error:', error)
    return NextResponse.json(
      { error: 'Error', detail: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
