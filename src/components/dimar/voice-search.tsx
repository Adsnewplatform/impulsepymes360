'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'

/**
 * Busqueda por voz (micrófono) para hablarle a Dima.
 * Usa SpeechRecognition nativo del navegador (Chrome/Edge/Samsung en
 * Android y escritorio). En navegadores sin soporte (iOS Safari) el botón
 * no se muestra y el buscador queda solo por texto.
 */

export function useVoiceSearch(onText: (t: string) => void) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const recRef = useRef<any>(null)
  const onTextRef = useRef(onText)
  useEffect(() => {
    onTextRef.current = onText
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

  const start = useCallback(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    try {
      recRef.current?.stop?.()
    } catch {
      /* primera vez */
    }
    const rec = new SR()
    rec.lang = 'es-EC'
    rec.interimResults = true
    rec.continuous = false
    rec.onstart = () => setListening(true)
    rec.onend = () => setListening(false)
    rec.onerror = () => setListening(false)
    rec.onresult = (e: any) => {
      let transcript = ''
      for (let i = 0; i < e.results.length; i++) {
        transcript += e.results[i][0].transcript
      }
      onTextRef.current(transcript)
    }
    rec.start()
    recRef.current = rec
  }, [])

  const stop = useCallback(() => {
    try {
      recRef.current?.stop?.()
    } catch {
      /* nada que detener */
    }
    setListening(false)
  }, [])

  return { listening, supported, start, stop }
}

export function MicButton({ onText, className }: { onText: (t: string) => void; className?: string }) {
  const { listening, supported, start, stop } = useVoiceSearch(onText)
  if (!supported) return null
  return (
    <button
      type="button"
      aria-label={listening ? 'Detener' : 'Hablar con Dima'}
      title={listening ? 'Escuchando… toca para detener' : 'Habla con Dima'}
      onClick={listening ? stop : start}
      className={className}
      style={
        listening
          ? { background: '#DC2626', color: '#fff', borderColor: '#DC2626' }
          : undefined
      }
    >
      {listening ? <MicOff size={16} /> : <Mic size={16} />}
    </button>
  )
}
