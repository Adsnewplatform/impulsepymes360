'use client'

import { useEffect, useState, useCallback } from 'react'
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Wallet, TrendingUp, ArrowDownCircle, ArrowUpCircle, Recycle, Printer,
  Loader2, PiggyBank, Minus, Percent, Download, Save, Store,
} from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'

const fmtUsd = (n: number) => `$${(n || 0).toFixed(2)}`
const fmtDate = (iso?: string | null) => {
  if (!iso) return '—'
  try { return new Date(iso).toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' }) }
  catch { return iso }
}

const MATERIAL_LABELS: Record<string, string> = {
  ALUMINUM: 'Aluminio', COPPER: 'Cobre', BOTTLE_SMALL: 'Botella pequeña', BOTTLE_LARGE: 'Botella 1L',
}

const TX_LABELS: Record<string, string> = {
  DEPOSIT: 'Aporte efectivo (deshabilitado)', INTEREST: 'Rendimiento mensual', COMMISSION_MARKETPLACE: 'Comisión marketplace',
  COMMISSION_GRID: 'Comisión grid', WITHDRAWAL: 'Retiro', MATERIAL: 'Material reciclado',
}
const TX_COLORS: Record<string, string> = {
  DEPOSIT: 'text-muted-foreground', INTEREST: 'text-amber-600', COMMISSION_MARKETPLACE: 'text-sky-600',
  COMMISSION_GRID: 'text-purple-600', WITHDRAWAL: 'text-red-600', MATERIAL: 'text-emerald-600',
}

const folioOf = (txId: string) => `MAT-${String(txId).slice(-6).toUpperCase()}`

/** Abre el ticket de ingreso de materiales en una ventana imprimible (comprobante firmado en bodega). */
function printMaterialTicket(t: { id: string; createdAt: string; amount: number; materialType?: string | null; materialQuantity?: number | null; materialUnitPrice?: number | null }, socioName: string) {
  const folio = folioOf(t.id)
  const material = MATERIAL_LABELS[t.materialType || ''] || t.materialType || '—'
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Ticket ${folio}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;padding:24px;max-width:520px;margin:auto;color:#111}
h1{font-size:18px;margin:0}.sub{color:#555;font-size:12px;margin-top:2px}
.box{border:1.5px solid #222;border-radius:8px;padding:16px;margin-top:14px}
.row{display:flex;justify-content:space-between;padding:4px 0;font-size:13px}
.row b{font-size:14px}.total{border-top:1px dashed #999;margin-top:8px;padding-top:8px;font-size:16px}
.folio{font-size:20px;font-weight:bold;letter-spacing:1px}
.sig{display:flex;gap:24px;margin-top:56px}.sig div{flex:1;border-top:1px solid #222;padding-top:6px;font-size:12px;text-align:center}
.note{font-size:10px;color:#666;margin-top:16px;line-height:1.5}
</style></head><body>
<h1>Cooperativa Dima · Reciclarte</h1>
<p class="sub">Ticket de ingreso de materiales — aporte en especie (conforme LOEPS)</p>
<div class="box">
<div class="row"><span>Folio</span><span class="folio">${folio}</span></div>
<div class="row"><span>Fecha</span><span>${new Date(t.createdAt).toLocaleString('es-EC')}</span></div>
<div class="row"><span>Socio</span><span>${socioName}</span></div>
<div class="row"><span>Material</span><span>${material}</span></div>
<div class="row"><span>Cantidad</span><span>${t.materialQuantity ?? '—'}</span></div>
<div class="row"><span>Precio unitario</span><span>${fmtUsd(t.materialUnitPrice || 0)}</span></div>
<div class="row total"><span><b>Capital valorizado</b></span><span><b>${fmtUsd(t.amount)}</b></span></div>
</div>
<div class="sig"><div>Entregado por (socio)</div><div>Recibido por (cooperativa)</div></div>
<p class="note">El capital valorizado genera el rendimiento mensual compuesto prometido por la cooperativa. La cooperativa no recibe aportes en dinero: únicamente materiales reciclados (aporte en especie). Conserve este ticket como respaldo de su aporte.</p>
<script>window.onload=function(){window.print()}</script>
</body></html>`
  const w = window.open('', '_blank', 'width=560,height=680')
  if (!w) return
  w.document.open()
  w.document.write(html)
  w.document.close()
}

export function CooperativaModule() {
  const toast = useAppStore((s) => s.toast)
  const currentUser = useAppStore((s) => s.currentUser)
  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'SADMIN'
  const [tab, setTab] = useState('account')

  return (
    <div className="space-y-6 p-4 md:p-6 lg:p-8 max-w-[1320px] mx-auto">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Cooperativa de Ahorro</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Aportes en materiales reciclados (botellas, aluminio, cobre) · rendimiento 5% mensual compuesto · nunca recibimos dinero
        </p>
      </div>

      <div className="flex gap-2">
        <Button variant={tab === 'account' ? 'default' : 'outline'} size="sm" onClick={() => setTab('account')}>
          <Wallet className="size-4 mr-1" /> Mi Cuenta
        </Button>
        <Button variant={tab === 'materials' ? 'default' : 'outline'} size="sm" onClick={() => setTab('materials')}>
          <Recycle className="size-4 mr-1" /> Materiales
        </Button>
        {isAdmin && (
          <Button variant={tab === 'admin' ? 'default' : 'outline'} size="sm" onClick={() => setTab('admin')}>
            <PiggyBank className="size-4 mr-1" /> Admin
          </Button>
        )}
      </div>

      {tab === 'account' && <AccountTab toast={toast} socioName={currentUser?.name || 'Socio'} onGoMaterials={() => setTab('materials')} />}
      {tab === 'materials' && <MaterialsTab toast={toast} isAdmin={!!isAdmin} socioName={currentUser?.name || 'Socio'} />}
      {tab === 'admin' && isAdmin && <AdminTab toast={toast} />}
    </div>
  )
}

function AccountTab({ toast, socioName, onGoMaterials }: {
  toast: (m: string, t?: 'success' | 'error' | 'info' | 'warning') => void
  socioName: string
  onGoMaterials: () => void
}) {
  const [account, setAccount] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [processing, setProcessing] = useState(false)

  const fetchAccount = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/cooperative')
      if (!res.ok) { setAccount(null); return }
      setAccount(await res.json())
    } catch { setAccount(null) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchAccount() }, [fetchAccount])

  const withdraw = async () => {
    const amount = parseFloat(withdrawAmount)
    if (!amount || amount <= 0) { toast('Monto inválido', 'error'); return }
    setProcessing(true)
    try {
      const res = await fetch('/api/cooperative/withdraw', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Error', 'error'); return }
      toast(`Retiro de ${fmtUsd(amount)} procesado`, 'success')
      setWithdrawOpen(false); setWithdrawAmount(''); fetchAccount()
    } catch { toast('Error', 'error') }
    finally { setProcessing(false) }
  }

  if (loading || !account) return <Skeleton className="h-64" />


  return (
    <div className="space-y-4">
      {/* Balance card */}
      <Card className="overflow-hidden">
        <div className="bg-gradient-to-r from-primary to-accent p-6 text-primary-foreground">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm opacity-90">Balance actual (capital valorizado + rendimiento)</p>
              <p className="text-4xl font-bold mt-1">{fmtUsd(account.balance)}</p>
              <p className="text-xs opacity-75 mt-2">Rendimiento: 5% mensual compuesto sobre tu capital en materiales</p>
            </div>
            <PiggyBank className="size-16 opacity-30" />
          </div>
        </div>
        <CardContent className="p-4">
          <div className="grid grid-cols-3 gap-3 text-center text-sm">
            <div><p className="text-xs text-muted-foreground">Total aportado (materiales)</p><p className="font-bold text-emerald-600">{fmtUsd(account.totalContributed)}</p></div>
            <div><p className="text-xs text-muted-foreground">Total ganado</p><p className="font-bold text-amber-600">{fmtUsd(account.totalEarned)}</p></div>
            <div><p className="text-xs text-muted-foreground">Total retirado</p><p className="font-bold text-red-600">{fmtUsd(account.totalWithdrawn)}</p></div>
          </div>
        </CardContent>
      </Card>

      {/* Actions: solo materiales + retiro. NO se recibe dinero como aporte. */}
      <div className="flex gap-3">
        <Button className="flex-1" onClick={onGoMaterials}>
          <Recycle className="size-4 mr-1" /> Aportar materiales
        </Button>
        <Button variant="outline" className="flex-1" onClick={() => setWithdrawOpen(true)}>
          <Minus className="size-4 mr-1" /> Retirar
        </Button>
      </div>

      {/* Transactions */}
      <Card>
        <CardHeader><CardTitle className="text-base">Historial de transacciones</CardTitle></CardHeader>
        <CardContent>
          {account.transactions?.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">No hay transacciones aún.</p>
          ) : (
            <div className="space-y-2 max-h-[400px] overflow-y-auto scroll-thin">
              {account.transactions?.map((t: any) => (
                <div key={t.id} className="flex items-center gap-3 rounded-lg border p-3">
                  <div className={cn('size-8 rounded-full flex items-center justify-center shrink-0',
                    t.amount >= 0 ? 'bg-emerald-100' : 'bg-red-100')}>
                    {t.amount >= 0 ? <ArrowDownCircle className="size-4 text-emerald-600" /> : <ArrowUpCircle className="size-4 text-red-600" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{TX_LABELS[t.type] || t.type}</p>
                    <p className="text-xs text-muted-foreground">
                      {t.type === 'MATERIAL' ? `${folioOf(t.id)} · ` : ''}{t.description || '—'} · {fmtDate(t.createdAt)}
                    </p>
                  </div>
                  {t.type === 'MATERIAL' && (
                    <Button variant="ghost" size="sm" title="Imprimir ticket de ingreso" onClick={() => printMaterialTicket(t, socioName)}>
                      <Printer className="size-4" />
                    </Button>
                  )}
                  <span className={cn('font-bold text-sm', TX_COLORS[t.type] || 'text-foreground')}>
                    {t.amount >= 0 ? '+' : ''}{fmtUsd(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Withdraw dialog */}
      <Dialog open={withdrawOpen} onOpenChange={setWithdrawOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Retirar capital</DialogTitle><DialogDescription>Saldo disponible: {fmtUsd(account.balance)}</DialogDescription></DialogHeader>
          <div><Label>Monto a retirar (USD)</Label><Input type="number" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="10.00" /></div>
          <DialogFooter><Button variant="outline" onClick={() => setWithdrawOpen(false)}>Cancelar</Button><Button onClick={withdraw} disabled={processing}>{processing ? <Loader2 className="size-4 mr-1 animate-spin" /> : null}Retirar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function MaterialsTab({ toast, isAdmin, socioName }: {
  toast: (m: string, t?: 'success' | 'error' | 'info' | 'warning') => void
  isAdmin: boolean
  socioName: string
}) {
  const [prices, setPrices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [materialType, setMaterialType] = useState('COPPER')
  const [quantity, setQuantity] = useState('')
  const [socioEmail, setSocioEmail] = useState('')
  const [processing, setProcessing] = useState(false)
  const [lastTicket, setLastTicket] = useState<any>(null)
  const [ticketSocioName, setTicketSocioName] = useState('')

  useEffect(() => {
    fetch('/api/cooperative/material').then((r) => r.json()).then(setPrices).catch(() => setPrices([])).finally(() => setLoading(false))
  }, [])

  const submit = async () => {
    const qty = parseFloat(quantity)
    if (!qty || qty <= 0) { toast('Cantidad inválida', 'error'); return }
    setProcessing(true)
    try {
      const res = await fetch('/api/cooperative/material', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          materialType,
          quantity: qty,
          ...(isAdmin && socioEmail.trim() ? { socioEmail: socioEmail.trim() } : {}),
        }),
      })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Error', 'error'); return }
      toast(`Aporte registrado: ${fmtUsd(d.materialValue)} · Ticket ${d.folio}`, 'success')
      setLastTicket(d.transaction)
      setTicketSocioName(isAdmin && socioEmail.trim() ? socioEmail.trim() : socioName)
      setQuantity('')
    } catch { toast('Error', 'error') }
    finally { setProcessing(false) }
  }

  if (loading) return <Skeleton className="h-64" />

  const selected = prices.find((p) => p.materialType === materialType)
  const total = selected ? selected.unitPrice * (parseFloat(quantity) || 0) : 0

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Recycle className="size-5 text-primary" /> Aportar materiales reciclados</CardTitle>
          <CardDescription>
            Tus materiales se valorizan al precio del día y se convierten en capital con 5% mensual compuesto.
            La cooperativa <b>no recibe aportes en dinero</b>: únicamente botellas, aluminio y cobre (aporte en especie, LOEPS).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Precios */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {prices.map((p) => (
              <div key={p.id} className="rounded-lg border p-3 text-center">
                <p className="text-xs text-muted-foreground">{p.name}</p>
                <p className="text-lg font-bold text-primary">{fmtUsd(p.unitPrice)}</p>
                <p className="text-[10px] text-muted-foreground">por {p.unit}</p>
              </div>
            ))}
          </div>

          {/* Form */}
          <div className="grid md:grid-cols-3 gap-3 items-end">
            <div>
              <Label>Material</Label>
              <select value={materialType} onChange={(e) => setMaterialType(e.target.value)} className="w-full h-10 rounded-md border bg-background px-3 text-sm">
                {prices.map((p) => <option key={p.id} value={p.materialType}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <Label>Cantidad ({selected?.unit || 'unidad'})</Label>
              <Input type="number" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="10" />
            </div>
            <div>
              <Label>Valor total (capital)</Label>
              <p className="text-2xl font-bold text-primary">{fmtUsd(total)}</p>
            </div>
          </div>

          {isAdmin && (
            <div>
              <Label>Email del socio (opcional — recepción en bodega a nombre del socio)</Label>
              <Input type="email" value={socioEmail} onChange={(e) => setSocioEmail(e.target.value)} placeholder="socio@correo.com" />
            </div>
          )}

          <Button className="w-full" onClick={submit} disabled={processing}>
            {processing ? <Loader2 className="size-4 mr-1 animate-spin" /> : <Recycle className="size-4 mr-1" />}
            {isAdmin && socioEmail.trim() ? 'Registrar ingreso del socio (bodega)' : 'Aportar material'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0"><TrendingUp className="size-5 text-primary" /></div>
            <div className="text-sm">
              <p className="font-medium">¿Cómo funciona?</p>
              <p className="text-muted-foreground text-xs mt-1">
                Cada ingreso se pesa y se valoriza al precio del día (referencia: precios oficiales de chatarra del Ministerio de Producción).
                Tu material se convierte en capital y la cooperativa paga un rendimiento del <b>5% mensual compuesto</b>: el interés se suma a tu capital cada mes.
                Recibirás un <b>ticket foliado</b> por cada ingreso; se firma en bodega y es el respaldo de tu aporte.
                La cooperativa no recibe aportes en dinero — solo materiales.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Ticket del último ingreso */}
      <Dialog open={!!lastTicket} onOpenChange={(open) => { if (!open) setLastTicket(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Store className="size-5 text-primary" /> Ingreso registrado</DialogTitle>
            <DialogDescription>Folio {lastTicket ? folioOf(lastTicket.id) : '—'} · firma el ticket en bodega</DialogDescription>
          </DialogHeader>
          {lastTicket && (
            <div className="rounded-lg border p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-muted-foreground">Material</span><span className="font-medium">{MATERIAL_LABELS[lastTicket.materialType] || lastTicket.materialType}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Cantidad</span><span>{lastTicket.materialQuantity}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Precio unitario</span><span>{fmtUsd(lastTicket.materialUnitPrice || 0)}</span></div>
              <div className="flex justify-between border-t pt-2"><span className="font-bold">Capital valorizado</span><span className="font-bold text-primary">{fmtUsd(lastTicket.amount)}</span></div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLastTicket(null)}>Cerrar</Button>
            <Button onClick={() => lastTicket && printMaterialTicket(lastTicket, ticketSocioName)}>
              <Printer className="size-4 mr-1" /> Imprimir ticket
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AdminTab({ toast }: { toast: (m: string, t?: 'success' | 'error' | 'info' | 'warning') => void }) {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [applying, setApplying] = useState(false)
  const [priceEdits, setPriceEdits] = useState<Record<string, string>>({})
  const [savingPrice, setSavingPrice] = useState<string | null>(null)

  const fetchReport = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/cooperative/admin/report')
      if (!res.ok) { setData(null); return }
      setData(await res.json())
    } catch { setData(null) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchReport() }, [fetchReport])

  const applyInterest = async () => {
    if (!window.confirm('¿Aplicar el rendimiento mensual del 5% (compuesto) a todos los socios activos? Solo se aplica una vez por periodo.')) return
    setApplying(true)
    try {
      const res = await fetch('/api/cooperative/admin/calculate-interest', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Error', 'error'); return }
      toast(d.message || 'Rendimiento aplicado', 'success')
      fetchReport()
    } catch { toast('Error', 'error') }
    finally { setApplying(false) }
  }

  const savePrice = async (id: string) => {
    const val = parseFloat(priceEdits[id])
    if (!Number.isFinite(val) || val < 0) { toast('Precio inválido', 'error'); return }
    setSavingPrice(id)
    try {
      const res = await fetch(`/api/cooperative/admin/material-prices/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unitPrice: val }),
      })
      if (!res.ok) { const d = await res.json(); toast(d.error || 'Error', 'error'); return }
      toast('Precio actualizado', 'success')
      setPriceEdits((p) => { const n = { ...p }; delete n[id]; return n })
      fetchReport()
    } catch { toast('Error', 'error') }
    finally { setSavingPrice(null) }
  }

  const downloadCsv = () => {
    if (!data) return
    const s = data.stats
    const rows: (string | number)[][] = [
      ['Reporte Cooperativa Dima', new Date().toLocaleDateString('es-EC')],
      [],
      ['Socio', 'Email', 'Saldo', 'Aportado', 'Ganado', 'Retirado', 'Estado'],
    ]
    for (const a of data.accounts || []) {
      rows.push([a.user?.name || '', a.user?.email || '', a.balance?.toFixed?.(2) ?? a.balance, a.totalContributed?.toFixed?.(2) ?? a.totalContributed, a.totalEarned?.toFixed?.(2) ?? a.totalEarned, a.totalWithdrawn?.toFixed?.(2) ?? a.totalWithdrawn, a.status])
    }
    rows.push([])
    rows.push(['Capital total', s.totalCapital?.toFixed?.(2) ?? s.totalCapital])
    rows.push(['Total aportado', s.totalContributed?.toFixed?.(2) ?? s.totalContributed])
    rows.push(['Aportes en materiales', s.materials?.toFixed?.(2) ?? s.materials])
    rows.push(['Rendimientos pagados', s.interest?.toFixed?.(2) ?? s.interest])
    rows.push(['Total retirado', s.withdrawals?.toFixed?.(2) ?? s.withdrawals])
    rows.push(['Socios', s.totalSocios])
    const csv = rows.map((r) => r.join(';')).join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `reporte-cooperativa-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  if (loading || !data) return <Skeleton className="h-96" />
  const s = data.stats

  return (
    <div className="space-y-4">
      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold text-primary">{fmtUsd(s.totalCapital)}</p><p className="text-xs text-muted-foreground">Capital total</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold text-emerald-600">{fmtUsd(s.totalContributed)}</p><p className="text-xs text-muted-foreground">Aportado (materiales)</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold text-amber-600">{fmtUsd(s.interest)}</p><p className="text-xs text-muted-foreground">Rendimientos pagados</p></CardContent></Card>
        <Card><CardContent className="p-4 text-center"><p className="text-2xl font-bold">{s.totalSocios}</p><p className="text-xs text-muted-foreground">Socios</p></CardContent></Card>
      </div>

      {/* Acciones admin */}
      <div className="flex flex-wrap gap-3">
        <Button onClick={applyInterest} disabled={applying}>
          {applying ? <Loader2 className="size-4 mr-1 animate-spin" /> : <Percent className="size-4 mr-1" />}
          Aplicar rendimiento mensual (5% compuesto)
        </Button>
        <Button variant="outline" onClick={downloadCsv}>
          <Download className="size-4 mr-1" /> Reporte para asamblea (CSV)
        </Button>
      </div>

      {/* Ingresos vs egresos */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-base text-emerald-600">Ingresos</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Marketplace</span><span className="font-bold">{fmtUsd(s.marketplaceRevenue)}</span></div>
            <div className="flex justify-between"><span>Comisión marketplace</span><span className="font-bold">{fmtUsd(s.marketplaceCommission)}</span></div>
            <div className="flex justify-between"><span>Comisión grid</span><span className="font-bold">{fmtUsd(s.gridCommissionTotal)}</span></div>
            <div className="flex justify-between border-t pt-2"><span className="font-medium">Aportes en materiales</span><span className="font-bold text-emerald-600">{fmtUsd(s.materials)}</span></div>
            <p className="text-[11px] text-muted-foreground">La cooperativa no recibe aportes en dinero (solo materiales).</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base text-red-600">Egresos</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span>Retiros socios</span><span className="font-bold">{fmtUsd(s.withdrawals)}</span></div>
            <div className="flex justify-between"><span>Rendimientos pagados</span><span className="font-bold">{fmtUsd(s.interest)}</span></div>
            <div className="flex justify-between"><span>Comisiones grid pagadas</span><span className="font-bold">{fmtUsd(s.gridCommissionTotal)}</span></div>
            <div className="flex justify-between border-t pt-2"><span className="font-bold">Utilidad</span><span className="font-bold text-emerald-600">{fmtUsd(s.marketplaceCommission + s.gridCommissionTotal - s.interest - s.withdrawals)}</span></div>
          </CardContent>
        </Card>
      </div>

      {/* Precios de valorización */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Precios de valorización de materiales</CardTitle>
          <CardDescription>Actualiza el precio del día (referencia: chatarra del Ministerio de Producción)</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Material</TableHead><TableHead>Unidad</TableHead><TableHead className="text-right">Precio actual</TableHead><TableHead className="text-right">Nuevo precio</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {(data.materialPrices || []).map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{MATERIAL_LABELS[p.materialType] || p.name}</TableCell>
                  <TableCell>{p.unit}</TableCell>
                  <TableCell className="text-right">{fmtUsd(p.unitPrice)}</TableCell>
                  <TableCell className="text-right">
                    <Input type="number" step="0.01" className="h-8 w-24 ml-auto" value={priceEdits[p.id] ?? ''} onChange={(e) => setPriceEdits((m) => ({ ...m, [p.id]: e.target.value }))} placeholder={String(p.unitPrice)} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="outline" disabled={savingPrice === p.id || priceEdits[p.id] == null || priceEdits[p.id] === ''} onClick={() => savePrice(p.id)}>
                      {savingPrice === p.id ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Inventario */}
      <Card>
        <CardHeader><CardTitle className="text-base">Inventario de bodega</CardTitle></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Material</TableHead><TableHead className="text-right">Cantidad</TableHead><TableHead className="text-right">Precio unit.</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
            <TableBody>
              {data.inventory.map((inv: any) => {
                const price = data.materialPrices.find((p: any) => p.materialType === inv.materialType)
                return (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium">{MATERIAL_LABELS[inv.materialType] || inv.materialType}</TableCell>
                    <TableCell className="text-right">{inv.quantity} {inv.unit}</TableCell>
                    <TableCell className="text-right">{price ? fmtUsd(price.unitPrice) : '—'}</TableCell>
                    <TableCell className="text-right font-bold">{price ? fmtUsd(price.unitPrice * inv.quantity) : '—'}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
