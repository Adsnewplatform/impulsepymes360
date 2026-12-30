'use client'

import * as React from 'react'
import { useCallback, useRef, useState } from 'react'
import { UploadCloud, Loader2, X, Link2, AlertCircle, ImageIcon, Wand2 } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'

interface UploadResponse {
  url: string
  thumbUrl: string
  filename: string
  size: number
}

interface OptimizeResponse {
  url: string
  originalSize?: number
  size?: number
  savings?: string
  error?: string
}

export interface ImageUploadProps {
  /** URL actual (valor controlado). Acepta null (ej. campo vacío en BD) y se normaliza a "" */
  value?: string | null
  /** Callback que recibe la URL final (subida o pegada) */
  onChange: (url: string) => void
  /** Etiqueta opcional */
  label?: string
  /** Clase extra del contenedor */
  className?: string
  /** Ancho máximo al comprimir en el cliente (px). Default 1600 */
  maxWidth?: number
}

/** Tamaño mínimo (bytes) a partir del cual vale la pena comprimir */
const COMPRESS_THRESHOLD = 150 * 1024
/** Calidad JPEG/WebP de la compresión en cliente */
const COMPRESS_QUALITY = 0.85

/**
 * Comprime una imagen en el navegador con canvas antes de subirla:
 * - Redimensiona a `maxWidth` de ancho (sin agrandar)
 * - Re-encodea a WebP (o JPEG como fallback) al 85% de calidad
 * - Devuelve null si no conviene comprimir (GIF animado, ya pequeña, sin ganancia)
 */
