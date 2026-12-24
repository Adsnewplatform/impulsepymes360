'use client'

import React, { useEffect, useState, useRef } from 'react'
import { useSession, signOut } from 'next-auth/react'
import {
  Search, ShoppingCart, ChevronDown, User, LogIn, UserPlus, LogOut, Menu, X,
  Home, Users, Store, Building2, Phone, Sparkles, Loader2, Settings,
  LayoutDashboard, Truck, Mail, Megaphone, ClipboardList, Rocket, Zap, Globe, MapPin, Grid3x3, PiggyBank, Network, HandCoins, Bell, DollarSign, Package, ShoppingBag, CreditCard, Bike, LayoutGrid, Newspaper, Book, Tag, Award, Calendar, Plus,
  Filter, FileText, BrainCircuit, ClipboardCheck, MessageSquare, Star, CalendarClock, Inbox, GraduationCap, MessagesSquare, Hotel, Wallet, Bot, ShieldCheck, PenTool,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuGroup,
} from '@/components/ui/dropdown-menu'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { useAppStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { UserRole, ModuleId } from '@/lib/types'
import { canAccessModule } from '@/lib/permissions'
import { LoginDialog, type LoginDialogTab } from './auth/login-dialog'
import { NotificationBell } from './notification-bell'

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrador', SADMIN: 'Superadmin', SOPER: 'Operador social',
  AFFILIATE: 'Afiliado', CLIENT: 'Cliente',
  SUPPLIER: 'Proveedor', COURIER: 'Mensajero', PARTNER: 'Socio',
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  return parts.length >= 2 ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase() : name.slice(0, 2).toUpperCase()
}

interface Category { id: string; name: string; slug: string; children?: { id: string; name: string; slug: string }[] }

