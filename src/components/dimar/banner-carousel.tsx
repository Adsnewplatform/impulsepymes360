'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Banner {
  id: string
  title: string
  imageUrl?: string | null
  videoUrl?: string | null
  gifUrl?: string | null
  linkUrl?: string | null
  /** Duración personalizada de este slide en segundos (3–60). Default: intervalMs */
  durationSec?: number | null
}

interface BannerCarouselProps {
  banners: Banner[]
  /** Milisegundos entre cada transición automática. Default = 8000 (8s) */
  intervalMs?: number
  /** Mostrar controles de flecha. Default true */
  showArrows?: boolean
  /** Mostrar indicadores (puntos) abajo. Default true */
  showDots?: boolean
  /** Pausar auto-rotate al hacer hover. Default true */
  pauseOnHover?: boolean
}

/** Duración mínima/máxima permitida por slide (ms) */
const MIN_SLIDE_MS = 2000
const MAX_SLIDE_MS = 90000

/**
 * Carrusel automático de banners 1320×330.
 * - Auto-rotate cada 8s (o la duración personalizada de cada banner)
 * - Transición suave con fade + crossfade
 * - Precarga TODAS las imágenes al montar (sin "flash" al rotar) y
 *   fade-in progresivo con placeholder shimmer mientras cargan
 * - Controles: flechas izq/der, puntos indicadores
 * - Pausa al hover y al arrastrar (touch swipe básico)
 * - Soporta imágenes, gifs y videos
 * - Loop infinito
 * - Accessible: aria-labels, keyboard navigable, respeta prefers-reduced-motion
 */