async function compressImageFile(
  file: File,
  maxWidth: number,
): Promise<{ file: File; width: number; height: number } | null> {
  if (file.type === 'image/gif') return null // canvas perdería la animación
  if (file.size < COMPRESS_THRESHOLD) return null // ya es liviana
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxWidth / bitmap.width)
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      bitmap.close()
      return null
    }
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close()

    let blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', COMPRESS_QUALITY))
    let type = 'image/webp'
    let ext = '.webp'
    if (!blob) {
      blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', COMPRESS_QUALITY))
      type = 'image/jpeg'
      ext = '.jpg'
    }
    if (!blob || blob.size >= file.size) return null // sin ganancia, subir original

    const newName = file.name.replace(/\.[^.]+$/, '') + ext
    return { file: new File([blob], newName, { type }), width: w, height: h }
  } catch {
    return null
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/**
 * Componente reutilizable de subida de imágenes.
 *
 * - Dropzone / clic para subir (POST /api/upload).
 * - COMPRESIÓN AUTOMÁTICA en el navegador (WebP, máx `maxWidth` de ancho)
 *   → sube hasta 10x menos datos y las imágenes cargan mucho más rápido.
 * - Previsualización con indicador de carga y tamaño final optimizado.
 * - Validación: solo imágenes, máx 5MB.
 * - Botón "Optimizar" para URLs externas pegadas (las re-encodea con Sharp
 *   en el servidor y las sirve desde /api/media con cache de 1 año).
 * - Input alternativo para pegar una URL de imagen directamente.
 */
export function ImageUpload({
  value,
  onChange,
  label,
  className,
  maxWidth = 1600,
}: ImageUploadProps) {
  // Normalización defensiva: null/undefined (campos vacíos en BD) → ""
  const safeValue = value ?? ''
  const toast = useAppStore((s) => s.toast)
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [optimizing, setOptimizing] = useState(false)
  /** Info de tamaño tras subir/optimizar: [antes, después] */
  const [sizeInfo, setSizeInfo] = useState<{ before?: number; after: number } | null>(null)

  const resetInput = () => {
    if (inputRef.current) inputRef.current.value = ''
  }

  const uploadFile = useCallback(
    async (file: File) => {
      setError(null)
      if (!file.type.startsWith('image/')) {
        setError('Solo se permiten imágenes (PNG, JPG, WebP, GIF).')
        toast('Formato no permitido', 'error')
        return
      }
      if (file.size > 5 * 1024 * 1024) {
        setError('La imagen excede 5MB.')
        toast('La imagen excede 5MB', 'error')
        return
      }

      setUploading(true)
      try {
        const originalSize = file.size
        // Compresión automática en el navegador
        const compressed = await compressImageFile(file, maxWidth)
        const toUpload = compressed?.file ?? file
        if (compressed && compressed.file.size < originalSize * 0.9) {
          toast(`Imagen optimizada: ${formatBytes(originalSize)} → ${formatBytes(compressed.file.size)}`, 'success')
        }

        const fd = new FormData()
        fd.append('file', toUpload)
        const res = await fetch('/api/upload', { method: 'POST', body: fd })
        const data = (await res.json()) as UploadResponse & { error?: string }
        if (!res.ok) {
          throw new Error(data.error || 'Error al subir la imagen')
        }
        setSizeInfo({ before: compressed ? originalSize : undefined, after: data.size ?? originalSize })
        onChange(data.url)
        if (!compressed) toast('Imagen subida correctamente')
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al subir la imagen'
        setError(msg)
        toast(msg, 'error')
      } finally {
        setUploading(false)
        resetInput()
      }
    },
    [onChange, toast, maxWidth],
  )

  /** Optimiza una URL externa pegada (ej. postimg.cc) con Sharp en el servidor */
  const optimizeExternalUrl = useCallback(async () => {
    if (!safeValue.startsWith('http')) return
    setOptimizing(true)
    setError(null)
    try {
      const res = await fetch('/api/upload/optimize-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: value }),
      })
      const data = (await res.json()) as OptimizeResponse
      if (!res.ok) throw new Error(data.error || 'No se pudo optimizar')
      setSizeInfo({ before: data.originalSize, after: data.size ?? 0 })
      onChange(data.url)
      const saved = data.savings ? ` (-${data.savings})` : ''
      toast(`Imagen optimizada: ${formatBytes(data.originalSize || 0)} → ${formatBytes(data.size || 0)}${saved}`, 'success')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo optimizar'
      setError(msg)
      toast(msg, 'error')
    } finally {
      setOptimizing(false)
    }
  }, [value, onChange, toast])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) uploadFile(file)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) uploadFile(file)
  }

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragOver(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      inputRef.current?.click()
    }
  }

  const handleRemove = () => {
    onChange('')
    setError(null)
    setSizeInfo(null)
    resetInput()
  }

  const isExternalUrl = safeValue.startsWith('http')
  const isOurMedia = safeValue.startsWith('/api/media/')

  return (
    <div className={cn('grid gap-1.5', className)}>
      {label && <label className="text-sm font-medium text-foreground">{label}</label>}

      {safeValue && !uploading ? (
        <div className="rounded-lg border bg-card overflow-hidden">
          <div className="relative group">
            <img
              src={safeValue}
              alt="Vista previa"
              className="w-full max-h-40 object-cover"
              onError={(e) => {
                const t = e.currentTarget as HTMLImageElement
                t.style.opacity = '0.3'
              }}
            />
            <button
              type="button"
              onClick={handleRemove}
              className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-background/95 backdrop-blur px-2 py-1 text-xs font-medium text-destructive border border-border shadow-sm hover:bg-destructive hover:text-white transition-colors"
              title="Eliminar imagen"
            >
              <X className="size-3" /> Eliminar
            </button>
          </div>
          <div className="px-3 py-2 flex items-center justify-between gap-2 bg-muted/30">
            <span className="text-xs text-muted-foreground truncate flex items-center gap-1.5">
              <ImageIcon className="size-3 shrink-0" />
              {sizeInfo?.before ? (
                <span className="text-emerald-600 font-medium">
                  Optimizada: {formatBytes(sizeInfo.before)} → {formatBytes(sizeInfo.after)}
                </span>
              ) : (
                safeValue.length > 50 ? '…' + safeValue.slice(-45) : safeValue
              )}
            </span>
            <span className="flex items-center gap-2 shrink-0">
              {/* Botón para optimizar URLs externas pesadas (postimg, etc.) */}
              {isExternalUrl && !isOurMedia && (
                <button
                  type="button"
                  onClick={optimizeExternalUrl}
                  disabled={optimizing}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline disabled:opacity-60"
                  title="Comprime esta imagen externa en el servidor y la sirve desde Dimarclub"
                >
                  {optimizing ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
                  Optimizar
                </button>
              )}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="text-xs font-medium text-primary hover:underline"
              >
                Cambiar
              </button>
            </span>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => !uploading && inputRef.current?.click()}
          onKeyDown={handleKeyDown}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={cn(
            'relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 text-center cursor-pointer transition-colors min-h-[140px]',
            dragOver
              ? 'border-primary bg-primary/5'
              : 'border-border hover:border-primary/50 hover:bg-muted/40',
            uploading && 'pointer-events-none opacity-80',
          )}
        >
          {uploading ? (
            <>
              <Loader2 className="size-7 text-primary animate-spin" />
              <p className="text-sm font-medium text-foreground">Subiendo imagen…</p>
              <p className="text-xs text-muted-foreground">Optimizando y comprimiendo</p>
            </>
          ) : (
            <>
              <div className="grid place-items-center size-10 rounded-full bg-primary/10 text-primary">
                <UploadCloud className="size-5" />
              </div>
              <p className="text-sm font-medium text-foreground">
                Arrastra una imagen o haz clic
              </p>
              <p className="text-xs text-muted-foreground">
                PNG, JPG, WebP o GIF · máx 5MB · se comprime automáticamente
              </p>
            </>
          )}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleInputChange}
          />
        </div>
      )}

      {error && (
        <p className="text-xs text-destructive flex items-center gap-1.5">
          <AlertCircle className="size-3.5 shrink-0" />
          {error}
        </p>
      )}

      {/* Alternativa: pegar URL */}
      <div className="grid gap-1.5">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link2 className="size-3" />
          <span>o pega una URL de imagen</span>
        </div>
        <input
          type="url"
          value={safeValue.startsWith('http') ? safeValue : ''}
          onChange={(e) => {
            onChange(e.target.value)
            setError(null)
            setSizeInfo(null)
          }}
          placeholder="https://i.postimg.cc/xyz/banner.jpg"
          className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs placeholder:text-muted-foreground/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:border-ring"
        />
        {isExternalUrl && !isOurMedia && (
          <p className="text-[11px] text-muted-foreground flex items-center gap-1">
            <Wand2 className="size-3 text-emerald-600 shrink-0" />
            Tip: haz clic en <span className="font-medium text-emerald-600">Optimizar</span> para comprimir
            esta imagen externa y que cargue al instante.
          </p>
        )}
      </div>
    </div>
  )
}

export default ImageUpload
