'use client'

import { Rocket } from 'lucide-react'
import { useAppStore } from '@/lib/store'
import type { ModuleId } from '@/lib/types'

const LINK_GROUPS: { title: string; links: { label: string; module?: ModuleId }[] }[] = [
  {
    title: 'Ecosistema',
    links: [
      { label: 'Portal ImpulsePymes360', module: 'impulsepymes360' },
      { label: 'Dimarclub', module: 'dimarclub' },
      { label: 'Planes', module: 'planes' },
    ],
  },
  {
    title: 'Enlaces',
    links: [
      { label: 'Marketplace', module: 'marketplace' },
      { label: 'Afiliados', module: 'affiliates' },
      { label: 'Socios', module: 'partners' },
      { label: 'Beneficios', module: 'benefits' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Términos y condiciones' },
      { label: 'Política de privacidad' },
      { label: 'Devoluciones' },
      { label: 'Comisiones' },
    ],
  },
  {
    title: 'Contacto',
    links: [
      { label: 'Guayaquil, Ecuador' },
      { label: 'info@impulsepymes360.com' },
      { label: 'soporte@dimarclub.com' },
      { label: '+593 99 268 9844' },
    ],
  },
]

export function Footer() {
  const setModule = useAppStore((s) => s.setModule)

  return (
    <footer className="mt-auto bg-card border-t">
      <div className="max-w-[1600px] mx-auto px-4 md:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8">
          {/* Brand column — ImpulsePymes360 es la casa matriz del ecosistema */}
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="size-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                <Rocket className="size-4 text-primary-foreground" />
              </div>
              <p className="font-bold">ImpulsePymes360</p>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              El sistema integral de marketing que impulsa tu negocio.
              <span className="font-medium text-foreground"> Dimarclub</span> — marketplace B2C con
              red de afiliados de 3 niveles — es un elemento del ecosistema
              <span className="font-medium text-foreground"> ImpulsePymes360</span>.
            </p>
          </div>

          {/* Link groups */}
          {LINK_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="font-semibold mb-3 text-sm">{group.title}</p>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <button
                      type="button"
                      onClick={() => link.module && setModule(link.module)}
                      className="text-left hover:text-foreground transition-colors break-all"
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 pt-6 border-t flex flex-col md:flex-row justify-between gap-3 text-xs text-muted-foreground">
          <p suppressHydrationWarning>
            © {new Date().getFullYear()} ImpulsePymes360. Todos los derechos reservados.
          </p>
          <p className="md:text-right">
            Dimarclub es un elemento del ecosistema ImpulsePymes360 · Sistema de afiliados de 3
            niveles (N0 3% + N1-N3 2% c/u) · Guayaquil, Ecuador.
          </p>
        </div>
      </div>
    </footer>
  )
}
