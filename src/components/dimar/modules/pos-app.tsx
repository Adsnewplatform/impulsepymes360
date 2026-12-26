'use client'

/**
 * POS-APP — Punto de Venta tipo app para el Almacén Dimarclub.
 *
 * Se abre directo con dimarclub.com/?module=pos-app (sin pasar por el backoffice).
 * Instalable como app: en modo kiosco se activa el manifest del POS y el botón
 * "Instalar app" deja el ícono en el escritorio del dispositivo, que abre
 * directo a la caja a pantalla completa (PWA standalone).
 * Flujo de caja:
 *  1. Login propio del cajero/despachador (miembro Dimarclub con su código)
 *  2. Catálogo del almacén a un toque
 *  3. El cliente llega con su identificación Dimarclub → se identifica con su
 *     código de afiliado o teléfono (las comisiones van a su red N1/N2/N3)
 *  4. Cobro (efectivo/tarjeta/transferencia/QR/PayPhone link-QR) + recibo con nº de pedido
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession, signOut } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import QRCode from 'react-qr-code'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import {
  ScanLine, ShoppingCart, UserRound, LogOut, Banknote, CreditCard, ArrowLeftRight,
  QrCode, Trash2, Plus, Minus, PackageX, Store, CheckCircle2, Loader2, Receipt,
  Search, X, UserX, Coins, Package, Smartphone, Maximize2, Minimize2,
} from 'lucide-react'

// ---------- Paleta oscura (familia Mi App Delta) ----------
const C = {
  bg: '#0B1120',
  card: '#15203A',
  card2: '#1A2647',
  border: '#243352',
  borderLight: '#2F3F66',
  emerald: '#00D4AA',
  emeraldDark: '#00A886',
  gold: '#F5A623',
  text: '#E8EDF5',
  textDim: '#A0AEC8',
  muted: '#6B7FA0',
  rose: '#F43F5E',
  amber: '#F59E0B',
}

const fmt = (n: number) => `$${(n || 0).toFixed(2)}`

const PAY_METHODS = [
  { id: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
  { id: 'TARJETA', label: 'Tarjeta', icon: CreditCard },
  { id: 'TRANSFERENCIA', label: 'Transferencia', icon: ArrowLeftRight },
  { id: 'QR', label: 'QR', icon: QrCode },
  { id: 'PAYPHONE', label: 'PayPhone', icon: Smartphone },
] as const

type PayMethod = (typeof PAY_METHODS)[number]['id']

const POS_MANIFEST_HREF = '/dima-pos-manifest.json'
const POS_THEME_COLOR = '#0B1120'

// ---------- Instalación como app (PWA) ----------
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface InstallApi {
  canInstall: boolean
  installed: boolean
  promptInstall: () => Promise<boolean>
}

/**
 * Captura el evento beforeinstallprompt para poder mostrar el botón
 * "Instalar app" dentro de la interfaz del POS (Chrome/Edge Android y
 * escritorio). En iOS no existe el evento: ahí se usa el hint de
 * "Agregar a pantalla de inicio".
 */
