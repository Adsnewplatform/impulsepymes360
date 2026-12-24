'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Users, Network, ShoppingBag, DollarSign, Briefcase, Phone, MapPin,
  UserPlus, UserMinus, PencilLine, Copy, ArrowRight, ShieldCheck, Mail,
} from 'lucide-react'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'

// ---------- tipos ----------
interface NetworkStats {
  networkSize: number
  salesCount: number
  salesTotal: number
  commissions: number
}
interface TeamMember {
  id: string
  name: string
  email: string
  phone: string | null
  city: string | null
  role: string
  affiliateCode: string | null
  createdAt: string
  stats: NetworkStats
}
interface AdminInfo {
  id: string
  name: string
  email: string
  phone: string | null
  city: string | null
  projectName: string | null
}
interface TeamDataAdmin {
  view: 'ADMIN'
  projectName: string | null
  affiliateCode: string | null
  myStats: NetworkStats
  stats: {
    members: number
    networkUsers: number
    salesCount: number
    salesTotal: number
    commissions: number
  }
  members: TeamMember[]
}
interface TeamDataSoper {
  view: 'SOPER'
  admin: AdminInfo | null
  affiliateCode: string | null
  myStats: NetworkStats
}
type TeamData = TeamDataAdmin | TeamDataSoper

const fmtUsd = (n: number) => `$${(n || 0).toFixed(2)}`
const fmtNum = (n: number) => (n || 0).toLocaleString('es-EC')