export function TopNav() {
  const { data: session, status } = useSession()
  const currentUser = useAppStore((s) => s.currentUser)
  const setUser = useAppStore((s) => s.setUser)
  const setModule = useAppStore((s) => s.setModule)
  const activeModule = useAppStore((s) => s.activeModule)
  const cart = useAppStore((s) => s.cart)
  const toast = useAppStore((s) => s.toast)

  const [loginOpen, setLoginOpen] = useState(false)
  const [loginTab, setLoginTab] = useState<LoginDialogTab>('login')
  const [registerRole, setRegisterRole] = useState<UserRole>('CLIENT')
  const [marqueeText, setMarqueeText] = useState('')
  const [contactPhone, setContactPhone] = useState('+593992689844')
  const [siteLogo, setSiteLogo] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [catOpen, setCatOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [emprendimientoOpen, setEmprendimientoOpen] = useState(false)
  const catRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetch('/api/settings?key=marquee_text').then((r) => r.json()).then((d) => setMarqueeText(d.value || '')).catch(() => {})
    fetch('/api/settings?key=contact_phone').then((r) => r.json()).then((d) => setContactPhone(d.value || '+593992689844')).catch(() => {})
    fetch('/api/settings?key=site_logo_url').then((r) => r.json()).then((d) => setSiteLogo(d.value || '')).catch(() => {})
    fetch('/api/categories').then((r) => r.json()).then(setCategories).catch(() => {})
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    if (!session?.user) return
    fetch('/api/auth/me').then((r) => r.ok ? r.json() : null).then((me) => { if (me) setUser(me) }).catch(() => {})
  }, [session, status, setUser])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (catRef.current && !catRef.current.contains(e.target as Node)) setCatOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const displayUser = currentUser || (session?.user ? {
    id: session.user.id, name: session.user.name, email: session.user.email,
    role: session.user.role as UserRole,
  } : null)
  const isAuthenticated = status === 'authenticated' && !!displayUser
  const itemCount = cart.reduce((s, l) => s + l.quantity, 0)

  const openLogin = (tab: LoginDialogTab, role?: UserRole) => {
    setLoginTab(tab)
    if (role) setRegisterRole(role)
    setLoginOpen(true)
  }

  const handleLogout = async () => {
    await signOut({ redirect: false })
    setUser(null)
    useAppStore.getState().clearCart()
    toast('Sesión cerrada', 'info')
  }

  const selectCategory = (catId: string) => {
    setModule('marketplace')
    setCatOpen(false)
    window.dispatchEvent(new CustomEvent('dimar-filter-category', { detail: catId }))
  }

  const navItem = (label: string, module: ModuleId, icon?: React.ElementType) => {
    const hasAccess = canAccessModule(displayUser?.role, module)
    if (!hasAccess && displayUser) return null
    return (
      <button
        onClick={() => { setModule(module); setMobileMenuOpen(false) }}
        className={cn(
          'flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md transition-colors',
          activeModule === module ? 'text-primary bg-primary/10' : 'text-foreground hover:text-primary hover:bg-muted/60'
        )}
      >
        {icon && React.createElement(icon, { className: 'size-4' })}
        {label}
      </button>
    )
  }

  return (
    <>
      <header className="sticky top-0 z-40 bg-primary/5 border-b-2 border-primary/20 shadow-sm">
        {/* Fila 1 */}
        <div className="border-b bg-gradient-to-r from-primary to-accent text-primary-foreground">
          <div className="max-w-[1320px] mx-auto px-4 flex items-center gap-4 h-9">
            <button onClick={() => setModule('impulsepymes360')} className="flex items-center gap-2 shrink-0" aria-label="Inicio">
              {siteLogo ? (
                <img src={siteLogo} alt="ImpulsePymes360" className="h-7 w-auto object-contain" style={{ maxHeight: '28px' }} />
              ) : (
                <>
                  <div className="size-7 rounded-lg bg-white/20 flex items-center justify-center"><span className="font-bold text-sm">I</span></div>
                  <span className="font-bold text-sm hidden sm:inline">ImpulsePymes360</span>
                </>
              )}
            </button>
            <a href={`tel:${contactPhone}`} className="hidden md:flex items-center gap-1 text-xs shrink-0 hover:underline">
              <Phone className="size-3" />{contactPhone}
            </a>
            <div className="flex-1 overflow-hidden">
              <div className="marquee-track text-xs italic opacity-90">
                {marqueeText || 'Bienvenido a ImpulsePymes360 — El sistema que impulsa tu negocio'}
              </div>
            </div>
          </div>
        </div>

        {/* Fila 2 */}
        <div className="border-b border-primary/15 bg-primary/8">
          <div className="max-w-[1320px] mx-auto px-4 flex items-center gap-3 h-14">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Menú">
              {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </Button>
            <div className="relative flex-1 max-w-xl">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
              <Input placeholder="Buscar productos, marcas, servicios..." value={search} onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-muted/40 border-0 focus-visible:ring-1"
                onKeyDown={(e) => { if (e.key === 'Enter') { setModule('marketplace'); window.dispatchEvent(new CustomEvent('dimar-search', { detail: search })) } }}
              />
            </div>
            <div className="flex-1 sm:hidden" />
            {status === 'loading' ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : !isAuthenticated ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="gap-1.5"><User className="size-5" /><ChevronDown className="size-3" /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>Ingreso / Registro</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => openLogin('login')}><LogIn className="size-4 mr-2" /> Iniciar sesión</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openLogin('register')}><UserPlus className="size-4 mr-2" /> Crear una cuenta</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => openLogin('apply')}><FileText className="size-4 mr-2" /> Postular (proveedor / socio / mensajero)</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Registrarse como:</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => openLogin('register', 'CLIENT')}><Users className="size-4 mr-2" /> Cliente</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openLogin('register', 'AFFILIATE')}><Sparkles className="size-4 mr-2" /> Afiliado</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => openLogin('register', 'PARTNER')}><Store className="size-4 mr-2" /> Socio</DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-muted/60 transition outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Menú de usuario">
                    <Avatar className="size-8"><AvatarFallback className="bg-primary/10 text-primary text-xs font-semibold">{displayUser ? initials(displayUser.name) : '?'}</AvatarFallback></Avatar>
                    <div className="hidden md:flex items-center gap-1"><span className="text-sm font-medium max-w-24 truncate">{displayUser?.name}</span><ChevronDown className="size-3 text-muted-foreground" /></div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel><div><p className="text-sm font-medium">{displayUser?.name}</p><p className="text-xs text-muted-foreground">{ROLE_LABELS[displayUser!.role]}</p></div></DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}><LogOut className="size-4 mr-2" /> Cerrar sesión</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {isAuthenticated && <NotificationBell />}
            {isAuthenticated && (
              <button onClick={() => setModule('alertas')} className={cn('flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md transition-colors', activeModule === 'alertas' ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary hover:bg-muted/60')}>
                <Bell className="size-4" /><span className="hidden sm:inline">Alertas</span>
              </button>
            )}
            <Button variant="ghost" size="icon" className="relative" onClick={() => window.dispatchEvent(new CustomEvent('dimar-open-cart'))} aria-label={`Carrito (${itemCount})`}>
              <ShoppingCart className="size-5" />
              {itemCount > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-accent text-accent-foreground text-[10px] font-bold flex items-center justify-center">{itemCount > 9 ? '9+' : itemCount}</span>}
            </Button>
          </div>
        </div>

        {/* Fila 3 */}
        <div className="hidden lg:block bg-primary/5 border-t border-primary/10">
          <div className="max-w-[1320px] mx-auto px-4 flex items-center justify-center gap-1 h-11">
            <div className="relative" ref={catRef}>
              <button onClick={() => setCatOpen(!catOpen)} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md transition-colors', catOpen ? 'text-primary bg-primary/10' : 'text-foreground hover:text-primary hover:bg-muted/60')}>
                <Menu className="size-4" />Categorías<ChevronDown className={cn('size-3 transition-transform', catOpen && 'rotate-180')} />
              </button>
              {catOpen && (
                <div className="absolute top-full left-0 mt-1 w-64 bg-background border rounded-lg shadow-lg z-50 max-h-96 overflow-y-auto scroll-thin">
                  <div className="p-2">
                    <button onClick={() => selectCategory('all')} className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted rounded-md font-medium">Todas las categorías</button>
                    {categories.map((cat) => (
                      <div key={cat.id}>
                        <button onClick={() => selectCategory(cat.id)} className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted rounded-md font-medium">{cat.name}</button>
                        {cat.children && cat.children.length > 0 && (
                          <div className="pl-4">{cat.children.map((sub) => <button key={sub.id} onClick={() => selectCategory(sub.id)} className="w-full text-left px-3 py-1 text-xs text-muted-foreground hover:bg-muted rounded-md">{sub.name}</button>)}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {navItem('Inicio', 'dimarclub', Home)}
            <button onClick={() => { if (typeof window !== 'undefined') window.location.href = '/dima' }} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300')}><Bot className="size-4" />Dima</button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300', (activeModule === 'publibags' || activeModule === 'web-express' || activeModule === 'fuerza-delta' || activeModule === 'marketplace' || activeModule === 'social-automation' || activeModule === 'impulsepymes360' || activeModule === 'directorio') && 'ring-2 ring-emerald-400')}><LayoutGrid className="size-4" />Servicios<ChevronDown className="size-3" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" sideOffset={8} className="w-64">
                <DropdownMenuLabel>Nuestros servicios</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Publicidad</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('publibags')}><ShoppingBag className="size-4 mr-2" /> Publicidad Verde (Bolsos QR)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Presencia Digital</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('web-express')}><Globe className="size-4 mr-2" /> Sitios Web Express</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setModule('directorio')}><MapPin className="size-4 mr-2" /> Directorio Comercial</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Ventas</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('marketplace')}><Grid3x3 className="size-4 mr-2" /> Marketplace (Tienda)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setModule('marketplace')}><Newspaper className="size-4 mr-2" /> Clasificados</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setModule('ofertas')}><Tag className="size-4 mr-2" /> Ofertas con QR</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Logística</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('fuerza-delta')}><Truck className="size-4 mr-2" /> Mensajería y Logística</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Marketing</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('social-automation')}><Zap className="size-4 mr-2" /> Autoposter (IA)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setModule('social-studio')}><Sparkles className="size-4 mr-2" /> Content Studio</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setModule('impulsepymes360')}><Rocket className="size-4 mr-2" /> Comercialización y Ventas</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Comunidad</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => setModule('planes')}><CreditCard className="size-4 mr-2" /> Planes Integrales</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md text-foreground hover:text-primary hover:bg-muted/60 transition-colors"><Store className="size-4" />Proveedor<ChevronDown className="size-3" /></button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuLabel>Zona de proveedores</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => openLogin('login')}><LogIn className="size-4 mr-2" /> Iniciar sesión</DropdownMenuItem>
                <DropdownMenuItem onClick={() => openLogin('register', 'SUPPLIER')}><UserPlus className="size-4 mr-2" /> No tienes cuenta, crear una</DropdownMenuItem>
                <DropdownMenuItem onClick={() => openLogin('apply')}><FileText className="size-4 mr-2" /> Postular (solicitud al admin)</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setModule('suppliers')}><Store className="size-4 mr-2" /> Proveedores</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <button onClick={() => setModule('marketplace')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md transition-colors', activeModule === 'marketplace' ? 'text-primary bg-primary/10' : 'text-foreground hover:text-primary hover:bg-muted/60')}><Grid3x3 className="size-4" />Tienda</button>
            <button onClick={() => setModule('ofertas')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-300', activeModule === 'ofertas' && 'ring-2 ring-red-400')}><Tag className="size-4" />Ofertas</button>
            <button onClick={() => setModule('planes')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300', activeModule === 'planes' && 'ring-2 ring-amber-400')}><CreditCard className="size-4" />Planes</button>
            {displayUser?.role === 'SUPPLIER' && (
              <button onClick={() => setModule('supplier-backoffice')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'supplier-backoffice' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><Store className="size-4" />Mi Backoffice</button>
            )}
            {(displayUser?.role === 'CLIENT' || displayUser?.role === 'AFFILIATE') && (
              <button onClick={() => setModule('affiliate-backoffice')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'affiliate-backoffice' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><Network className="size-4" />Mi Backoffice</button>
            )}
            {displayUser?.role === 'PARTNER' && (
              <button onClick={() => setModule('partner-backoffice')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'partner-backoffice' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><HandCoins className="size-4" />Mi Backoffice</button>
            )}
            {displayUser?.role === 'COURIER' && (
              <button onClick={() => setModule('courier-app')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'courier-app' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><Bike className="size-4" />Mi App Delta</button>
            )}
            {displayUser?.role === 'SOPER' && (
              <>
                <button onClick={() => setModule('affiliate-backoffice')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'affiliate-backoffice' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><Network className="size-4" />Mi Backoffice</button>
                <button onClick={() => setModule('equipo')} className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-bold rounded-md transition-colors', activeModule === 'equipo' ? 'text-primary bg-primary/10' : 'text-primary hover:bg-primary/5')}><Users className="size-4" />Mi Equipo</button>
              </>
            )}
            {(displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' || displayUser?.role === 'SUPPLIER') && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className={cn('flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-md transition-colors', ['dima','embudos','facturacion','ai-hub','formularios','encuestas','resenas','citas','bandeja','cursos','chat','reservas','reservas-admin','bag-investment'].includes(activeModule) ? 'text-primary bg-primary/10' : 'text-foreground hover:text-primary hover:bg-muted/60')}><BrainCircuit className="size-4" />CRM Hub<ChevronDown className="size-3" /></button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60 max-h-[80vh] overflow-y-auto">
                  <DropdownMenuLabel className="text-primary font-bold">CRM Hub · Todo en uno</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Robot Dima</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => { if (typeof window !== 'undefined') window.location.href = '/dima' }}><Bot className="size-4 mr-2 text-primary" /> Dima · Robot IA (PWA pública)</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setModule('dima')}><Bot className="size-4 mr-2 text-muted-foreground" /> Dima · Mi cuenta (backoffice)</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Ventas</DropdownMenuLabel>
                  {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && (
                    <DropdownMenuItem onClick={() => setModule('embudos')}><Filter className="size-4 mr-2" /> Embudos de Venta</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setModule('facturacion')}><FileText className="size-4 mr-2" /> Facturación + Pagos</DropdownMenuItem>
                  {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && (
                    <DropdownMenuItem onClick={() => setModule('citas')}><CalendarClock className="size-4 mr-2" /> Citas / Calendario</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setModule('bandeja')}><Inbox className="size-4 mr-2" /> Bandeja Unificada</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setModule('chat')}><MessagesSquare className="size-4 mr-2" /> Chat en Vivo</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setModule('reservas')}><Hotel className="size-4 mr-2" /> Reservas (Hotel/Auto/Tour)</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setModule('bag-investment')}><Wallet className="size-4 mr-2" /> Aporte Bolsos</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Marketing</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setModule('ai-hub')}><BrainCircuit className="size-4 mr-2" /> Centro de IA</DropdownMenuItem>
                  {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && (
                    <DropdownMenuItem onClick={() => setModule('formularios')}><ClipboardCheck className="size-4 mr-2" /> Formularios</DropdownMenuItem>
                  )}
                  {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && (
                    <DropdownMenuItem onClick={() => setModule('encuestas')}><MessageSquare className="size-4 mr-2" /> Encuestas</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setModule('resenas')}><Star className="size-4 mr-2" /> Reseñas</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Comunidad</DropdownMenuLabel>
                  <DropdownMenuItem onClick={() => setModule('cursos')}><GraduationCap className="size-4 mr-2" /> Cursos y Membresías</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {(displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN') && (
              <>
                <div className="w-px h-5 bg-border mx-1" />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="flex items-center gap-1.5 px-4 py-2 text-sm font-bold rounded-md bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-sm"><Settings className="size-4" />Admin<ChevronDown className="size-3" /></button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-60 max-h-[80vh] overflow-y-auto">
                    <DropdownMenuLabel className="text-primary font-bold">Panel de administración</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setModule('dashboard')}><LayoutDashboard className="size-4 mr-2" /> Dashboard</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('equipo')}><Users className="size-4 mr-2" /> Mi Proyecto (equipo)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setEmprendimientoOpen(true)}><Plus className="size-4 mr-2" /> Nuevo Emprendimiento</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('alertas')}><Bell className="size-4 mr-2" /> Alertas y Pedidos</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('ofertas-admin')}><Tag className="size-4 mr-2" /> Ofertas (aprobar)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('cpa-admin')}><Award className="size-4 mr-2" /> Tareas CPA (admin)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('album-admin')}><Book className="size-4 mr-2" /> Álbum de cromos (admin)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('ferias')}><Calendar className="size-4 mr-2" /> Ferias (calendario)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('reservas-admin')}><Hotel className="size-4 mr-2" /> Reservas (admin global)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('dima-admin')}><ShieldCheck className="size-4 mr-2" /> Dima (admin global)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('content-creator')}><PenTool className="size-4 mr-2" /> Creador de Contenido</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('pagos')}><Wallet className="size-4 mr-2" /> Cobros y pagos</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('finanzas')}><DollarSign className="size-4 mr-2" /> Finanzas</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Operación</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setModule('suppliers')}><Store className="size-4 mr-2" /> Proveedores</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('logistics')}><Truck className="size-4 mr-2" /> Logística</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('zones')}><MapPin className="size-4 mr-2" /> Zonas de cobertura</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('crm')}><Users className="size-4 mr-2" /> CRM</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('applications')}><ClipboardList className="size-4 mr-2" /> Solicitudes</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Marketing</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setModule('social-studio')}><Sparkles className="size-4 mr-2" /> Social Studio</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('social-automation')}><Zap className="size-4 mr-2" /> Autoposter (Automatización)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('social-bio')}><Users className="size-4 mr-2" /> Biografías (Bio Pages)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('email')}><Mail className="size-4 mr-2" /> Email Marketing</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('ads')}><Megaphone className="size-4 mr-2" /> Publicidad</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">ImpulsePymes360 — Ecosistema</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setModule('impulse')}><Rocket className="size-4 mr-2" /> Panel Impulse360</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('impulse-wizard')}><Zap className="size-4 mr-2" /> Onboarding proveedores</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('web-express')}><Globe className="size-4 mr-2" /> Web Express</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('planes')}><CreditCard className="size-4 mr-2" /> Planes (marketplace)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('grid')}><Grid3x3 className="size-4 mr-2" /> Grid 360</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('bag-plan')}><Package className="size-4 mr-2" /> Plano Bolso (PubliBags)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('directorio')}><MapPin className="size-4 mr-2" /> Directorio360</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('cooperativa')}><PiggyBank className="size-4 mr-2" /> Cooperativa</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('affiliates')}><Network className="size-4 mr-2" /> Afiliados (Red Universal)</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-[10px] uppercase text-muted-foreground">Sitios satélite</DropdownMenuLabel>
                    <DropdownMenuItem onClick={() => setModule('publibags')}><ShoppingBag className="size-4 mr-2" /> PubliBags (sitio)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('fuerza-delta')}><Truck className="size-4 mr-2" /> Fuerza Delta (sitio)</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setModule('dimarclub')}><Users className="size-4 mr-2" /> Dimarclub (sitio)</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setModule('site-admin')}><Settings className="size-4 mr-2" /> Config del sitio</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t bg-background">
            <div className="px-4 py-3 space-y-1 max-h-[70vh] overflow-y-auto scroll-thin">
              <button onClick={() => setCatOpen(!catOpen)} className="w-full text-left px-3 py-2 text-sm font-medium rounded-md hover:bg-muted flex items-center justify-between"><span className="flex items-center gap-1.5"><Menu className="size-4" /> Categorías</span><ChevronDown className={cn('size-3', catOpen && 'rotate-180')} /></button>
              {catOpen && (
                <div className="pl-4 space-y-0.5">
                  <button onClick={() => selectCategory('all')} className="w-full text-left px-3 py-1 text-sm hover:bg-muted rounded-md">Todas</button>
                  {categories.map((cat) => <button key={cat.id} onClick={() => selectCategory(cat.id)} className="w-full text-left px-3 py-1 text-sm hover:bg-muted rounded-md">{cat.name}</button>)}
                </div>
              )}
              {navItem('Inicio', 'dimarclub', Home)}
              <a href="/dima" className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md hover:bg-muted transition-colors text-emerald-700 dark:text-emerald-300">
                <Bot className="size-4" /> Dima (Robot IA)
              </a>
              {navItem('Publicidad', 'publibags', ShoppingBag)}
              {navItem('Web', 'web-express', Globe)}
              {navItem('Mensajería y Logística', 'fuerza-delta', Truck)}
              {navItem('Clasificados', 'marketplace', Newspaper)}
              {navItem('Autoposter', 'social-automation', Zap)}
              {navItem('Comercialización y Ventas', 'impulsepymes360', Rocket)}
              {navItem('Directorio Comercial', 'directorio', MapPin)}
              {navItem('Tienda', 'marketplace', Grid3x3)}
              {navItem('Ofertas', 'ofertas', Tag)}
              {navItem('Planes', 'planes', CreditCard)}
              {navItem('Proveedor', 'suppliers', Store)}
              {/* Dima PWA pública - redirige a /dima */}
              {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && navItem('CRM Hub · Embudos', 'embudos', Filter)}
              {navItem('CRM Hub · Facturación', 'facturacion', FileText)}
              {navItem('CRM Hub · Centro IA', 'ai-hub', BrainCircuit)}
              {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && navItem('CRM Hub · Formularios', 'formularios', ClipboardCheck)}
              {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && navItem('CRM Hub · Encuestas', 'encuestas', MessageSquare)}
              {navItem('CRM Hub · Reseñas', 'resenas', Star)}
              {displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' && navItem('CRM Hub · Citas', 'citas', CalendarClock)}
              {navItem('CRM Hub · Bandeja', 'bandeja', Inbox)}
              {navItem('CRM Hub · Cursos', 'cursos', GraduationCap)}
              {navItem('CRM Hub · Chat', 'chat', MessagesSquare)}
              {navItem('CRM Hub · Reservas', 'reservas', Hotel)}
              {navItem('CRM Hub · Aporte Bolsos', 'bag-investment', Wallet)}
              {(displayUser?.role === 'ADMIN' || displayUser?.role === 'SADMIN' || displayUser?.role === 'SOPER') && navItem('Mi Equipo', 'equipo', Users)}
            </div>
          </div>
        )}
      </header>

      <LoginDialog
        open={loginOpen}
        onOpenChange={setLoginOpen}
        defaultTab={loginTab}
        defaultRole={registerRole}
      />

      <NuevoEmprendimientoDialog open={emprendimientoOpen} onOpenChange={setEmprendimientoOpen} />

      <style jsx global>{`
        .marquee-track { white-space: nowrap; animation: marquee 40s linear infinite; }
        @keyframes marquee { 0% { transform: translateX(100%); } 100% { transform: translateX(-100%); } }
      `}</style>
    </>
  )
}