function usePwaInstall(): InstallApi {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    if (standalone) setInstalled(true)

    const onPrompt = (e: Event) => {
      e.preventDefault()
      setDeferred(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const promptInstall = useCallback(async () => {
    if (!deferred) return false
    try {
      await deferred.prompt()
      const choice = await deferred.userChoice
      setDeferred(null)
      return choice.outcome === 'accepted'
    } catch {
      return false
    }
  }, [deferred])

  return { canInstall: !!deferred && !installed, installed, promptInstall }
}

// ---------- Pantalla completa (modo kiosco físico) ----------
function useFullscreen() {
  const [isFs, setIsFs] = useState(false)

  useEffect(() => {
    const onChange = () => setIsFs(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggle = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      // iOS Safari no soporta requestFullscreen — se ignora silenciosamente
    }
  }, [])

  return { isFs, toggle }
}

// ---------- Tipos ----------
interface BootUser { id: string; name: string; email: string; role: string; affiliateCode?: string | null; phone?: string | null }
interface BootSupplier { id: string; companyName: string; city?: string | null; phone?: string | null; verified: boolean }
interface BootProduct { id: string; name: string; price: number; stock: number; sku?: string | null; imageUrl?: string | null; category?: { name: string } | null }
interface Boot {
  user: BootUser
  supplier?: BootSupplier
  products: BootProduct[]
  salesToday: { count: number; total: number }
  noSupplier?: boolean
  error?: string
}
interface CartLine { id: string; name: string; price: number; qty: number; stock: number; imageUrl?: string | null }
interface MemberClient { id: string; name: string; affiliateCode?: string | null; city?: string | null; phone?: string | null; role?: string }
interface ReceiptOrder {
  orderNumber: string
  total: number
  paymentMethod: string
  items: { name: string; quantity: number; price: number }[]
}

export function PosAppModule() {
  const { status } = useSession()
  const toast = useAppStore((s) => s.toast)
  const install = usePwaInstall()

  const [boot, setBoot] = useState<Boot | null>(null)
  const [denied, setDenied] = useState<'noaccess' | 'nosupplier' | null>(null)
  const [sessionInvalid, setSessionInvalid] = useState(false)
  const [netError, setNetError] = useState(false)
  const [loggingIn, setLoggingIn] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/pos/bootstrap')
      setNetError(false)
      if (res.status === 401) {
        // Sin sesión válida → pantalla de login del POS
        setSessionInvalid(true)
        setBoot(null)
        setDenied(null)
        return
      }
      if (res.status === 403) {
        setDenied('noaccess')
        return
      }
      const d: Boot = await res.json()
      setSessionInvalid(false)
      if (d.noSupplier) {
        setDenied('nosupplier')
        return
      }
      setBoot(d)
      setDenied(null)
    } catch {
      setNetError(true)
    }
  }, [])

  useEffect(() => {
    if (status === 'authenticated') load()
  }, [status, load])

  // Modo kiosco: activar el manifest del POS (para que el dispositivo instale
  // la "app de caja" que abre directo aquí) + service worker + color de tema.
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    const prevHref = link?.getAttribute('href') ?? null
    if (link) link.setAttribute('href', POS_MANIFEST_HREF)
    else {
      const created = document.createElement('link')
      created.setAttribute('rel', 'manifest')
      created.setAttribute('href', POS_MANIFEST_HREF)
      document.head.appendChild(created)
    }

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const prevTheme = meta?.getAttribute('content') ?? null
    if (meta) meta.setAttribute('content', POS_THEME_COLOR)
    else {
      const createdMeta = document.createElement('meta')
      createdMeta.setAttribute('name', 'theme-color')
      createdMeta.setAttribute('content', POS_THEME_COLOR)
      document.head.appendChild(createdMeta)
    }

    // Requisito de instalabilidad en Chrome (SW network-first, no interfiere con la API)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw-dima.js').catch(() => {})
    }

    return () => {
      if (prevHref && link) link.setAttribute('href', prevHref)
      else document.querySelector('link[rel="manifest"]')?.remove()
      if (prevTheme && meta) meta.setAttribute('content', prevTheme)
    }
  }, [])

  const refreshBoot = useCallback(async () => {
    try {
      const res = await fetch('/api/pos/bootstrap')
      if (res.ok) {
        const d: Boot = await res.json()
        if (!d.noSupplier) setBoot(d)
      }
    } catch { /* noop */ }
  }, [])

  // Derivado: ¿mostrar la pantalla de login del POS?
  const showLogin = (status === 'unauthenticated' || sessionInvalid) && !boot

  if (status === 'loading' && !boot) return <Splash />
  if (showLogin) return <LoginGate onLogin={load} onBusyChange={setLoggingIn} busy={loggingIn} install={install} />
  if (netError && !boot) return <BlockedScreen
    icon={<ScanLine className="size-10" style={{ color: C.amber }} />}
    title="No se pudo conectar"
    text="Revisa la conexión del dispositivo y vuelve a intentar abrir la caja."
    retryLabel="Reintentar"
    onRetry={load}
  />
  if (denied === 'noaccess') return <BlockedScreen
    icon={<UserX className="size-10" style={{ color: C.rose }} />}
    title="Sin permiso de caja"
    text="Tu cuenta no está autorizada para operar el Punto de Venta. Pide al admin de Dimarclub que te habilite (rol proveedor/almacén)."
  />
  if (denied === 'nosupplier') return <BlockedScreen
    icon={<Store className="size-10" style={{ color: C.gold }} />}
    title="Cuenta sin Almacén asociado"
    text={boot?.error || 'Tu cuenta no tiene un Almacén/Caja asociado. El admin debe ejecutar el setup del POS.'}
  />

  if (!boot) return <Splash />
  return <PosMain boot={boot} onRefresh={refreshBoot} onToast={toast} install={install} />
}

// ---------- Splash ----------
function Splash() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4" style={{ background: C.bg }}>
      <div className="size-16 rounded-2xl flex items-center justify-center" style={{ background: C.card, border: `1px solid ${C.border}` }}>
        <ShoppingCart className="size-8" style={{ color: C.emerald }} />
      </div>
      <p className="text-sm" style={{ color: C.textDim }}>Abriendo Punto de Venta…</p>
      <Loader2 className="size-5 animate-spin" style={{ color: C.muted }} />
    </div>
  )
}

