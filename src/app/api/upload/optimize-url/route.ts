import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { getSessionUser } from '@/lib/security/auth'
import { storeMedia, BANNER_OPT_WIDTH } from '@/lib/media-store'

/**
 * POST /api/upload/optimize-url  { url }
 *
 * Descarga una imagen externa (ej. postimg.cc), la optimiza con Sharp
 * (rotación EXIF, máx 1320px de ancho, WebP calidad 80) y la almacena en la
 * base de datos. Devuelve la URL optimizada `/api/media/<id>`, lista para
 * reemplazar a la original en banners y logos.
 *
 * Los GIF se guardan crudos para conservar la animación.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  let body: { url?: string }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo inválido' }, { status: 400 })
  }

  const url = (body.url || '').trim()
  if (!/^https?:\/\//i.test(url)) {
    return NextResponse.json({ error: 'URL inválida (debe iniciar con http/https)' }, { status: 400 })
  }

  // Descargar con timeout y límite de tamaño
  let res: Response
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'Dimarclub-Optimizer/1.0 (+https://dimarclub.com)' },
      redirect: 'follow',
    })
  } catch {
    return NextResponse.json({ error: 'No se pudo descargar la imagen (timeout o red)' }, { status: 502 })
  }
  if (!res.ok) {
    return NextResponse.json({ error: `La descarga falló (HTTP ${res.status})` }, { status: 502 })
  }

  const contentType = (res.headers.get('content-type') || '').split(';')[0].trim()
  if (!contentType.startsWith('image/')) {
    return NextResponse.json({ error: `La URL no apunta a una imagen (${contentType || 'desconocido'})` }, { status: 415 })
  }

  const original = Buffer.from(await res.arrayBuffer())
  const originalSize = original.length
  if (originalSize > 15 * 1024 * 1024) {
    return NextResponse.json({ error: 'La imagen original excede 15MB' }, { status: 413 })
  }

  try {
    if (contentType === 'image/gif') {
      // GIF animado: guardar crudo (Sharp perdería la animación)
      const stored = await storeMedia('banner.gif', 'image/gif', 0, 0, original)
      return NextResponse.json({
        url: stored.url,
        originalSize,
        size: stored.size,
        width: stored.width,
        height: stored.height,
        note: 'GIF guardado sin cambios (animación preservada)',
      })
    }

    const optimized = await sharp(original)
      .rotate() // respeta la orientación EXIF
      .resize({ width: BANNER_OPT_WIDTH, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true })

    const stored = await storeMedia(
      'banner-optimizado.webp',
      'image/webp',
      optimized.info.width,
      optimized.info.height,
      optimized.data,
    )

    return NextResponse.json({
      url: stored.url,
      originalSize,
      size: stored.size,
      width: stored.width,
      height: stored.height,
      savings: `${Math.max(1, Math.round((1 - stored.size / Math.max(1, originalSize)) * 100))}%`,
    })
  } catch (err) {
    console.error('[upload/optimize-url] error:', err)
    return NextResponse.json({ error: 'No se pudo optimizar la imagen (formato no soportado)' }, { status: 415 })
  }
}
