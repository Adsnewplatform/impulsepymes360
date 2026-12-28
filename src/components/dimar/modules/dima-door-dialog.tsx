'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Sparkles, Store, ShoppingBag, ChevronRight, Search } from 'lucide-react'
import { MicButton } from '@/components/dimar/voice-search'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { LoginDialog } from '@/components/dimar/auth/login-dialog'
import { useAppStore } from '@/lib/store'

/**
 * Aterrizaje de la red de tarjetas Dima.
 *
 * Cuando alguien escanea una tarjeta llega con ?ref=CODIGO:
 *  1. Registra el escaneo (POST /api/ref/hit) — 1 vez por sesión y código.
 *  2. Dima lo recibe y le pregunta cómo quiere entrar (3 puertas):
 *     a) Ganar con Dima (afiliado) — también cubre sopers bajo un proyecto
 *        (ej. Fuerza Delta: si llega con el link de su admin queda en su red).
 *     b) Ser proveedor o tienda.
 *     c) Comprar.
 *  3. Regla de oro: cualquier puerta puede armar su red comprando tarjetas
 *     (el affiliateCode se genera para todos los roles en el registro).
 *
 * Se muestra 1 vez por navegador y código (localStorage), para no molestar.
 */
export function DimaDoorDialog() {
  const currentUser = useAppStore((s) => s.currentUser)
  const setModule = useAppStore((s) => s.setModule)
  const toast = useAppStore((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [login, setLogin] = useState<{ tab: 'register'; role: 'AFFILIATE' | 'SUPPLIER' } | null>(null)
  const [q, setQ] = useState('')

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref')
    if (!ref) return
    try {
      // 1. Registrar escaneo (1 vez por sesión y código)
      const hitKey = `refhit_${ref}`
      if (!sessionStorage.getItem(hitKey)) {
        sessionStorage.setItem(hitKey, '1')
        fetch('/api/ref/hit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: ref }),
        }).catch(() => {})
      }
      // 2. Mostrar las puertas de Dima (1 vez por navegador y código)
      const shownKey = `dimadoor_${ref}`
      if (!localStorage.getItem(shownKey)) {
        localStorage.setItem(shownKey, '1')
        // Pequeña pausa para que la página asiente primero
        const t = setTimeout(() => setOpen(true), 900)
        return () => clearTimeout(t)
      }
    } catch {
      /* almacenamiento no disponible: no molestar */
    }
  }, [])

  // Si ya está autenticado no tiene sentido pedirle que elija puerta
  useEffect(() => {
    if (currentUser) setOpen(false)
  }, [currentUser])

  const pick = (role: 'AFFILIATE' | 'SUPPLIER') => {
    setOpen(false)
    setTimeout(() => setLogin({ tab: 'register', role }), 250)
  }

  const goShopping = () => {
    setOpen(false)
    setModule('marketplace')
  }

  // Buscar desde el popup: guarda el término y lleva al marketplace con la
  // búsqueda ya aplicada (el marketplace la lee de sessionStorage al montar).
  const doSearch = (termArg?: string) => {
    const term = (termArg ?? q).trim()
    if (!term) return
    try {
      sessionStorage.setItem('dimadoor_search', term)
    } catch {
      /* sin almacenamiento: igual llevar al marketplace */
    }
    setOpen(false)
    setModule('marketplace')
  }

  return (
    <>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg overflow-hidden">
          <div
            className="rounded-2xl p-5"
            style={{ background: 'linear-gradient(135deg, #0B1120 0%, #10233A 100%)', border: '1px solid rgba(20,184,166,.35)' }}
          >
            <div className="flex items-center gap-3">
              <div className="relative size-14 rounded-full overflow-hidden shrink-0" style={{ border: '2px solid #14B8A6' }}>
                <Image src="/images/dima-robot.png" alt="Robot Dima" width={112} height={112} className="size-full object-cover" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: '#14B8A6' }}>Dima te dio la bienvenida</p>
                <p className="font-bold text-white leading-tight" style={{ fontFamily: "'Outfit', sans-serif" }}>
                  “¿Qué buscas? Te ayudo a encontrarlo.”
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-300 mt-4 mb-3">
              Alguien te regaló una tarjeta Dima. ¿Cómo quieres entrar al ecosistema?
            </p>

            {/* Buscador directo — el eslogan de la tarjeta, en acción */}
            <form
              className="mt-3 mb-4"
              onSubmit={(e) => {
                e.preventDefault()
                doSearch()
              }}
            >
              <p className="text-[10px] font-bold uppercase tracking-widest mb-1.5" style={{ color: '#FBBF24' }}>
                Busca y encontrarás
              </p>
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="¿Qué buscas? Escribe o háblale a Dima…"
                    className="w-full rounded-xl py-2.5 pl-9 pr-9 text-sm bg-slate-900/70 border border-slate-700 text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
                  />
                  <MicButton
                    onText={(t) => setQ(t)}
                    onFinal={(t) => doSearch(t)}
                    onUnsupported={() => toast('Tu navegador no permite dictar aquí. Escríbele a Dima o usa el micrófono de tu teclado.', 'info')}
                    onError={(r) => {
                      if (r === 'not-allowed' || r === 'service-not-allowed') toast('Activa el permiso del micrófono para hablarle a Dima.', 'warning')
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400 hover:text-teal-300 hover:bg-teal-500/10 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!q.trim()}
                  className="shrink-0 rounded-xl px-4 text-sm font-bold text-white transition-colors disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg, #0D9488, #14B8A6)' }}
                >
                  Buscar
                </button>
              </div>
            </form>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => pick('AFFILIATE')}
                className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors hover:brightness-125"
                style={{ background: 'rgba(20,184,166,.12)', border: '1px solid rgba(20,184,166,.4)' }}
              >
                <Sparkles className="size-5 shrink-0" style={{ color: '#14B8A6' }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white">Ganar con Dima</span>
                  <span className="block text-xs text-slate-400">
                    Arma tu red de 3 niveles y gana 3% por cada compra — independiente o con tu proyecto (ej. Fuerza Delta).
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => pick('SUPPLIER')}
                className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors hover:brightness-125"
                style={{ background: 'rgba(251,191,36,.10)', border: '1px solid rgba(251,191,36,.35)' }}
              >
                <Store className="size-5 shrink-0" style={{ color: '#FBBF24' }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white">Ser proveedor o tienda</span>
                  <span className="block text-xs text-slate-400">Vende tus productos en el marketplace y también puede armar su red.</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={goShopping}
                className="w-full flex items-center gap-3 rounded-xl p-3 text-left transition-colors hover:brightness-125"
                style={{ background: 'rgba(236,72,153,.10)', border: '1px solid rgba(236,72,153,.35)' }}
              >
                <ShoppingBag className="size-5 shrink-0" style={{ color: '#EC4899' }} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-white">Comprar</span>
                  <span className="block text-xs text-slate-400">Explora ofertas y productos — y si quieres, activa tu red cuando quieras.</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-500" />
              </button>
            </div>

            <p className="text-[11px] text-slate-500 mt-3 leading-relaxed">
              Regla de oro: cualquier opción puede armar su red comprando tarjetas Dima desde $5 — perfecto si buscas un ingreso extra (secretarias, empleados, emprendedores).
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {login && (
        <LoginDialog
          open={!!login}
          onOpenChange={(o) => { if (!o) setLogin(null) }}
          defaultTab={login.tab}
          defaultRole={login.role}
        />
      )}
    </>
  )
}