// ---------- módulo principal ----------
export function EquipoModule() {
  const currentUser = useAppStore((s) => s.currentUser)
  const [data, setData] = useState<TeamData | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchTeam = useCallback(async () => {
    try {
      const res = await fetch('/api/team')
      if (!res.ok) { setData(null); return }
      setData(await res.json())
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchTeam() }, [fetchTeam])

  if (loading) {
    return (
      <div className="space-y-6 p-4 md:p-6 lg:p-8 max-w-[1320px] mx-auto">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="p-4 md:p-6 lg:p-8 max-w-[1320px] mx-auto">
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="size-12 mx-auto text-muted-foreground mb-3" />
            <p className="font-medium">No se pudo cargar la información del equipo</p>
            <p className="text-sm text-muted-foreground mt-1">Necesitas una cuenta de admin o soper para ver este módulo.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const isAdminView = data.view === 'ADMIN'

  return (
    <div className="space-y-6 p-4 md:p-6 lg:p-8 max-w-[1320px] mx-auto">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
          <Briefcase className="size-7 text-primary" />
          {isAdminView ? 'Mi Proyecto' : 'Mi Equipo'}
        </h1>
        <p className="text-muted-foreground text-sm">
          {isAdminView
            ? 'Lidera tu equipo de sopers y sigue de cerca las ventas y comisiones de su red.'
            : 'Operas bajo un admin de proyecto. Aquí ves quién te lidera y cómo va tu red.'}
        </p>
      </div>

      {isAdminView ? <AdminTeamView data={data} onRefresh={fetchTeam} /> : <SoperTeamView data={data} />}
    </div>
  )
}

// ---------- KPI card compartida ----------
function TeamKpi({ icon, label, value, hint, accent }: {
  icon: React.ReactNode
  label: string
  value: string
  hint?: string
  accent?: 'primary' | 'accent'
}) {
  return (
    <Card className="p-5 gap-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</p>
          <p className="mt-2 text-2xl font-bold truncate">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className={cn(
          'shrink-0 grid place-items-center size-11 rounded-xl',
          accent === 'accent' ? 'bg-accent/20 text-accent-foreground' : 'bg-primary/10 text-primary',
        )}>
          {icon}
        </div>
      </div>
    </Card>
  )
}

// ---------- vista ADMIN ----------
function AdminTeamView({ data, onRefresh }: { data: TeamDataAdmin; onRefresh: () => void }) {
  const toast = useAppStore((s) => s.toast)
  const [addOpen, setAddOpen] = useState(false)
  const [editNameOpen, setEditNameOpen] = useState(false)
  const [projectName, setProjectName] = useState(data.projectName || '')
  const [savingName, setSavingName] = useState(false)
  const [form, setForm] = useState({ email: '', name: '', phone: '', city: '', makeSoper: true })
  const [submitting, setSubmitting] = useState(false)

  const saveProjectName = async () => {
    setSavingName(true)
    try {
      const res = await fetch('/api/team', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projectName }),
      })
      if (!res.ok) throw new Error()
      toast('Nombre del proyecto actualizado', 'success')
      setEditNameOpen(false)
    } catch {
      toast('No se pudo guardar el nombre', 'error')
    } finally {
      setSavingName(false)
    }
  }

  const addMember = async () => {
    if (!form.email.trim()) { toast('Escribe el email del soper', 'error'); return }
    setSubmitting(true)
    try {
      const res = await fetch('/api/team/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Error al agregar', 'error'); return }
      toast(d.message || 'Miembro agregado', 'success')
      setAddOpen(false)
      setForm({ email: '', name: '', phone: '', city: '', makeSoper: true })
      onRefresh()
    } catch {
      toast('Error de red', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const removeMember = async (m: TeamMember) => {
    if (!confirm(`¿Quitar a ${m.name} de tu equipo? Su cuenta y su red quedan intactas.`)) return
    try {
      const res = await fetch(`/api/team/members?memberId=${m.id}`, { method: 'DELETE' })
      const d = await res.json()
      if (!res.ok) { toast(d.error || 'Error', 'error'); return }
      toast(d.message || 'Miembro quitado', 'success')
      onRefresh()
    } catch {
      toast('Error de red', 'error')
    }
  }

  return (
    <div className="space-y-6">
      {/* Nombre del proyecto */}
      <Card className="p-0">
        <CardContent className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Proyecto</p>
            <p className="mt-1 text-lg font-bold flex items-center gap-2">
              {data.projectName || 'Sin nombre todavía'}
              <button
                onClick={() => { setProjectName(data.projectName || ''); setEditNameOpen(true) }}
                className="text-muted-foreground hover:text-primary transition-colors"
                aria-label="Editar nombre del proyecto"
              >
                <PencilLine className="size-4" />
              </button>
            </p>
          </div>
          {data.affiliateCode && (
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono">{data.affiliateCode}</Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/?ref=${data.affiliateCode}`)
                  toast('Enlace de referido copiado', 'success')
                }}
              >
                <Copy className="size-3.5 mr-1" /> Copiar mi enlace
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* KPIs del equipo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <TeamKpi icon={<Users className="size-5" />} label="Miembros del equipo" value={fmtNum(data.stats.members)} accent="primary" />
        <TeamKpi icon={<Network className="size-5" />} label="Red total" value={fmtNum(data.stats.networkUsers)} hint="Personas en las redes de tu equipo" accent="primary" />
        <TeamKpi icon={<ShoppingBag className="size-5" />} label="Ventas del equipo" value={fmtUsd(data.stats.salesTotal)} hint={`${fmtNum(data.stats.salesCount)} pedidos`} accent="accent" />
        <TeamKpi icon={<DollarSign className="size-5" />} label="Comisiones del equipo" value={fmtUsd(data.stats.commissions)} hint="Ganadas por tu equipo y sus redes" accent="accent" />
      </div>

      {/* Red propia del admin */}
      <Card className="p-0">
        <CardHeader>
          <CardTitle className="text-base">Mi red propia</CardTitle>
          <CardDescription>Tu red personal de 3 niveles, aparte del equipo</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-lg border p-3 text-center">
              <p className="text-xl font-bold text-primary">{fmtNum(data.myStats.networkSize)}</p>
              <p className="text-xs text-muted-foreground">Personas</p>
            </div>
            <div className="rounded-lg border p-3 text-center">
              <p className="text-xl font-bold">{fmtNum(data.myStats.salesCount)}</p>
              <p className="text-xs text-muted-foreground">Ventas</p>
            </div>
            <div className="rounded-lg border p-3 text-center">
              <p className="text-xl font-bold text-emerald-600">{fmtUsd(data.myStats.salesTotal)}</p>
              <p className="text-xs text-muted-foreground">Monto vendido</p>
            </div>
            <div className="rounded-lg border p-3 text-center">
              <p className="text-xl font-bold text-amber-600">{fmtUsd(data.myStats.commissions)}</p>
              <p className="text-xs text-muted-foreground">Comisiones</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabla del equipo */}
      <Card className="p-0">
        <CardHeader className="flex-row items-start justify-between space-y-0">
          <div>
            <CardTitle className="text-base">Mi equipo ({data.members.length})</CardTitle>
            <CardDescription>Sopers que operan bajo tu proyecto</CardDescription>
          </div>
          <Button onClick={() => setAddOpen(true)}>
            <UserPlus className="size-4 mr-1" /> Agregar soper
          </Button>
        </CardHeader>
        <CardContent>
          {data.members.length === 0 ? (
            <div className="py-10 text-center">
              <Users className="size-10 mx-auto text-muted-foreground mb-3" />
              <p className="font-medium">Tu equipo está vacío</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
                Agrega sopers por email: si ya tienen cuenta en Dimarclub los asignas a tu proyecto,
                y si no, se crea su cuenta al instante con contraseña temporal.
              </p>
              <Button className="mt-4" onClick={() => setAddOpen(true)}>
                <UserPlus className="size-4 mr-1" /> Agregar el primero
              </Button>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto scroll-thin rounded-md border border-border/60">
              <Table>
                <TableHeader className="sticky top-0 bg-card z-10">
                  <TableRow>
                    <TableHead className="px-4">Soper</TableHead>
                    <TableHead className="px-4">Contacto</TableHead>
                    <TableHead className="px-4 text-right">Red</TableHead>
                    <TableHead className="px-4 text-right">Ventas</TableHead>
                    <TableHead className="px-4 text-right">Comisiones</TableHead>
                    <TableHead className="px-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.members.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="size-8 shrink-0 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                            {m.name?.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{m.name}</p>
                            <p className="text-xs text-muted-foreground font-mono">{m.affiliateCode || '—'}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4">
                        <p className="text-sm truncate max-w-[180px]">{m.email}</p>
                        <p className="text-xs text-muted-foreground">{m.city || '—'}{m.phone ? ` · ${m.phone}` : ''}</p>
                      </TableCell>
                      <TableCell className="px-4 text-right">
                        <span className="font-semibold">{fmtNum(m.stats.networkSize)}</span>
                        <p className="text-xs text-muted-foreground">{fmtNum(m.stats.salesCount)} ventas</p>
                      </TableCell>
                      <TableCell className="px-4 text-right font-semibold">{fmtUsd(m.stats.salesTotal)}</TableCell>
                      <TableCell className="px-4 text-right font-semibold text-emerald-600">{fmtUsd(m.stats.commissions)}</TableCell>
                      <TableCell className="px-4 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => removeMember(m)}
                        >
                          <UserMinus className="size-4" />
                          <span className="sr-only">Quitar de mi equipo</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dialog: agregar soper */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Agregar soper a mi proyecto</DialogTitle>
            <DialogDescription>
              Si el email ya está registrado, se asigna a tu equipo. Si no, creamos su cuenta soper al instante.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Email *</Label>
              <Input
                type="email"
                placeholder="soper@correo.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label>Nombre (obligatorio si el email no existe)</Label>
              <Input
                placeholder="Nombre y apellido"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Teléfono</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>Ciudad</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
            </div>
            <div className="flex items-start gap-2 rounded-lg border p-3">
              <Checkbox
                id="make-soper"
                checked={form.makeSoper}
                onCheckedChange={(v) => setForm({ ...form, makeSoper: v === true })}
              />
              <Label htmlFor="make-soper" className="text-sm font-normal leading-snug">
                Si la cuenta es cliente o afiliado, promoverla a <strong>soper</strong> (operador de tu proyecto)
              </Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>Cancelar</Button>
            <Button onClick={addMember} disabled={submitting}>
              {submitting ? 'Agregando…' : (<><UserPlus className="size-4 mr-1" /> Agregar</>)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: editar nombre del proyecto */}
      <Dialog open={editNameOpen} onOpenChange={setEditNameOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Nombre del proyecto</DialogTitle>
            <DialogDescription>Así se verá el nombre de tu proyecto en el equipo.</DialogDescription>
          </DialogHeader>
          <Input
            placeholder="Ej: Proyecto Dimar Guayaquil"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            maxLength={120}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditNameOpen(false)}>Cancelar</Button>
            <Button onClick={saveProjectName} disabled={savingName}>
              {savingName ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ---------- vista SOPER ----------
function SoperTeamView({ data }: { data: TeamDataSoper }) {
  const toast = useAppStore((s) => s.toast)
  const setModule = useAppStore((s) => s.setModule)

  return (
    <div className="space-y-6">
      {/* Líder del proyecto */}
      {data.admin ? (
        <Card className="p-0 border-primary/30">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" /> Mi admin de proyecto
            </CardTitle>
            <CardDescription>
              {data.admin.projectName ? `Proyecto: ${data.admin.projectName}` : 'Tu líder directo en Dimarclub'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-4">
              <div className="size-12 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                {data.admin.name?.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{data.admin.name}</p>
                <p className="text-sm text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="inline-flex items-center gap-1"><Mail className="size-3.5" /> {data.admin.email}</span>
                  {data.admin.phone && (
                    <span className="inline-flex items-center gap-1"><Phone className="size-3.5" /> {data.admin.phone}</span>
                  )}
                  {data.admin.city && (
                    <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" /> {data.admin.city}</span>
                  )}
                </p>
              </div>
              {data.admin.phone && (
                <Button
                  variant="outline"
                  onClick={() => window.open(`https://wa.me/593${data.admin!.phone?.replace(/^0/, '').replace(/\D/g, '')}`, '_blank')}
                >
                  <Phone className="size-4 mr-1" /> WhatsApp
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-dashed">
          <CardContent className="py-8 text-center">
            <ShieldCheck className="size-10 mx-auto text-muted-foreground mb-3" />
            <p className="font-medium">Aún no tienes un admin asignado</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
              Pídele al equipo Dimarclub que te asigne a un admin de proyecto para que veas aquí quién te lidera.
            </p>
          </CardContent>
        </Card>
      )}

      {/* KPIs propios */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <TeamKpi icon={<Network className="size-5" />} label="Mi red" value={fmtNum(data.myStats.networkSize)} hint="Personas en 3 niveles" accent="primary" />
        <TeamKpi icon={<ShoppingBag className="size-5" />} label="Ventas de mi red" value={fmtUsd(data.myStats.salesTotal)} hint={`${fmtNum(data.myStats.salesCount)} pedidos`} accent="primary" />
        <TeamKpi icon={<DollarSign className="size-5" />} label="Mis comisiones" value={fmtUsd(data.myStats.commissions)} accent="accent" />
        <TeamKpi icon={<Users className="size-5" />} label="Mi código" value={data.affiliateCode || '—'} accent="accent" />
      </div>

      {/* Accesos rápidos */}
      <Card className="p-0">
        <CardHeader>
          <CardTitle className="text-base">Sigue trabajando tu red</CardTitle>
        </CardHeader>
        <CardContent className="grid md:grid-cols-3 gap-3">
          <Button variant="outline" className="justify-start" onClick={() => setModule('affiliate-backoffice')}>
            <Network className="size-4 mr-2" /> Mi backoffice <ArrowRight className="size-4 ml-auto" />
          </Button>
          <Button variant="outline" className="justify-start" onClick={() => setModule('dima')}>
            Mi Dima (tarjetas + inversión) <ArrowRight className="size-4 ml-auto" />
          </Button>
          <Button
            variant="outline"
            className="justify-start"
            onClick={() => {
              navigator.clipboard.writeText(`${window.location.origin}/?ref=${data.affiliateCode || ''}`)
              toast('Enlace de referido copiado', 'success')
            }}
          >
            <Copy className="size-4 mr-2" /> Copiar mi enlace de referido
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
