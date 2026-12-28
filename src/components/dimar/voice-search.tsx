'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'

/**
 * Búsqueda por voz (micrófono) para hablarle a Dima.
 * Usa SpeechRecognition nativo del navegador (Chrome/Edge/Samsung en
 * Android y escritorio). En navegadores sin soporte (iPhone/Safari) el
 * botón sigue visible pero avisa claramente en vez de desaparecer.
 *
 * onText: llega mientras la persona habla (parcial, en vivo).
 * onFinal: llega cuando terminó de hablar — para auto-buscar.
 * onUnsupported: el navegador no tiene reconocimiento de voz.
 * onError: falló el dictado (ej. permiso denegado).
 */

type VoiceCallbacks = {
  onText: (t: string) => void
  onFinal?: (t: string) => void
  onError?: (reason: string) => void
}

export function useVoiceSearch(cb: VoiceCallbacks) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const recRef = useRef<any>(null)
  const cbRef = useRef(cb)
  useEffect(() => {
    cbRef.current = cb
  })

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    setSupported(!!SR)
    return () => {
      try {
        recRef.current?.stop?.()
      } catch {
        /* nada que detener */
      }
    }
  }, [])

  const stop = useCallback(() => {
    try {
      recRef.current?.stop?.()
    } catch {
      /* nada que detener */
    }
    setListening(false)
  }, [])

  const start = useCallback((): boolean => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      cbRef.current.onError?.('unsupported')
      return false
    }
    try {
      recRef.current?.stop?.()
    } catch {
      /* primera vez */
    }
    const rec = new SR()
    rec.lang = 'es-EC'
    rec.interimResults = true
    rec.continuous = false
    let finalText = ''
    rec.onstart = () => setListening(true)
    rec.onend = () => {
      setListening(false)
      const t = finalText.trim()
      if (t) cbRef.current.onFinal?.(t)
    }
    rec.onerror = (e: any) => {
      setListening(false)
      cbRef.current.onError?.(e?.error || 'error')
    }
    rec.onresult = (e: any) => {
      let interim = ''
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i]
        if (res.isFinal) finalText += res[0].transcript
        else interim += res[0].transcript
      }
      cbRef.current.onText((finalText + interim).trim())
    }
    rec.start()
    recRef.current = rec
    return true
  }, [])

  return { listening, supported, start, stop }
}

export function MicButton({
  onText,
  onFinal,
  onUnsupported,
  onError,
  className,
}: VoiceCallbacks & { onUnsupported?: () => void; className?: string }) {
  const cb: VoiceCallbacks = { onText, onFinal, onError }
  const { listening, supported, start, stop } = useVoiceSearch(cb)

  return (
    <button
      type="button"
      aria-label={listening ? 'Detener' : 'Hablar con Dima'}
      title={listening ? 'Escuchando… toca para detener' : supported ? 'Habla con Dima' : 'Tu navegador no permite dictar — usa el micrófono de tu teclado'}
      onClick={() => {
        if (listening) {
          stop()
          return
        }
        const ok = start()
        if (!ok && onUnsupported) onUnsupported()
      }}
      className={className}
      style={listening ? { background: '#DC2626', color: '#fff', borderColor: '#DC2626' } : undefined}
    >
      {listening ? <MicOff size={16} /> : <Mic size={16} />}
    </button>
  )
}
