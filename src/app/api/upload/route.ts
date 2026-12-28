import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { getSessionUser } from '@/lib/security/auth'
import { storeMedia, MAX_MEDIA_BYTES } from '@/lib/media-store'

/**
 * POST /api/upload  (multipart/form-data, campo "file")
 *
 * Recibe una imagen (ya comprimida en el cliente con canvas) y la almacena
 * en la base de datos para servirse desde /api/media/[id] con cache inmutable.
 * El cliente comprime a WebP/JPEG antes de subir; aquí solo validamos y guardamos.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Formulario inválido' }, { status: 400 })
  }

  const file = form.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Falta el archivo' }, { status: 400 })
  }
  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Solo se permiten imágenes' }, { status: 415 })
  }
  if (file.size > MAX_MEDIA_BYTES) {
    return NextResponse.json({ error: 'La imagen excede 4MB. Comprímela e intenta de nuevo.' }, { status: 413 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())

  // Validar que realmente sea una imagen legible (Sharp). Los GIF se guardan
  // crudos para conservar la animación; el resto debe decodificar bien.
  let width = 0
  let height = 0
  try {
    const meta = await sharp(buffer).metadata()
    width = meta.width || 0
    height = meta.height || 0
  } catch {
    if (file.type !== 'image/gif') {
      return NextResponse.json({ error: 'El archivo no es una imagen válida' }, { status: 415 })
    }
  }

  try {
    const stored = await storeMedia(file.name || 'imagen', file.type, width, height, buffer)
    return NextResponse.json({
      url: stored.url,
      thumbUrl: stored.url,
      filename: stored.filename,
      size: stored.size,
      width: stored.width,
      height: stored.height,
    })
  } catch (err) {
    console.error('[upload] error:', err)
    return NextResponse.json({ error: 'Error al guardar la imagen' }, { status: 500 })
  }
}
