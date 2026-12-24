// Permisos por rol — qué módulos puede ver cada tipo de usuario
import type { ModuleId, UserRole } from './types'

export const ROLE_MODULES: Record<UserRole, ModuleId[] | '*'> = {
  ADMIN: '*',
  SADMIN: '*',

  CLIENT: ['impulsepymes360', 'marketplace', 'affiliates', 'benefits', 'grid', 'bag-plan', 'publibags', 'planes', 'fuerza-delta', 'dimarclub', 'cooperativa', 'affiliate-backoffice', 'alertas', 'directorio', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'ai-hub', 'cursos', 'reservas', 'bag-investment', 'dima'],
  AFFILIATE: ['impulsepymes360', 'marketplace', 'affiliates', 'benefits', 'social-bio', 'grid', 'bag-plan', 'publibags', 'planes', 'fuerza-delta', 'dimarclub', 'cooperativa', 'affiliate-backoffice', 'alertas', 'directorio', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'ai-hub', 'cursos', 'reservas', 'bag-investment', 'dima'],
  SOPER: ['impulsepymes360', 'marketplace', 'affiliates', 'benefits', 'social-bio', 'grid', 'bag-plan', 'publibags', 'planes', 'fuerza-delta', 'dimarclub', 'cooperativa', 'affiliate-backoffice', 'equipo', 'alertas', 'directorio', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'ai-hub', 'cursos', 'reservas', 'bag-investment', 'dima', 'courier-app', 'fuerza'],
  SUPPLIER: ['impulsepymes360', 'marketplace', 'suppliers', 'logistics', 'web-express', 'publibags', 'bag-plan', 'planes', 'fuerza-delta', 'directorio', 'social', 'social-studio', 'social-bio', 'social-automation', 'impulse', 'impulse-wizard', 'grid', 'supplier-backoffice', 'pos-app', 'alertas', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'embudos', 'facturacion', 'ai-hub', 'formularios', 'encuestas', 'resenas', 'citas', 'bandeja', 'cursos', 'chat', 'reservas', 'reservas-admin', 'bag-investment', 'dima'],
  COURIER: ['impulsepymes360', 'marketplace', 'courier-app', 'fuerza'],
  PARTNER: ['impulsepymes360', 'marketplace', 'partners', 'benefits', 'bag-plan', 'publibags', 'planes', 'fuerza-delta', 'dimarclub', 'cooperativa', 'partner-backoffice', 'directorio', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'ai-hub', 'cursos', 'reservas', 'bag-investment', 'dima'],
}

// pos-app es público a nivel de RUTA para que el almacén pueda abrir el POS en
// el dispositivo de caja sin sesión previa — el módulo muestra su propia
// pantalla de login y toda acción real exige sesión de cajero (backend).
export const PUBLIC_MODULES: ModuleId[] = ['impulsepymes360', 'marketplace', 'bag-plan', 'publibags', 'planes', 'fuerza-delta', 'dimarclub', 'ofertas', 'cpa-tasks', 'album', 'presentacion', 'dima', 'pos-app']

export function canAccessModule(role: UserRole | undefined, moduleId: ModuleId): boolean {
  if (!role) return PUBLIC_MODULES.includes(moduleId)
  const allowed = ROLE_MODULES[role]
  if (allowed === '*') return true
  return allowed.includes(moduleId)
}

export function defaultModuleForRole(role: UserRole): ModuleId {
  switch (role) {
    case 'ADMIN': return 'dashboard'
    case 'SADMIN': return 'dashboard'
    case 'SUPPLIER': return 'supplier-backoffice'
    case 'COURIER': return 'courier-app'
    case 'PARTNER': return 'partner-backoffice'
    case 'AFFILIATE': return 'affiliate-backoffice'
    case 'SOPER': return 'affiliate-backoffice'
    case 'CLIENT': return 'affiliate-backoffice'
    default: return 'marketplace'
  }
}
