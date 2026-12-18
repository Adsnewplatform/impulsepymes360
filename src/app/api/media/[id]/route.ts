import { NextRequest, NextResponse } from 'next/server'
import { loadMedia } from '@/lib/media-store'

/**
 * GET /api/media/[id]
 *
 * Sirve una imagen almacenada con cache inmutable de 1 año + ETag (304).
 * El navegador descarga la imagen UNA sola vez; después la sirve desde cache.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const media = await loadMedia(id)
  if (!media) {
    return new NextResponse('Not found', { status: 404 })
  }

  const etag = `"${id}"`
  if (req.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers: { ETag: etag } })
  }

  const bytes = new Uint8Array(media.data)
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      'Content-Type': media.mime,
      'Content-Length': String(bytes.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: etag,
    },
  })
}