// ===================== Asistente: Nuevo Emprendimiento =====================
function NuevoEmprendimientoDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const toast = useAppStore((s) => s.toast)
  const [form, setForm] = useState({
    companyName: '',
    name: '',
    email: '',
    phone: '',
    city: 'Guayaquil',
    address: '',
    category: 'Víveres',
    role: 'SUPPLIER' as 'SUPPLIER' | 'SADMIN',
    sponsorEmail: '',
    createWebsite: true,
  })
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<any>(null)

  const submit = async () => {
    if (!form.companyName.trim() || !form.email.trim() || !form.name.trim()) {
      toast('Nombre del emprendimiento, nombre del encargado y email son obligatorios', 'error')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/dima/create-emprendimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast(data?.error || 'Error al crear emprendimiento', 'error')
        return
      }
      setResult(data)
      toast(`✓ Emprendimiento "${form.companyName}" creado exitosamente`, 'success')
    } catch {
      toast('Error de red', 'error')
    } finally {
      setSaving(false)
    }
  }

  const close = () => {
    setResult(null)
    setForm({
      companyName: '', name: '', email: '', phone: '', city: 'Guayaquil',
      address: '', category: 'Víveres', role: 'SUPPLIER', sponsorEmail: '', createWebsite: true,
    })
    onOpenChange(false)
  }

  const CATEGORIES = ['Víveres', 'Restaurantes', 'Servicios', 'Ropa', 'Electrónica', 'Cosméticos', 'Juguetes', 'Papelería', 'Bazar', 'Comida', 'Salud', 'Educación', 'Otro']

  return (
    <Dialog open={open} onOpenChange={(v) => !v && close()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="size-5 text-primary" /> Nuevo Emprendimiento
          </DialogTitle>
          <DialogDescription>
            Crea un nuevo emprendimiento con su encargado, sitio web y backoffice completo.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          // Resultado exitoso
          <div className="space-y-4">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-center">
              <p className="text-2xl mb-1">✓</p>
              <p className="font-semibold text-emerald-900">¡Emprendimiento creado!</p>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Empresa:</span><span className="font-medium">{result.emprendimiento?.companyName}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Encargado:</span><span className="font-medium">{result.emprendimiento?.encargado?.name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Email:</span><span className="font-mono text-xs">{result.emprendimiento?.encargado?.email}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Contraseña:</span><span className="font-mono text-xs">{result.emprendimiento?.credentials?.password}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Rol:</span><span className="font-medium">{result.emprendimiento?.encargado?.role}</span></div>
              {result.emprendimiento?.website && (
                <div className="flex justify-between"><span className="text-muted-foreground">Sitio web:</span><a href={result.emprendimiento.website.url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline text-xs">/w/{result.emprendimiento.website.slug}</a></div>
              )}
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground space-y-1">
              {result.instrucciones?.map((ins: string, i: number) => (
                <p key={i}>{ins}</p>
              ))}
            </div>
            <Button onClick={close} className="w-full">Cerrar</Button>
          </div>
        ) : (
          // Formulario
          <div className="space-y-3">
            <div>
              <Label className="text-xs">Nombre del emprendimiento *</Label>
              <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="Ej: Diprovital" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Nombre del encargado *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Eduardo Melo" />
              </div>
              <div>
                <Label className="text-xs">Email del encargado *</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="ej: diprovital@dimarclub.com" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Teléfono</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="099999999" />
              </div>
              <div>
                <Label className="text-xs">Ciudad</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Guayaquil" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Categoría</Label>
                <select className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <Label className="text-xs">Rol del encargado</Label>
                <select className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as 'SUPPLIER' | 'SADMIN' })}>
                  <option value="SUPPLIER">SUPPLIER (proveedor — maneja su backoffice)</option>
                  <option value="SADMIN">SADMIN (socio administrador — acceso admin)</option>
                </select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Dirección</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Av. Principal 123" />
            </div>
            <div>
              <Label className="text-xs">Email del patrocinador (opcional)</Label>
              <Input type="email" value={form.sponsorEmail} onChange={(e) => setForm({ ...form, sponsorEmail: e.target.value })} placeholder="admin@dimarclub.com" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.createWebsite} onChange={(e) => setForm({ ...form, createWebsite: e.target.checked })} className="rounded" />
              Crear sitio web automáticamente (Web Express)
            </label>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={close} className="flex-1">Cancelar</Button>
              <Button onClick={submit} disabled={saving} className="flex-1">
                {saving ? <><Loader2 className="size-4 mr-1.5 animate-spin" /> Creando…</> : <><Plus className="size-4 mr-1.5" /> Crear emprendimiento</>}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
