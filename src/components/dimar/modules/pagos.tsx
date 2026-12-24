'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Wallet,
  Clock,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Smartphone,
  Landmark,
  Save,
  ImageIcon,
  TrendingUp,
  Link2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { useAppStore } from '@/lib/store'

interface PaymentRow {
  id: string
  orderId: string
  orderNumber?: string
  buyerName?: string
  buyerEmail?: string
  buyerPhone?: string
  method: string
  status: string
  amount: number
  reference?: string
  payerName?: string
  receiptUrl?: string
  reviewNote?: string
  reviewedAt?: string
  gatewayTxId?: string
  orderStatus?: string
  paymentStatus?: string
  createdAt: string
}

function statusBadge(status: string) {
  if (status === 'APPROVED') return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">Aprobado</Badge>
  if (status === 'REJECTED') return <Badge variant="destructive">Rechazado</Badge>
  return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Por validar</Badge>
}

export function PagosModule() {
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [instructions, setInstructions] = useState('')
  const [savingInstructions, setSavingInstructions] = useState(false)
  const [payphoneEnabled, setPayphoneEnabled] = useState<boolean | null>(null)
  const toast = useAppStore((s) => s.toast)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/payments')
      const d = await res.json()
      if (res.ok && d.ok) setPayments(d.payments || [])
      else toast(d?.error || 'Error al cargar los cobros', 'error')
    } catch {
      toast('Error de red al cargar los cobros', 'error')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d) => {
        setPayphoneEnabled(!!d?.payphoneEnabled)
        if (d?.manualInstructions) setInstructions(d.manualInstructions)
      })
      .catch(() => setPayphoneEnabled(false))
  }, [load])

  const act = async (paymentId: string, action: 'approve' | 'reject') => {
    setBusyId(paymentId)
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId, action, note: notes[paymentId] || undefined }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Error')
      toast(action === 'approve' ? 'Pago validado y pedido confirmado' : 'Comprobante rechazado', 'success')
      load()
    } catch (e: any) {
      toast(e?.message || 'Error al procesar', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const saveInstructions = async () => {
    setSavingInstructions(true)
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save-instructions', instructions }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Error')
      toast('Instrucciones guardadas — ya las ve el cliente en el checkout', 'success')
    } catch (e: any) {
      toast(e?.message || 'Error al guardar', 'error')
    } finally {
      setSavingInstructions(false)
    }
  }

  const pending = payments.filter((p) => p.status === 'PENDING')
  const history = payments.filter((p) => p.status !== 'PENDING')
  const approved = payments.filter((p) => p.status === 'APPROVED')
  const totalApproved = approved.reduce((s, p) => s + p.amount, 0)
  const approvedPayPhone = approved.filter((p) => p.method === 'PAYPHONE').reduce((s, p) => s + p.amount, 0)
  const approvedManual = approved.filter((p) => p.method !== 'PAYPHONE').reduce((s, p) => s + p.amount, 0)

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Wallet className="size-6 text-primary" /> Cobros y pagos
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Valida comprobantes de transferencia y sigue tus cobros de la tienda.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />} Actualizar
        </Button>
      </div>

      {/* Resumen de recaudación */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border p-4 bg-card">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <TrendingUp className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Recaudado aprobado
          </div>
          <p className="text-xl font-bold mt-1 tabular-nums">${totalApproved.toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">últimos 100 cobros</p>
        </div>
        <div className="rounded-xl border p-4 bg-card">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Smartphone className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Por PayPhone
          </div>
          <p className="text-xl font-bold mt-1 tabular-nums">${approvedPayPhone.toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">cobro automático</p>
        </div>
        <div className="rounded-xl border p-4 bg-card">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Landmark className="size-3.5 text-primary" /> Por transferencia
          </div>
          <p className="text-xl font-bold mt-1 tabular-nums">${approvedManual.toFixed(2)}</p>
          <p className="text-[10px] text-muted-foreground">validado por ti</p>
        </div>
        <div className="rounded-xl border p-4 bg-card">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="size-3.5 text-amber-500" /> Por validar
          </div>
          <p className="text-xl font-bold mt-1 tabular-nums">{pending.length}</p>
          <p className="text-[10px] text-muted-foreground">comprobantes / cobros pendientes</p>
        </div>
      </div>

      {/* Estado PayPhone */}
      <div className="rounded-xl border p-4 flex items-start gap-3 bg-card">
        <div className="size-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
          <Smartphone className="size-5 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm">PayPhone — cobro automático</p>
          {payphoneEnabled === null ? (
            <p className="text-xs text-muted-foreground mt-1">Verificando configuración…</p>
          ) : payphoneEnabled ? (
            <p className="text-xs text-muted-foreground mt-1">
              Activo: los clientes pueden pagar con tarjeta o app PayPhone y el pedido se confirma solo.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground mt-1">
              No configurado aún. Para activarlo, agrega en Vercel las variables de entorno{' '}
              <code className="text-[11px] bg-muted px-1 rounded">PAYPHONE_TOKEN</code> y{' '}
              <code className="text-[11px] bg-muted px-1 rounded">PAYPHONE_PHONE</code> del panel de negocio de
              PayPhone. Mientras tanto, el cobro por transferencia con comprobante está funcionando.
              Opcional: en el panel PayPhone configura la URL de notificación{' '}
              <code className="text-[11px] bg-muted px-1 rounded inline-flex items-center gap-1">
                <Link2 className="size-3" /> https://dimarclub.com/api/payments/payphone/webhook
              </code>{' '}
              como respaldo automático.
            </p>
          )}
        </div>
      </div>

      {/* Pendientes de validación */}
      <section className="space-y-3">
        <h2 className="font-bold flex items-center gap-2">
          <Clock className="size-4 text-amber-500" /> Por validar
          {pending.length > 0 && (
            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">{pending.length}</Badge>
          )}
        </h2>
        {loading ? (
          <div className="rounded-xl border p-8 text-center text-muted-foreground text-sm">
            <Loader2 className="size-6 animate-spin mx-auto mb-2" /> Cargando cobros…
          </div>
        ) : pending.length === 0 ? (
          <div className="rounded-xl border border-dashed p-8 text-center text-muted-foreground text-sm">
            No hay comprobantes pendientes. Cuando un cliente envie el suyo aparecerá aquí.
          </div>
        ) : (
          <div className="space-y-3">
            {pending.map((p) => (
              <div key={p.id} className="rounded-xl border p-4 bg-card space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="font-bold text-sm">
                      {p.orderNumber || p.orderId} · ${p.amount.toFixed(2)}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {p.payerName || p.buyerName || 'Cliente'} · {p.buyerEmail || 'sin email'}
                      {p.buyerPhone ? ` · ${p.buyerPhone}` : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.reference ? `Ref: ${p.reference} · ` : ''}
                      {new Date(p.createdAt).toLocaleString('es-EC')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="gap-1">
                      {p.method === 'PAYPHONE' ? <Smartphone className="size-3" /> : <Landmark className="size-3" />}
                      {p.method === 'PAYPHONE' ? 'PayPhone' : 'Transferencia'}
                    </Badge>
                    {statusBadge(p.status)}
                  </div>
                </div>

                {p.receiptUrl && (
                  <a
                    href={p.receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-lg border overflow-hidden w-fit"
                    aria-label="Ver comprobante en tamaño completo"
                  >
                    <img
                      src={p.receiptUrl}
                      alt={`Comprobante del pedido ${p.orderNumber || ''}`}
                      className="max-h-56 object-contain"
                    />
                  </a>
                )}

                <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                  <input
                    value={notes[p.id] || ''}
                    onChange={(e) => setNotes((s) => ({ ...s, [p.id]: e.target.value }))}
                    placeholder="Nota (opcional) — ej: banco, validado en app"
                    className="flex-1 h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                    aria-label="Nota de revisión"
                  />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => act(p.id, 'approve')} disabled={busyId === p.id}>
                      {busyId === p.id ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
                      Validar
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => act(p.id, 'reject')}
                      disabled={busyId === p.id}
                    >
                      <XCircle className="size-4" /> Rechazar
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Historial */}
      {history.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-bold">Historial</h2>
          <div className="rounded-xl border divide-y max-h-96 overflow-y-auto scroll-thin">
            {history.map((p) => (
              <div key={p.id} className="p-3 flex items-center gap-3 flex-wrap text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {p.orderNumber || p.orderId} · ${p.amount.toFixed(2)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {p.payerName || p.buyerName || 'Cliente'}
                    {p.reference ? ` · Ref ${p.reference}` : ''}
                    {p.reviewNote ? ` · ${p.reviewNote}` : ''}
                  </p>
                </div>
                {p.receiptUrl && (
                  <a
                    href={p.receiptUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
                  >
                    <ImageIcon className="size-3.5" /> Comprobante
                  </a>
                )}
                {statusBadge(p.status)}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Instrucciones de transferencia */}
      <section className="rounded-xl border p-4 bg-card space-y-3">
        <div>
          <h2 className="font-bold text-sm">Instrucciones de transferencia (lo que ve el cliente)</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Pon aquí tu banco, número de cuenta y titular. Se muestran en el checkout al elegir transferencia.
          </p>
        </div>
        <Textarea
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          rows={6}
          aria-label="Instrucciones de transferencia"
        />
        <Button size="sm" onClick={saveInstructions} disabled={savingInstructions}>
          {savingInstructions ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Guardar instrucciones
        </Button>
      </section>
    </div>
  )
}
