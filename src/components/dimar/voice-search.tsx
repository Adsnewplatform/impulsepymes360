'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { toast as sonnerToast } from 'sonner'

/**
 * Búsqueda por voz (micrófono) para hablarle a Dima.
 * Usa SpeechRecognition nativo del navegador (Chrome/Edge/Samsung en
 * Android y escritorio). En navegadores sin soporte (iPhone/Safari) el
 * botón sigue visible pero avisa claramente en vez de desaparecer.
 *
 * Regla de oro: NUNCA falla en silencio. Cualquier error (permiso
 * bloqueado, micrófono sin acceso en Windows, sin voz, red…) produce un
 * aviso que le dice a la persona exactamente qué hacer.
 *
 * onText: llega mientras la persona habla (parcial, en vivo).
 * onFinal: llega cuando terminó de hablar — para auto-buscar.
 * onUnsupported: el navegador no tiene reconocimiento de voz.
 * onError: falló el dictado (ej. permiso denegado) — además MicButton
 *   ya muestra su propio aviso, úsalo solo para lógica extra.
 */

type VoiceCallbacks = {
  onText: (t: string) => void
  onFinal?: (t: string) => void
  onError?: (reason: string) => void
}

/** Mensaje claro y accionable para cada tipo de falla del micrófono. */
export function voiceErrorMessage(reason: string): string | null {
  switch (reason) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'El micrófono está bloqueado para dimarclub.com. Haz clic en el candado junto a la dirección → Micrófono → Permitir → recarga la página (F5).'
    case 'audio-capture':
      return 'No encuentro tu micrófono. En la laptop: Configuración de Windows → Privacidad y seguridad → Micrófono → activa el acceso para el navegador.'
    case 'no-speech':
      return 'No te escuché. Toca el micrófono otra vez y habla un poquito más cerca.'
    case 'network':
      return 'No pude conectar con el servicio de voz. Revisa tu internet e intenta otra vez.'
    case 'language-not-supported':
      return 'El dictado en español no está disponible en este navegador. Escríbele a Dima tu búsqueda.'
    case 'unsupported':
      return 'Este navegador no permite dictar. Usa Google Chrome o el micrófono de tu teclado.'
    case 'aborted':
      return null // lo detuvo la persona a propósito: sin aviso
    default:
      return 'El micrófono no respondió. Intenta otra vez; si sigue igual, escribe tu búsqueda y Dima te ayuda igual.'
  }
}

function getSR(): (new () => any) | null {
  if (typeof window === 'undefined') return null
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null
}

export function useVoiceSearch(cb: VoiceCallbacks) {
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(false)
  const recRef = useRef<any>(null)
  const langRef = useRef('es-EC')
  const cbRef = useRef(cb)
  useEffect(() => {
    cbRef.current = cb
  })

  useEffect(() => {
    setSupported(!!getSR())
    return () => {
      try {
        recRef.current?.abort?.()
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
    const SRCtor = getSR()
    if (!SRCtor) {
      cbRef.current.onError?.('unsupported')
      return false
    }
    try {
      recRef.current?.abort?.()
    } catch {
      /* primera vez */
    }

    // Chequeo previo del permiso: si ya está bloqueado, avisar al instante
    // con las instrucciones en vez de esperar el error de Chrome (o peor,
    // que la ventanita de permiso nunca aparezca y "no pase nada").
    const perms = (navigator as any)?.permissions
    const begin = () => {
      try {
        const rec = new SRCtor()
        rec.lang = langRef.current
        rec.interimResults = true
        rec.continuous = false
        rec.maxAlternatives = 1
        let finalText = ''
        rec.onstart = () => setListening(true)
        rec.onend = () => {
          setListening(false)
          const t = finalText.trim()
          if (t) cbRef.current.onFinal?.(t)
        }
        rec.onerror = (e: any) => {
          setListening(false)
          const reason: string = e?.error || 'error'
          // Si el navegador no tiene español listo, reintentar con el
          // español de América Latina antes de rendirse.
          if (reason === 'language-not-supported' && langRef.current !== 'es-419') {
            langRef.current = 'es-419'
            setTimeout(() => begin(), 150)
            return
          }
          cbRef.current.onError?.(reason)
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
      } catch {
        setListening(false)
        cbRef.current.onError?.('start-failed')
      }
    }

    if (perms?.query) {
      perms
        .query({ name: 'microphone' })
        .then((st: PermissionStatus) => {
          if (st.state === 'denied') {
            cbRef.current.onError?.('not-allowed')
          } else {
            begin()
          }
        })
        .catch(() => begin())
    } else {
      begin()
    }
    return true
  }, [])

  return { listening, supported, start, stop }
}

export function MicButton({
  onText,
  onFinal,
  className,
}: VoiceCallbacks & { className?: string }) {
  const { listening, supported, start, stop } = useVoiceSearch({
    onText,
    onFinal,
    onError: (reason) => {
      // Aviso para CUALQUIER falla, con instrucciones exactas y tiempo de
      // leer (12s para permisos, 6s para lo demás) — nunca falla en silencio.
      const msg = voiceErrorMessage(reason)
      if (msg) {
        const long = reason === 'not-allowed' || reason === 'service-not-allowed' || reason === 'audio-capture'
        sonnerToast.warning(msg, { duration: long ? 12000 : 6000 })
      }
    },
  })

  const handleClick = () => {
    if (listening) {
      stop()
      return
    }
    const ok = start()
    if (!ok) return
    // Guía en el momento justo: así la ventanita de Chrome no se pierde.
    sonnerToast.info('Dima te escucha… si el navegador pregunta por el micrófono, elige "Permitir".', { duration: 5000 })
  }

  return (
    <button
      type="button"
      aria-label={listening ? 'Detener micrófono' : 'Hablar con Dima'}
      title={
        listening
          ? 'Escuchando… toca para detener'
          : supported
            ? 'Habla con Dima — busca con la voz'
            : 'Dictado no disponible aquí — usa el micrófono de tu teclado'
      }
      onClick={handleClick}
      className={className}
      style={
        listening
          ? { background: '#DC2626', color: '#fff', borderColor: '#DC2626' }
          : undefined
      }
    >
      {listening ? <MicOff size={16} className="animate-pulse" /> : <Mic size={16} />}
    </button>
  )
}