export function BannerCarousel({
  banners,
  intervalMs = 8000,
  showArrows = true,
  showDots = true,
  pauseOnHover = true,
}: BannerCarouselProps) {
  const [activeIdx, setActiveIdx] = useState(0)
  const [paused, setPaused] = useState(false)
  /** El usuario pidió reducir movimientos (accesibilidad SO/Chrome): rotamos igual
   *  pero SIN animación (cambio instantáneo de slide, sin fade). */
  const [reducedMotion, setReducedMotion] = useState(false)
  /** URLs de imagen que ya terminaron de cargar (para el fade-in) */
  const [loadedSrcs, setLoadedSrcs] = useState<Set<string>>(new Set())
  const touchStartX = useRef<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const next = useCallback(() => {
    setActiveIdx((prev) => (prev + 1) % banners.length)
  }, [banners.length])

  const prev = useCallback(() => {
    setActiveIdx((p) => (p - 1 + banners.length) % banners.length)
  }, [banners.length])

  const goTo = useCallback((idx: number) => {
    setActiveIdx(idx)
  }, [])

  const markLoaded = useCallback((src: string) => {
    setLoadedSrcs((prev) => {
      if (prev.has(src)) return prev
      const nextSet = new Set(prev)
      nextSet.add(src)
      return nextSet
    })
  }, [])

  // Duración del slide activo: la personalizada (durationSec) o el default
  const activeBanner = banners[activeIdx]
  const slideMs = Math.min(
    MAX_SLIDE_MS,
    Math.max(
      MIN_SLIDE_MS,
      activeBanner?.durationSec && activeBanner.durationSec > 0
        ? activeBanner.durationSec * 1000
        : intervalMs,
    ),
  )

  // Detectar prefers-reduced-motion (cambios en vivo incluidos)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReducedMotion(mq.matches)
    apply()
    mq.addEventListener?.('change', apply)
    return () => mq.removeEventListener?.('change', apply)
  }, [])

  // Auto-rotate con setTimeout (permite duración distinta por slide).
  // NOTA: con prefers-reduced-motion NO se desactiva la rotación (antes el
  // carrusel quedaba clavado en el primer banner); solo se quita la animación.
  useEffect(() => {
    if (paused || banners.length <= 1) return

    const id = setTimeout(next, slideMs)
    return () => clearTimeout(id)
  }, [paused, banners.length, activeIdx, slideMs, next])

  // Reset index si cambia la lista de banners (con useEffect sin setState inmediato)
  useEffect(() => {
    if (activeIdx >= banners.length && banners.length > 0) {
      // defer to next tick para evitar cascada de renders
      const id = requestAnimationFrame(() => setActiveIdx(0))
      return () => cancelAnimationFrame(id)
    }
  }, [banners.length, activeIdx])

  // Touch swipe básico (mobile)
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
  }
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return
    const dx = e.changedTouches[0].clientX - touchStartX.current
    if (Math.abs(dx) > 50) {
      if (dx > 0) prev()
      else next()
    }
    touchStartX.current = null
  }

  if (banners.length === 0) return null

  return (
    <div
      ref={containerRef}
      className="relative w-full rounded-2xl overflow-hidden bg-muted group"
      style={{ maxWidth: '1320px', margin: '0 auto' }}
      onMouseEnter={() => pauseOnHover && setPaused(true)}
      onMouseLeave={() => pauseOnHover && setPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      aria-label="Carrusel de anuncios"
      role="region"
    >
      <div className="relative" style={{ aspectRatio: '1320/330' }}>
        {banners.map((banner, idx) => {
          const isActive = idx === activeIdx
          const imgSrc = banner.gifUrl || banner.imageUrl || null
          const isLoaded = !imgSrc || loadedSrcs.has(imgSrc)
          return (
            <div
              key={banner.id}
              className={cn(
                'absolute inset-0 transition-opacity',
                reducedMotion ? 'duration-0' : 'duration-700',
                isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
              )}
              aria-hidden={!isActive}
            >
              <a
                href={banner.linkUrl || '#'}
                target={banner.linkUrl && banner.linkUrl.startsWith('http') ? '_blank' : undefined}
                rel="noopener noreferrer"
                className="block w-full h-full"
              >
                {/* Placeholder shimmer mientras carga la imagen */}
                {imgSrc && !isLoaded && (
                  <div
                    className="absolute inset-0 animate-pulse bg-gradient-to-br from-muted via-muted-foreground/10 to-muted"
                    aria-hidden="true"
                  />
                )}
                {banner.videoUrl ? (
                  <video
                    src={banner.videoUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                    className={cn(
                      'w-full h-full object-cover transition-opacity duration-500',
                      isLoaded ? 'opacity-100' : 'opacity-0'
                    )}
                    onLoadedData={() => markLoaded(banner.videoUrl as string)}
                  />
                ) : banner.gifUrl ? (
                  <img
                    src={banner.gifUrl}
                    alt={banner.title}
                    className={cn(
                      'w-full h-full object-cover transition-opacity duration-500',
                      isLoaded ? 'opacity-100' : 'opacity-0'
                    )}
                    loading="eager"
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'auto'}
                    onLoad={() => markLoaded(banner.gifUrl as string)}
                  />
                ) : banner.imageUrl ? (
                  <img
                    src={banner.imageUrl}
                    alt={banner.title}
                    className={cn(
                      'w-full h-full object-cover transition-opacity duration-500',
                      isLoaded ? 'opacity-100' : 'opacity-0'
                    )}
                    loading="eager"
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'auto'}
                    onLoad={() => markLoaded(banner.imageUrl as string)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary to-accent text-primary-foreground p-6">
                    <p className="text-lg md:text-2xl font-bold text-center drop-shadow">
                      {banner.title}
                    </p>
                  </div>
                )}
              </a>
            </div>
          )
        })}
      </div>

      {/* Gradient overlay para que los controles se vean bien */}
      {banners.length > 1 && (
        <>
          {/* Flechas */}
          {showArrows && (
            <>
              <button
                type="button"
                onClick={prev}
                aria-label="Anuncio anterior"
                className={cn(
                  'absolute left-3 top-1/2 -translate-y-1/2 z-10 size-10 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-sm text-white flex items-center justify-center transition-opacity',
                  paused ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                )}
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={next}
                aria-label="Siguiente anuncio"
                className={cn(
                  'absolute right-3 top-1/2 -translate-y-1/2 z-10 size-10 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-sm text-white flex items-center justify-center transition-opacity',
                  paused ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                )}
              >
                <ChevronRight className="size-5" />
              </button>
            </>
          )}

          {/* Puntos indicadores */}
          {showDots && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5">
              {banners.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => goTo(idx)}
                  aria-label={`Ir al anuncio ${idx + 1}`}
                  aria-current={idx === activeIdx}
                  className={cn(
                    'h-1.5 rounded-full transition-all',
                    idx === activeIdx
                      ? 'w-6 bg-white'
                      : 'w-1.5 bg-white/50 hover:bg-white/80'
                  )}
                />
              ))}
            </div>
          )}

          {/* Badge de contador (esquina superior derecha) */}
          <div className="absolute top-3 right-3 z-10 px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-sm text-white text-[10px] font-medium tabular-nums">
            {activeIdx + 1} / {banners.length}
          </div>
        </>
      )}
    </div>
  )
}