// ---------- Login propio del POS ----------
function LoginGate({ onLogin, onBusyChange, busy, install }: {
  onLogin: () => Promise<void>
  onBusyChange: (b: boolean) => void
  busy: boolean
  install: InstallApi
}) {
  const toast = useAppStore((s) => s.toast)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!email.trim() || !password) { toast('Ingresa email y contraseña', 'error'); return }
    onBusyChange(true)
    try {
      const { signIn } = await import('next-auth/react')
      const res = await signIn('credentials', { email: email.trim().toLowerCase(), password, redirect: false })
      if (!res || res.error) {
        toast('Credenciales inválidas', 'error')
        return
      }
      toast('Turno abierto. ¡Bienvenido a la caja!', 'success')
      await onLogin()
    } catch {
      toast('No se pudo iniciar sesión', 'error')
    } finally {
      onBusyChange(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4" style={{ background: C.bg }}>
      <div className="w-full max-w-sm rounded-2xl p-6 flex flex-col gap-4" style={{ background: C.card, border: `1px solid ${C.border}` }}>
        <div className="flex flex-col items-center gap-2 pb-2" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="size-14 rounded-xl flex items-center justify-center" style={{ background: C.card2 }}>
            <ShoppingCart className="size-7" style={{ color: C.emerald }} />
          </div>
          <h1 className="text-xl font-bold" style={{ color: C.text }}>Punto de Venta</h1>
          <p className="text-xs" style={{ color: C.textDim }}>Almacén Dimarclub · abre tu turno de caja</p>
        </div>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: C.textDim }}>Email del cajero</label>
            <Input
              type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username"
              placeholder="pos@dimarclub.com" className="h-12 text-base"
              style={{ background: C.card2, borderColor: C.border, color: C.text }}
            />
          </div>
          <div>
            <label className="text-xs font-medium mb-1 block" style={{ color: C.textDim }}>Contraseña</label>
            <Input
              type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
              placeholder="••••••••" className="h-12 text-base"
              style={{ background: C.card2, borderColor: C.border, color: C.text }}
            />
          </div>
          <Button type="submit" disabled={busy} className="h-12 text-base font-bold" style={{ background: C.emerald, color: '#04211B' }}>
            {busy ? <Loader2 className="size-5 animate-spin mr-2" /> : <ScanLine className="size-5 mr-2" />}
            {busy ? 'Abriendo turno…' : 'Abrir caja'}
          </Button>
        </form>
        <p className="text-[11px] text-center" style={{ color: C.muted }}>
          Solo personal autorizado. Cada venta queda registrada en Dimarclub con tu código de cajero.
        </p>

        {/* Instalar la app en este dispositivo */}
        <div className="rounded-xl p-3 flex items-center gap-3" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
          <div className="size-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: C.card }}>
            <Smartphone className="size-4" style={{ color: C.emerald }} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold" style={{ color: C.text }}>Instalar como app</p>
            <p className="text-[11px] leading-snug" style={{ color: C.muted }}>
              {install.canInstall
                ? 'Deja la caja abierta a un toque en este dispositivo.'
                : install.installed
                  ? 'Ya está instalada en este dispositivo.'
                  : 'Menú del navegador → «Agregar a pantalla de inicio».'}
            </p>
          </div>
          {install.canInstall && (
            <Button
              size="sm" className="h-8 font-bold shrink-0"
              style={{ background: C.emerald, color: '#04211B' }}
              onClick={() => install.promptInstall()}
            >
              Instalar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

// ---------- Pantalla de bloqueo (sin permiso / sin almacén / red) ----------
function BlockedScreen({ icon, title, text, retryLabel, onRetry }: {
  icon: React.ReactNode
  title: string
  text: string
  retryLabel?: string
  onRetry?: () => void
}) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: C.bg }}>
      <div className="w-full max-w-sm rounded-2xl p-8 text-center flex flex-col items-center gap-3" style={{ background: C.card, border: `1px solid ${C.border}` }}>
        <div className="size-16 rounded-xl flex items-center justify-center" style={{ background: C.card2 }}>{icon}</div>
        <h1 className="text-lg font-bold" style={{ color: C.text }}>{title}</h1>
        <p className="text-sm" style={{ color: C.textDim }}>{text}</p>
        {onRetry && (
          <Button className="mt-2 font-semibold" style={{ background: C.emerald, color: '#04211B' }} onClick={onRetry}>
            {retryLabel || 'Reintentar'}
          </Button>
        )}
        {!onRetry && (
          <Button
            variant="outline" size="sm" className="mt-2"
            style={{ borderColor: C.borderLight, color: C.textDim }}
            onClick={() => signOut({ callbackUrl: '/?module=pos-app' })}
          >
            Cerrar sesión
          </Button>
        )}
      </div>
    </div>
  )
}

