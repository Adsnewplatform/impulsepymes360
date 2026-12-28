'use client'

import { useState } from 'react'
import QRCode from 'react-qr-code'
import { Printer, Layers, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

/**
 * Tarjeta física Dima imprimible del afiliado.
 * Igual a la que Reciclarte fabrica: negro con borde esmeralda, Dima (medio
 * cuerpo) a la izquierda y QR con el enlace de referido del afiliado a la
 * derecha. Permite imprimir 1 tarjeta o una hoja de 10 (2×5 en tamaño real
 * 85.6×54mm, lista para corte).
 */

function CardFace({ name, code, url }: { name: string; code: string; url: string }) {
  return (
    <div
      style={{
        width: '85.6mm',
        height: '54mm',
        background: '#0B1120',
        border: '0.6mm solid #0D9488',
        borderRadius: '3.2mm',
        color: '#F1F5F9',
        display: 'flex',
        flexDirection: 'column',
        padding: '2.6mm 4mm',
        boxSizing: 'border-box',
        overflow: 'hidden',
        flexShrink: 0,
        gap: '1.6mm',
      }}
    >
      <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontWeight: 800, fontSize: '3.4mm', letterSpacing: '0.3mm', color: '#2DD4BF' }}>
          DIMAR<span style={{ color: '#FBBF24' }}>CLUB</span>
        </span>
        <span style={{ fontSize: '2.1mm', color: '#94A3B8' }}>Dima te ayuda a encontrarlo</span>
      </div>
      <div style={{ display: 'flex', width: '100%', flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'space-between', gap: '3mm' }}>
        <img
          src="/images/dima/dima-card.jpg"
          alt="Dima"
          style={{
            height: '100%',
            width: '26mm',
            objectFit: 'cover',
            borderRadius: '1.8mm',
            border: '0.3mm solid #1E293B',
            flexShrink: 0,
          }}
        />
        <div style={{ background: '#FFFFFF', padding: '1.2mm', borderRadius: '1.2mm', lineHeight: 0, flexShrink: 0 }}>
          <QRCode value={url} size={128} style={{ width: '20mm', height: '20mm' }} />
        </div>
      </div>
      <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', fontSize: '2.2mm' }}>
        <span style={{ fontWeight: 600, maxWidth: '55mm', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Regalo de {name}
        </span>
        <span style={{ color: '#2DD4BF', fontWeight: 700, letterSpacing: '0.2mm' }}>{code}</span>
      </div>
    </div>
  )
}

export function AffiliateCardPrintDialog({ name, code }: { name: string; code: string }) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'single' | 'sheet' | null>(null)
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://dimarclub.com'
  const url = `${origin}/?ref=${code}`

  const print = (m: 'single' | 'sheet') => {
    setMode(m)
    setTimeout(() => {
      window.print()
      setTimeout(() => setMode(null), 400)
    }, 80)
  }

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)} disabled={!code}>
        <Printer className="size-3.5 mr-1" /> Tarjeta para imprimir
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Printer className="size-5 text-primary" /> Mi tarjeta Dima
            </DialogTitle>
            <DialogDescription>
              Esta es la tarjeta que Reciclarte imprime con tu QR. Imprímelas en tamaño real (85.6×54 mm) para usarlas mientras llegan tus packs.
            </DialogDescription>
          </DialogHeader>

          <div className="flex justify-center py-2">
            <div style={{ transform: 'scale(1.6)', transformOrigin: 'center' }}>
              <CardFace name={name || 'Afiliado Dimarclub'} code={code || '----'} url={url} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pb-1">
            <Button onClick={() => print('single')}>
              <Printer className="size-4 mr-1.5" /> 1 tarjeta
            </Button>
            <Button variant="outline" onClick={() => print('sheet')}>
              <Layers className="size-4 mr-1.5" /> Hoja de 10
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground -mt-1 pb-2">
            Consejo: usa cartulina o acetato. En “Más ajustes” de tu impresora activa “Gráficos de fondo” para que salga el fondo negro.
          </p>
        </DialogContent>
      </Dialog>

      {/* Área de impresión (solo visible al imprimir) */}
      <div className="dima-print-area" aria-hidden="true">
        {mode === 'single' && (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '20mm' }}>
            <CardFace name={name || 'Afiliado Dimarclub'} code={code || '----'} url={url} />
          </div>
        )}
        {mode === 'sheet' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 85.6mm)', gap: '2mm', justifyContent: 'center', paddingTop: '6mm' }}>
            {Array.from({ length: 10 }).map((_, i) => (
              <CardFace key={i} name={name || 'Afiliado Dimarclub'} code={code || '----'} url={url} />
            ))}
          </div>
        )}
      </div>

      <style>{`
        .dima-print-area { display: none; }
        @media print {
          body * { visibility: hidden !important; }
          .dima-print-area, .dima-print-area * { visibility: visible !important; }
          .dima-print-area { display: block !important; position: fixed; left: 0; top: 0; width: 100%; background: #fff; }
        }
      `}</style>
    </>
  )
}

export function RefLinkCardButtons({ name, code }: { name: string; code: string }) {
  const [copied, setCopied] = useState(false)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          navigator.clipboard.writeText(`${origin}/?ref=${code}`)
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        }}
      >
        {copied ? <X className="size-3.5 mr-1" /> : <Layers className="size-3.5 mr-1" />}
        {copied ? 'Copiado' : 'Copiar enlace'}
      </Button>
      <AffiliateCardPrintDialog name={name} code={code} />
    </div>
  )
}
