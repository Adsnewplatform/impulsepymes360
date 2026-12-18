import { db } from '@/lib/db'
import crypto from 'crypto'

/**
 * Almacén de medios y configuración de banners SIN cambios de schema.
 *
 * Usa la tabla existente `SiteSettings` (key/value) para:
 *  1. `media:<id>`     → JSON con la imagen optimizada en base64 (WebP comprimido con Sharp)
 *  2. `banner_durations` → JSON { <bannerId>: segundos } (duración de cada banner en el carrusel)
 *
 * Ventaja: funciona de inmediato en producción sin `prisma db push`.
 * Las imágenes se sirven vía /api/media/[id] con cache inmutable de 1 año.
 */

const DURATIONS_KEY = 'banner_durations'

export const MEDIA_KEY_PREFIX = 'media:'
export const MAX_MEDIA_BYTES = 4 * 1024 * 1024 // 4MB (límite de body en Vercel ≈ 4.5MB)
export const BANNER_OPT_WIDTH = 1320 // Ancho objetivo del banner 1320×330

export interface StoredMedia {
  url: string
  filename: string
  mime: string
  width: number
  height: number
  size: number
}

interface MediaPayload {
  f: string // filename
  m: string // mime
  w: number // width
  h: number // height
  s: number // size (bytes decodificados)
  d: string // base64
}

/** Guarda un buffer de imagen y devuelve su URL servible `/api/media/<id>`. */
export async function storeMedia(
  filename: string,
  mime: string,
  width: number,
  height: number,
  data: Buffer,
): Promise<StoredMedia> {
  const id = crypto.randomUUID()
  const key = `${MEDIA_KEY_PREFIX}${id}`
  const payload: MediaPayload = {
    f: filename.slice(0, 200),
    m: mime,
    w: Math.max(0, Math.round(width)),
    h: Math.max(0, Math.round(height)),
    s: data.length,
    d: data.toString('base64'),
  }
  await db.siteSettings.upsert({
    where: { key },
    create: { key, value: JSON.stringify(payload) },
    update: { value: JSON.stringify(payload) },
  })
  return { url: `/api/media/${id}`, filename: payload.f, mime, width: payload.w, height: payload.h, size: data.length }
}

/** Lee un medio almacenado. Devuelve null si no existe. */
export async function loadMedia(id: string): Promise<{ mime: string; data: Buffer; width: number; height: number } | null> {
  const row = await db.siteSettings.findUnique({ where: { key: `${MEDIA_KEY_PREFIX}${id}` } })
  if (!row) return null
  try {
    const meta = JSON.parse(row.value) as MediaPayload
    return {
      mime: meta.m || 'image/webp',
      data: Buffer.from(meta.d, 'base64'),
      width: meta.w || 0,
      height: meta.h || 0,
    }
  } catch {
    return null
  }
}

/** Lee el mapa de duraciones { bannerId: segundos }. */
export async function getBannerDurations(): Promise<Record<string, number>> {
  const row = await db.siteSettings.findUnique({ where: { key: DURATIONS_KEY } })
  if (!row) return {}
  try {
    const parsed = JSON.parse(row.value)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

/** Guarda la duración (3–60s) de un banner en el mapa de configuración. */
export async function setBannerDuration(bannerId: string, durationSec: number): Promise<number> {
  const sec = Math.min(60, Math.max(3, Math.round(durationSec)))
  const map = await getBannerDurations()
  map[bannerId] = sec
  const value = JSON.stringify(map)
  await db.siteSettings.upsert({
    where: { key: DURATIONS_KEY },
    create: { key: DURATIONS_KEY, value },
    update: { value },
  })
  return sec
}

/** Elimina la duración de un banner borrado (best-effort). */
export async function removeBannerDuration(bannerId: string): Promise<void> {
  try {
    const map = await getBannerDurations()
    if (!(bannerId in map)) return
    delete map[bannerId]
    const value = JSON.stringify(map)
    await db.siteSettings.upsert({
      where: { key: DURATIONS_KEY },
      create: { key: DURATIONS_KEY, value },
      update: { value },
    })
  } catch {
    // best-effort
  }
}

/** Fusiona las duraciones guardadas sobre una lista de banners (default 8s). */
export function mergeDurations<T extends { id: string; durationSec?: number }>(
  banners: T[],
  durations: Record<string, number>,
  fallback = 8,
): Array<T & { durationSec: number }> {
  return banners.map((b) => ({ ...b, durationSec: durations[b.id] ?? fallback }))
}