// ---------- POS principal ----------
function PosMain({ boot, onRefresh, onToast, install }: {
  boot: Boot
  onRefresh: () => Promise<void>
  onToast: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void
  install: InstallApi
}) {
  const fs = useFullscreen()
  const [cart, setCart] = useState<CartLine[]>([])
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState<string>('todas')
  const [pay, setPay] = useState<PayMethod>('EFECTIVO')
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<ReceiptOrder | null>(null)

  // Cobro PayPhone (link/QR): configuración pública + estado del cobro en curso
  const [payphoneEnabled, setPayphoneEnabled] = useState<boolean | null>(null)
  const [payLink, setPayLink] = useState<{ payUrl: string; orderId: string; orderNumber: string; total: number } | null>(null)
  const [verifying, setVerifying] = useState(false)

  // Cliente
  const [clientMode, setClientMode] = useState<'none' | 'member' | 'walkin'>('none')
  const [codeInput, setCodeInput] = useState('')
  const [lookingUp, setLookingUp] = useState(false)
  const [member, setMember] = useState<MemberClient | null>(null)
  const [memberError, setMemberError] = useState<string | null>(null)
  const [walkinName, setWalkinName] = useState('')
  const [walkinPhone, setWalkinPhone] = useState('')

  const searchRef = useRef<HTMLInputElement>(null)

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of boot.products) if (p.category?.name) set.add(p.category.name)
    return ['todas', ...Array.from(set).sort()]
  }, [boot.products])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return boot.products.filter((p) => {
      if (cat !== 'todas' && p.category?.name !== cat) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q)
    })
  }, [boot.products, query, cat])

  const addToCart = (p: BootProduct) => {
    if (p.stock <= 0) { onToast('Sin stock disponible', 'warning'); return }
    setCart((prev) => {
      const line = prev.find((l) => l.id === p.id)
      if (line) {
        if (line.qty >= p.stock) { onToast(`Stock máximo: ${p.stock}`, 'warning'); return prev }
        return prev.map((l) => (l.id === p.id ? { ...l, qty: l.qty + 1 } : l))
      }
      return [...prev, { id: p.id, name: p.name, price: p.price, qty: 1, stock: p.stock, imageUrl: p.imageUrl }]
    })
  }

  const changeQty = (id: string, delta: number) => {
    setCart((prev) => prev
      .map((l) => {
        if (l.id !== id) return l
        const next = l.qty + delta
        if (next > l.stock) { onToast(`Stock máximo: ${l.stock}`, 'warning'); return l }
        return { ...l, qty: next }
      })
      .filter((l) => l.qty > 0))
  }

  // Configuración pública de cobros (¿PayPhone activado con credenciales?)
  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d) => {
        const enabled = !!d?.payphoneEnabled
        setPayphoneEnabled(enabled)
        if (!enabled) setPay((p) => (p === 'PAYPHONE' ? 'EFECTIVO' : p))
      })
      .catch(() => setPayphoneEnabled(false))
  }, [])

  const subtotal = useMemo(() => +cart.reduce((s, l) => s + l.price * l.qty, 0).toFixed(2), [cart])
  const itemsCount = useMemo(() => cart.reduce((s, l) => s + l.qty, 0), [cart])

  /** Identificar cliente: acepta código de afiliado (letras) o teléfono (solo dígitos) */
  const lookupClient = async () => {
    const raw = codeInput.trim()
    if (!raw) { onToast('Escribe el código o teléfono del cliente', 'warning'); return }
    setLookingUp(true)
    setMemberError(null)
    try {
      const isPhone = /^[0-9+\s-]{7,}$/.test(raw)
      const url = isPhone
        ? `/api/pos/lookup?phone=${encodeURIComponent(raw)}`
        : `/api/pos/lookup?code=${encodeURIComponent(raw)}`
      const res = await fetch(url)
      const d = await res.json()
      if (!res.ok) { setMemberError(d.error || 'No se pudo buscar'); return }
      if (!d.found) {
        setMemberError('No encontramos ese cliente. Puedes venderle como cliente ocasional.')
        return
      }
      setMember(d)
      setClientMode('member')
      onToast(`Cliente identificado: ${d.name}`, 'success')
    } catch {
      setMemberError('No se pudo buscar el cliente')
    } finally {
      setLookingUp(false)
    }
  }

  const clearClient = () => {
    setClientMode('none'); setMember(null); setMemberError(null)
    setCodeInput(''); setWalkinName(''); setWalkinPhone('')
  }

  const checkout = async () => {
    if (cart.length === 0) return
    if (clientMode === 'walkin' && !walkinName.trim()) {
      onToast('Escribe el nombre del cliente ocasional', 'warning'); return
    }
    // Cobro PayPhone: genera link/QR y espera el pago del cliente
    if (pay === 'PAYPHONE') return startPayPhoneSale()
    setSubmitting(true)
    try {
      const res = await fetch('/api/pos/sell', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.id, quantity: l.qty, price: l.price })),
          paymentMethod: pay,
          affiliateCode: clientMode === 'member' ? member?.affiliateCode || undefined : undefined,
          customerName: clientMode === 'walkin' ? walkinName.trim() : undefined,
          customerPhone: clientMode === 'walkin' ? walkinPhone.trim() || undefined : undefined,
        }),
      })
      const d = await res.json()
      if (!res.ok) { onToast(d.error || 'No se pudo registrar la venta', 'error'); return }
      setReceipt(d.order)
      setCart([])
      clearClient()
      await onRefresh()
      onToast(`Venta ${d.order.orderNumber} registrada`, 'success')
    } catch {
      onToast('No se pudo registrar la venta', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const startPayPhoneSale = async () => {
    if (!payphoneEnabled) {
      onToast('PayPhone aún no está activado. Cobra con efectivo o transferencia.', 'warning')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/pos/payment-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.id, quantity: l.qty, price: l.price })),
          affiliateCode: clientMode === 'member' ? member?.affiliateCode || undefined : undefined,
          customerName: clientMode === 'walkin' ? walkinName.trim() : undefined,
          customerPhone: clientMode === 'walkin' ? walkinPhone.trim() || undefined : undefined,
        }),
      })
      const d = await res.json()
      if (!res.ok) { onToast(d.error || 'No se pudo generar el cobro con PayPhone', 'error'); return }
      setPayLink({ payUrl: d.payUrl, orderId: d.orderId, orderNumber: d.orderNumber, total: d.total })
      onToast(`Cobro ${d.orderNumber} generado — que el cliente escanee el QR`, 'success')
    } catch {
      onToast('No se pudo generar el cobro con PayPhone', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const verifyPayPhone = async () => {
    if (!payLink) return
    setVerifying(true)
    try {
      const res = await fetch('/api/payments/payphone/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: payLink.orderId }),
      })
      const d = await res.json()
      if (res.ok && d.success) {
        const paidReceipt: ReceiptOrder = {
          orderNumber: payLink.orderNumber,
          total: payLink.total,
          paymentMethod: 'PAYPHONE',
          items: cart.map((l) => ({ name: l.name, quantity: l.qty, price: l.price })),
        }
        setReceipt(paidReceipt)
        setPayLink(null)
        setCart([])
        clearClient()
        await onRefresh()
        onToast(`Pago confirmado — venta ${payLink.orderNumber} completada`, 'success')
      } else {
        onToast(d.error || 'El pago aún no aparece aprobado en PayPhone. Espera unos segundos y vuelve a verificar.', 'warning')
      }
    } catch {
      onToast('No se pudo verificar el pago', 'error')
    } finally {
      setVerifying(false)
    }
  }

  const copyPayLink = async () => {
    if (!payLink) return
    try {
      await navigator.clipboard.writeText(payLink.payUrl)
      onToast('Enlace copiado — pégalo en el chat del cliente', 'success')
    } catch {
      onToast('No se pudo copiar el enlace', 'warning')
    }
  }

  const signOutCashier = () => signOut({ callbackUrl: '/?module=pos-app' })

  const cashierInitials = boot.user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

  return (
    <div className="min-h-screen flex flex-col" style={{ background: C.bg, color: C.text }}>
      {/* Header del POS */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-3 px-4 py-3" style={{ background: C.card, borderBottom: `1px solid ${C.border}` }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
            <ShoppingCart className="size-5" style={{ color: C.emerald }} />
          </div>
          <div className="min-w-0">
            <p className="font-bold truncate leading-tight">{boot.supplier?.companyName}</p>
            <p className="text-[11px]" style={{ color: C.textDim }}>Punto de Venta Dimarclub{boot.supplier?.city ? ` · ${boot.supplier.city}` : ''}</p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 ml-auto">
          <div className="rounded-lg px-3 py-1.5 text-xs" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
            <span style={{ color: C.textDim }}>Hoy: </span>
            <span className="font-bold" style={{ color: C.text }}>{boot.salesToday.count} ventas</span>
            <span className="mx-1.5" style={{ color: C.muted }}>·</span>
            <span className="font-bold" style={{ color: C.emerald }}>{fmt(boot.salesToday.total)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 ml-auto sm:ml-0">
          <div className="flex items-center gap-2 rounded-lg px-2.5 py-1.5" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
            <div className="size-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: C.emeraldDark, color: '#04211B' }}>
              {cashierInitials || 'C'}
            </div>
            <div className="leading-tight hidden md:block">
              <p className="text-xs font-semibold truncate max-w-[140px]">{boot.user.name}</p>
              {boot.user.affiliateCode && (
                <p className="text-[10px] font-mono" style={{ color: C.gold }}>Código: {boot.user.affiliateCode}</p>
              )}
            </div>
          </div>
          {install.canInstall && (
            <Button
              size="sm" onClick={() => install.promptInstall()}
              className="h-9 gap-1.5 font-bold"
              style={{ background: C.emerald, color: '#04211B' }}
            >
              <Smartphone className="size-4" /> <span className="hidden sm:inline">Instalar app</span>
            </Button>
          )}
          <Button
            variant="outline" size="sm" onClick={fs.toggle}
            className="h-9 gap-1.5"
            style={{ borderColor: C.border, color: C.textDim, background: 'transparent' }}
            aria-label={fs.isFs ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {fs.isFs ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            <span className="hidden sm:inline">{fs.isFs ? 'Salir' : 'Pantalla completa'}</span>
          </Button>
          <Button
            variant="outline" size="sm" onClick={signOutCashier}
            className="h-9 gap-1.5"
            style={{ borderColor: C.border, color: C.textDim, background: 'transparent' }}
          >
            <LogOut className="size-4" /> <span className="hidden sm:inline">Cerrar turno</span>
          </Button>
        </div>
      </header>

      {/* Cuerpo: catálogo + caja */}
      <main className="flex-1 flex flex-col lg:flex-row gap-4 p-4 max-w-[1600px] w-full mx-auto">
        {/* Catálogo */}
        <section className="flex-1 min-w-0 flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: C.muted }} />
              <Input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto o SKU…"
                className="h-12 pl-9 text-base"
                style={{ background: C.card, borderColor: C.border, color: C.text }}
              />
            </div>
          </div>

          {categories.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto scroll-thin pb-1">
              {categories.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={cn('shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors')}
                  style={{
                    background: cat === c ? C.emerald : C.card,
                    color: cat === c ? '#04211B' : C.textDim,
                    border: `1px solid ${cat === c ? C.emerald : C.border}`,
                  }}
                >
                  {c === 'todas' ? 'Todos' : c}
                </button>
              ))}
            </div>
          )}

          {filtered.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-3 py-16 rounded-2xl" style={{ background: C.card, border: `1px dashed ${C.borderLight}` }}>
              <PackageX className="size-10" style={{ color: C.muted }} />
              <p className="text-sm font-medium" style={{ color: C.textDim }}>
                {boot.products.length === 0 ? 'El almacén no tiene productos todavía' : 'Sin resultados'}
              </p>
              {boot.products.length === 0 && (
                <p className="text-xs text-center max-w-xs" style={{ color: C.muted }}>
                  Agrega productos desde el módulo Proveedor con esta misma cuenta, o pide al admin que los cargue al Almacén.
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 content-start">
              {filtered.map((p) => {
                const inCart = cart.find((l) => l.id === p.id)?.qty || 0
                return (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    disabled={p.stock <= 0}
                    className={cn('group relative rounded-xl p-2.5 text-left flex flex-col gap-2 transition-all active:scale-[0.97]',
                      p.stock > 0 ? 'hover:-translate-y-0.5 cursor-pointer' : 'opacity-50 cursor-not-allowed')}
                    style={{ background: C.card, border: `1px solid ${inCart > 0 ? C.emerald : C.border}` }}
                  >
                    {inCart > 0 && (
                      <span className="absolute -top-1.5 -right-1.5 z-10 size-6 rounded-full flex items-center justify-center text-[11px] font-bold"
                        style={{ background: C.emerald, color: '#04211B' }}>
                        {inCart}
                      </span>
                    )}
                    <div className="aspect-[4/3] rounded-lg overflow-hidden flex items-center justify-center" style={{ background: C.card2 }}>
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.name} className="size-full object-cover" loading="lazy" />
                      ) : (
                        <Package className="size-8" style={{ color: C.muted }} />
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-xs font-semibold leading-snug line-clamp-2 min-h-[2rem]">{p.name}</p>
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-sm font-bold" style={{ color: C.emerald }}>{fmt(p.price)}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded font-medium"
                          style={{ background: p.stock > 0 ? C.card2 : C.rose + '22', color: p.stock > 0 ? C.textDim : C.rose }}>
                          {p.stock > 0 ? `Stock ${p.stock}` : 'Agotado'}
                        </span>
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </section>

        {/* Panel de caja */}
        <aside className="w-full lg:w-[400px] shrink-0 flex flex-col gap-3">
          {/* Cliente */}
          <div className="rounded-2xl p-3.5" style={{ background: C.card, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-bold flex items-center gap-1.5"><UserRound className="size-4" style={{ color: C.emerald }} /> Cliente</p>
              {clientMode !== 'none' && (
                <button onClick={clearClient} className="text-xs flex items-center gap-1" style={{ color: C.textDim }}>
                  <X className="size-3.5" /> Quitar
                </button>
              )}
            </div>

            {clientMode === 'none' && (
              <div className="flex flex-col gap-2">
                <div className="flex gap-2">
                  <Input
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') lookupClient() }}
                    placeholder="Código Dimarclub o teléfono"
                    className="h-11 text-sm"
                    style={{ background: C.card2, borderColor: C.border, color: C.text }}
                  />
                  <Button onClick={lookupClient} disabled={lookingUp} className="h-11 px-3 font-semibold shrink-0" style={{ background: C.emerald, color: '#04211B' }}>
                    {lookingUp ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />}
                    <span className="hidden sm:inline ml-1">Identificar</span>
                  </Button>
                </div>
                {memberError && (
                  <div className="rounded-lg p-2.5 text-xs flex flex-col gap-2" style={{ background: C.amber + '18', border: `1px solid ${C.amber}55` }}>
                    <p style={{ color: C.amber }}>{memberError}</p>
                    <button
                      onClick={() => { setClientMode('walkin'); setMemberError(null) }}
                      className="text-left font-semibold underline"
                      style={{ color: C.text }}
                    >
                      Vender como cliente ocasional →
                    </button>
                  </div>
                )}
                <button
                  onClick={() => { setClientMode('walkin'); setMemberError(null) }}
                  className="text-xs text-left flex items-center gap-1.5"
                  style={{ color: C.muted }}
                >
                  <UserX className="size-3.5" /> Cliente ocasional (sin cuenta Dimarclub)
                </button>
              </div>
            )}

            {clientMode === 'member' && member && (
              <div className="rounded-xl p-3" style={{ background: C.emerald + '12', border: `1px solid ${C.emerald}66` }}>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="size-5 shrink-0" style={{ color: C.emerald }} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm truncate">{member.name}</p>
                    <p className="text-[11px] font-mono" style={{ color: C.emerald }}>
                      {member.affiliateCode || 'sin código'} {member.city ? `· ${member.city}` : ''}
                    </p>
                  </div>
                  <Badge className="text-[10px] shrink-0" style={{ background: C.emeraldDark, color: '#04211B' }}>Afiliado</Badge>
                </div>
                <p className="text-[10px] mt-2" style={{ color: C.textDim }}>
                  Las comisiones de esta venta irán a la red del cliente (N1/N2/N3).
                </p>
              </div>
            )}

            {clientMode === 'walkin' && (
              <div className="rounded-xl p-3 flex flex-col gap-2" style={{ background: C.card2, border: `1px solid ${C.borderLight}` }}>
                <Input
                  value={walkinName}
                  onChange={(e) => setWalkinName(e.target.value)}
                  placeholder="Nombre del cliente *"
                  className="h-10 text-sm"
                  style={{ background: C.card, borderColor: C.border, color: C.text }}
                />
                <Input
                  value={walkinPhone}
                  onChange={(e) => setWalkinPhone(e.target.value)}
                  placeholder="Teléfono (opcional)"
                  className="h-10 text-sm"
                  style={{ background: C.card, borderColor: C.border, color: C.text }}
                />
                <button onClick={clearClient} className="text-xs text-left" style={{ color: C.muted }}>
                  ← Identificar como afiliado Dimarclub
                </button>
              </div>
            )}
          </div>

          {/* Carrito */}
          <div className="rounded-2xl p-3.5 flex-1 flex flex-col min-h-[180px]" style={{ background: C.card, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm font-bold flex items-center gap-1.5">
                <ShoppingCart className="size-4" style={{ color: C.emerald }} /> Carrito
                {itemsCount > 0 && <Badge className="text-[10px]" style={{ background: C.card2, color: C.text }}>{itemsCount}</Badge>}
              </p>
              {cart.length > 0 && (
                <button onClick={() => setCart([])} className="text-xs flex items-center gap-1" style={{ color: C.rose }}>
                  <Trash2 className="size-3.5" /> Vaciar
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 py-6">
                <ShoppingCart className="size-8" style={{ color: C.borderLight }} />
                <p className="text-xs" style={{ color: C.muted }}>Toca un producto del catálogo para agregarlo</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[260px] overflow-y-auto scroll-thin pr-1">
                {cart.map((l) => (
                  <div key={l.id} className="rounded-lg p-2 flex items-center gap-2" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold truncate">{l.name}</p>
                      <p className="text-[11px]" style={{ color: C.textDim }}>{fmt(l.price)} c/u</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => changeQty(l.id, -1)} className="size-7 rounded-md flex items-center justify-center" style={{ background: C.card, border: `1px solid ${C.border}` }}>
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-bold">{l.qty}</span>
                      <button onClick={() => changeQty(l.id, 1)} className="size-7 rounded-md flex items-center justify-center" style={{ background: C.card, border: `1px solid ${C.border}` }}>
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="w-16 text-right text-sm font-bold shrink-0" style={{ color: C.emerald }}>{fmt(l.price * l.qty)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pago */}
          <div className="rounded-2xl p-3.5 flex flex-col gap-3" style={{ background: C.card, border: `1px solid ${C.border}` }}>
            <div className="flex items-center justify-between text-sm">
              <span style={{ color: C.textDim }}>Subtotal ({itemsCount} {itemsCount === 1 ? 'artículo' : 'artículos'})</span>
              <span className="font-semibold">{fmt(subtotal)}</span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {PAY_METHODS.map((m) => {
                const Icon = m.icon
                const active = pay === m.id
                const disabled = m.id === 'PAYPHONE' && payphoneEnabled === false
                return (
                  <button
                    key={m.id}
                    onClick={() => { if (!disabled) setPay(m.id) }}
                    className="rounded-lg py-2 flex flex-col items-center gap-1 transition-colors"
                    style={{
                      background: active ? C.emerald : C.card2,
                      color: active ? '#04211B' : C.textDim,
                      border: `1px solid ${active ? C.emerald : C.border}`,
                      opacity: disabled ? 0.55 : 1,
                    }}
                    aria-label={disabled ? `${m.label} — requiere activar PayPhone` : `Pagar con ${m.label}`}
                  >
                    <Icon className="size-4" />
                    <span className="text-[9px] font-bold leading-none">{m.label}{disabled && ' *'}</span>
                  </button>
                )
              })}
            </div>
            {payphoneEnabled === false && pay === 'PAYPHONE' && (
              <p className="text-[10px] text-center" style={{ color: C.amber }}>
                * PayPhone se activa con las credenciales del panel de negocio (Admin → Cobros).
              </p>
            )}

            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-medium" style={{ color: C.textDim }}>Total a cobrar</span>
              <span className="text-2xl font-extrabold" style={{ color: C.emerald }}>{fmt(subtotal)}</span>
            </div>

            <Button
              onClick={checkout}
              disabled={cart.length === 0 || submitting}
              className="h-14 text-lg font-extrabold tracking-wide w-full"
              style={{ background: C.emerald, color: '#04211B' }}
            >
              {submitting ? <Loader2 className="size-5 animate-spin mr-2" /> : <Coins className="size-5 mr-2" />}
              {submitting ? 'Procesando…' : 'COBRAR'}
            </Button>
          </div>
        </aside>
      </main>

      <footer className="px-4 py-2.5 text-center text-[10px]" style={{ color: C.muted }}>
        POS Dimarclub · cada venta descuenta stock y genera comisiones automáticamente
      </footer>

      {/* Recibo */}
      <Dialog open={!!receipt} onOpenChange={(o) => { if (!o) setReceipt(null) }}>
        <DialogContent className="max-w-sm" style={{ background: C.card, borderColor: C.border, color: C.text }}>
          <DialogHeader>
            <div className="mx-auto size-14 rounded-full flex items-center justify-center mb-1" style={{ background: C.emerald + '22' }}>
              <CheckCircle2 className="size-8" style={{ color: C.emerald }} />
            </div>
            <DialogTitle className="text-center text-lg">Venta registrada</DialogTitle>
            <DialogDescription className="text-center" style={{ color: C.textDim }}>
              {receipt?.orderNumber} · {PAY_METHODS.find((m) => m.id === receipt?.paymentMethod)?.label || receipt?.paymentMethod}
            </DialogDescription>
          </DialogHeader>

          {receipt && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl p-3 text-sm" style={{ background: C.card2, border: `1px solid ${C.border}` }}>
                {receipt.items.map((it, i) => (
                  <div key={i} className="flex justify-between py-0.5">
                    <span style={{ color: C.textDim }}>{it.quantity}× {it.name}</span>
                    <span className="font-medium">{fmt(it.price * it.quantity)}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-2 mt-1.5 font-bold text-base" style={{ borderTop: `1px solid ${C.border}` }}>
                  <span>Total</span>
                  <span style={{ color: C.emerald }}>{fmt(receipt.total)}</span>
                </div>
              </div>
              <p className="text-[11px] text-center" style={{ color: C.muted }}>
                <Receipt className="size-3 inline mr-1" />
                Comisiones generadas automáticamente a la red del cliente.
              </p>
              <Button onClick={() => setReceipt(null)} className="h-12 text-base font-bold" style={{ background: C.emerald, color: '#04211B' }}>
                Nueva venta
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Cobro PayPhone en curso (link/QR) */}
      <Dialog open={!!payLink} onOpenChange={(o) => { if (!o) setPayLink(null) }}>
        <DialogContent className="max-w-sm" style={{ background: C.card, borderColor: C.border, color: C.text }}>
          <DialogHeader>
            <div className="mx-auto size-14 rounded-full flex items-center justify-center mb-1" style={{ background: C.emerald + '22' }}>
              <Smartphone className="size-7" style={{ color: C.emerald }} />
            </div>
            <DialogTitle className="text-center text-lg">Cobra con PayPhone</DialogTitle>
            <DialogDescription className="text-center" style={{ color: C.textDim }}>
              {payLink?.orderNumber} · {fmt(payLink?.total)} — el cliente escanea el QR
            </DialogDescription>
          </DialogHeader>

          {payLink && (
            <div className="flex flex-col gap-3 items-center">
              <div className="rounded-xl bg-white p-3">
                <QRCode value={payLink.payUrl} size={150} />
              </div>
              <p className="text-[10px] text-center break-all" style={{ color: C.muted }}>
                {payLink.payUrl}
              </p>
              <div className="grid grid-cols-2 gap-2 w-full">
                <Button variant="outline" className="h-11" style={{ borderColor: C.borderLight, color: C.text }} onClick={copyPayLink}>
                  Copiar enlace
                </Button>
                <Button
                  variant="outline"
                  className="h-11"
                  style={{ borderColor: C.borderLight, color: C.text }}
                  onClick={() => window.open(payLink.payUrl, '_blank', 'noopener,noreferrer')}
                >
                  Abrir página
                </Button>
              </div>
              <Button
                onClick={verifyPayPhone}
                disabled={verifying}
                className="h-12 w-full text-base font-bold"
                style={{ background: C.emerald, color: '#04211B' }}
              >
                {verifying ? <Loader2 className="size-5 animate-spin mr-2" /> : <CheckCircle2 className="size-5 mr-2" />}
                {verifying ? 'Verificando…' : '¿Ya pagó? Verificar'}
              </Button>
              <p className="text-[10px] text-center leading-snug" style={{ color: C.muted }}>
                Al confirmarse el pago, el stock se descuenta y las comisiones se generan automáticamente.
                Si el cliente cancela, la venta queda cancelada sin afectar stock.
              </p>
              <Button variant="ghost" size="sm" onClick={() => setPayLink(null)} style={{ color: C.textDim }}>
                Cerrar (la venta queda pendiente)
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
