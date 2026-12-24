'use client'

import { useEffect, useState } from 'react'
import {
  ShoppingCart,
  Trash2,
  Minus,
  Plus,
  Loader2,
  Lock,
  Info,
  ArrowLeft,
  Upload,
  CheckCircle2,
  Smartphone,
  Landmark,
  CreditCard,
  Clock,
} from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
  SheetDescription,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAppStore } from '@/lib/store'
import type { CartLine } from '@/lib/types'

interface CartLineProps {
  line: CartLine
  onUpdateQty: (productId: string, qty: number) => void
  onRemove: (productId: string) => void
}

function CartLineRow({ line, onUpdateQty, onRemove }: CartLineProps) {
  return (
    <div className="flex gap-3 p-2 rounded-lg border bg-card">
      <img
        src={line.imageUrl || `https://picsum.photos/seed/${line.productId}/80`}
        alt={line.name}
        className="size-16 rounded-md object-cover bg-muted shrink-0"
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium line-clamp-2 leading-tight">{line.name}</p>
        <p className="text-sm text-primary font-bold mt-0.5">
          ${line.price.toFixed(2)}
        </p>
        <div className="flex items-center gap-1.5 mt-1.5">
          <Button
            size="icon"
            variant="outline"
            className="size-6"
            onClick={() => onUpdateQty(line.productId, line.quantity - 1)}
            aria-label="Disminuir cantidad"
          >
            <Minus className="size-3" />
          </Button>
          <span className="text-sm font-medium w-7 text-center tabular-nums">
            {line.quantity}
          </span>
          <Button
            size="icon"
            variant="outline"
            className="size-6"
            onClick={() => onUpdateQty(line.productId, line.quantity + 1)}
            aria-label="Aumentar cantidad"
          >
            <Plus className="size-3" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-6 ml-auto text-muted-foreground hover:text-destructive"
            onClick={() => onRemove(line.productId)}
            aria-label="Eliminar del carrito"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}

type CheckoutView = 'cart' | 'choose' | 'transfer' | 'done'

export function CartDrawer() {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<CheckoutView>('cart')
  const [payphoneEnabled, setPayphoneEnabled] = useState<boolean | null>(null)
  const [manualInstructions, setManualInstructions] = useState('')
  const [payerName, setPayerName] = useState('')
  const [reference, setReference] = useState('')
  const [receiptUrl, setReceiptUrl] = useState('')
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [payphoneStarting, setPayphoneStarting] = useState(false)
  const [doneInfo, setDoneInfo] = useState<{ orderNumber: string; amount: number } | null>(null)

  const cart = useAppStore((s) => s.cart)
  const updateQty = useAppStore((s) => s.updateQty)
  const removeFromCart = useAppStore((s) => s.removeFromCart)
  const clearCart = useAppStore((s) => s.clearCart)
  const currentUser = useAppStore((s) => s.currentUser)
  const toast = useAppStore((s) => s.toast)

  useEffect(() => {
    const handler = () => setOpen(true)
    window.addEventListener('dimar-open-cart', handler)
    return () => window.removeEventListener('dimar-open-cart', handler)
  }, [])

  // Configuración pública de cobros (PayPhone activo + instrucciones de transferencia)
  useEffect(() => {
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.payphoneEnabled !== undefined) setPayphoneEnabled(!!d.payphoneEnabled)
        if (d?.manualInstructions) setManualInstructions(d.manualInstructions)
      })
      .catch(() => setPayphoneEnabled(false))
  }, [])

  const subtotal = cart.reduce((s, l) => s + l.price * l.quantity, 0)
  const itemCount = cart.reduce((s, l) => s + l.quantity, 0)
  const affiliateCommission = +(subtotal * 0.03).toFixed(2)

  // Comprime la imagen del comprobante en el cliente (canvas, máx 1200px, JPEG 0.75)
  const compressReceipt = (file: File): Promise<File> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        const img = new Image()
        img.onload = () => {
          const maxW = 1200
          const scale = Math.min(1, maxW / img.width)
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(img.width * scale)
          canvas.height = Math.round(img.height * scale)
          const ctx = canvas.getContext('2d')
          if (!ctx) return resolve(file)
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
          canvas.toBlob(
            (blob) => {
              if (!blob || blob.size >= file.size) return resolve(file)
              resolve(new File([blob], 'comprobante.jpg', { type: 'image/jpeg' }))
            },
            'image/jpeg',
            0.75
          )
        }
        img.onerror = () => resolve(file)
        img.src = reader.result as string
      }
      reader.onerror = () => reject(new Error('No se pudo leer el archivo'))
      reader.readAsDataURL(file)
    })

  const handleUploadReceipt = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast('Sube una imagen del comprobante', 'error')
      return
    }
    setUploading(true)
    try {
      const compressed = await compressReceipt(file)
      const fd = new FormData()
      fd.append('file', compressed)
      const res = await fetch('/api/upload', { method: 'POST', body: fd })
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Error al subir')
      setReceiptUrl(d.url)
      toast('Comprobante adjuntado', 'success')
    } catch (e: any) {
      toast(e?.message || 'Error al subir el comprobante', 'error')
    } finally {
      setUploading(false)
    }
  }

  const startTransferCheckout = async () => {
    if (!reference && !receiptUrl) {
      toast('Escribe el número de referencia o adjunta el comprobante', 'error')
      return
    }
    setSubmitting(true)
    try {
      // 1. Crear la orden (TRANSFER)
      const intentRes = await fetch('/api/payments/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          shippingAddress: currentUser?.city || 'Guayaquil',
          city: currentUser?.city || 'Guayaquil',
          method: 'TRANSFER',
        }),
      })
      const intent = await intentRes.json()
      if (!intentRes.ok) throw new Error(intent?.error || 'Error al crear el pedido')

      // 2. Registrar el comprobante
      const manualRes = await fetch('/api/payments/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: intent.orderId,
          reference: reference || undefined,
          payerName: payerName || currentUser?.name || undefined,
          receiptUrl: receiptUrl || undefined,
        }),
      })
      const manual = await manualRes.json()
      if (!manualRes.ok) throw new Error(manual?.error || 'Error al enviar el comprobante')

      clearCart()
      setDoneInfo({ orderNumber: manual.orderNumber || intent.orderNumber, amount: intent.amount || subtotal })
      setView('done')
    } catch (e: any) {
      toast(e?.message || 'Error al registrar el pago', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const startPayPhoneCheckout = async () => {
    setPayphoneStarting(true)
    try {
      const intentRes = await fetch('/api/payments/intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          shippingAddress: currentUser?.city || 'Guayaquil',
          city: currentUser?.city || 'Guayaquil',
          method: 'PAYPHONE',
        }),
      })
      const intent = await intentRes.json()
      if (!intentRes.ok) throw new Error(intent?.error || 'Error al iniciar el pago')
      if (!intent.payUrl) throw new Error('PayPhone no devolvió el enlace de pago')
      // Redirigir a la pasarela; el retorno lo maneja page.tsx (?pago=payphone)
      window.location.href = intent.payUrl
    } catch (e: any) {
      toast(e?.message || 'Error al iniciar el pago con PayPhone', 'error')
      setPayphoneStarting(false)
    }
  }

  const handleOpenChange = (v: boolean) => {
    setOpen(v)
    if (!v) {
      setView('cart')
      setReference('')
      setPayerName('')
      setReceiptUrl('')
    }
  }

  const goCheckout = () => {
    if (cart.length === 0) return
    if (!currentUser) {
      toast('Inicia sesión para comprar', 'info')
      setOpen(false)
      window.dispatchEvent(new CustomEvent('dimar-open-login'))
      return
    }
    setView('choose')
  }

  const summary = (
    <div className="space-y-1.5 text-sm">
      <div className="flex justify-between">
        <span className="text-muted-foreground">Subtotal</span>
        <span className="font-semibold tabular-nums">${subtotal.toFixed(2)}</span>
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Comisión para afiliado (3%)</span>
        <span className="tabular-nums">${affiliateCommission.toFixed(2)}</span>
      </div>
      <div className="flex justify-between text-xs text-muted-foreground pt-1 border-t">
        <span>Total</span>
        <span className="tabular-nums">${subtotal.toFixed(2)}</span>
      </div>
    </div>
  )

  return (
    <>
      {/* Floating action button — opens the cart */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-40 size-14 rounded-full bg-primary text-primary-foreground shadow-lg hover:scale-105 active:scale-95 transition flex items-center justify-center"
        aria-label="Abrir carrito de compras"
      >
        <ShoppingCart className="size-6" />
        {itemCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-6 h-6 px-1 rounded-full bg-accent text-accent-foreground text-xs font-bold flex items-center justify-center border-2 border-background">
            {itemCount > 9 ? '9+' : itemCount}
          </span>
        )}
      </button>

      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md p-0 gap-0 flex flex-col"
        >
          <SheetHeader className="border-b p-4">
            <SheetTitle className="flex items-center gap-2">
              {view !== 'cart' && view !== 'done' && (
                <button
                  onClick={() => setView(view === 'transfer' ? 'choose' : 'cart')}
                  className="p-1 rounded-md hover:bg-accent transition"
                  aria-label="Volver"
                >
                  <ArrowLeft className="size-4" />
                </button>
              )}
              <ShoppingCart className="size-5 text-primary" />
              {view === 'choose' && 'Elige cómo pagar'}
              {view === 'transfer' && 'Cobro por transferencia'}
              {view === 'done' ? '¡Pago registrado!' : view === 'cart' && 'Tu carrito'}
              {itemCount > 0 && view === 'cart' && (
                <span className="text-sm font-normal text-muted-foreground">
                  · {itemCount} {itemCount === 1 ? 'artículo' : 'artículos'}
                </span>
              )}
            </SheetTitle>
            <SheetDescription className="sr-only">
              {view === 'cart'
                ? 'Revisa los productos antes de finalizar la compra'
                : view === 'choose'
                ? 'Elige el método de pago para tu pedido'
                : view === 'transfer'
                ? 'Registra tu comprobante de transferencia'
                : 'Estado del pago'}
            </SheetDescription>
          </SheetHeader>

          {view === 'done' ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="size-16 rounded-full bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center mb-4">
                <CheckCircle2 className="size-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="font-bold text-lg">Comprobante enviado</p>
              <p className="text-sm text-muted-foreground mt-2 max-w-[280px]">
                Tu pedido <span className="font-semibold text-foreground">{doneInfo?.orderNumber}</span> por
                <span className="font-semibold text-foreground"> ${doneInfo?.amount?.toFixed(2)}</span> quedó registrado.
                Lo validamos en minutos y te avisamos por notificación.
              </p>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-3">
                <Clock className="size-3.5" /> Validación en minutos
              </div>
              <Button className="mt-6" onClick={() => { setOpen(false); setView('cart') }}>
                Seguir comprando
              </Button>
            </div>
          ) : (
            <>
              {cart.length === 0 ? (
                <div className="flex-1 flex items-center justify-center p-8 text-center text-muted-foreground">
                  <div>
                    <ShoppingCart className="size-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">Tu carrito está vacío</p>
                    <p className="text-xs mt-1">
                      Agrega productos desde el catálogo para continuar
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto scroll-thin px-4 py-3 space-y-2.5">
                  {view === 'cart' && (
                    <>
                      {cart.map((line) => (
                        <CartLineRow
                          key={line.productId}
                          line={line}
                          onUpdateQty={updateQty}
                          onRemove={removeFromCart}
                        />
                      ))}
                      <button
                        onClick={() => clearCart()}
                        className="text-xs text-muted-foreground hover:text-destructive transition mt-2"
                      >
                        Vaciar carrito
                      </button>
                    </>
                  )}

                  {view === 'choose' && (
                    <div className="space-y-3 pt-1">
                      {/* PayPhone (cobro automático) */}
                      <button
                        onClick={payphoneEnabled ? startPayPhoneCheckout : undefined}
                        disabled={!payphoneEnabled || payphoneStarting}
                        className={`w-full text-left rounded-xl border p-4 transition ${
                          payphoneEnabled
                            ? 'border-primary/40 bg-primary/5 hover:border-primary hover:bg-primary/10 cursor-pointer'
                            : 'border-border bg-muted/40 opacity-70 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="size-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center shrink-0">
                            {payphoneStarting ? (
                              <Loader2 className="size-5 text-emerald-600 dark:text-emerald-400 animate-spin" />
                            ) : (
                              <Smartphone className="size-5 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm flex items-center gap-2">
                              Pagar online con PayPhone
                              {!payphoneEnabled && (
                                <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/30 px-1.5 py-0.5 rounded">
                                  Pronto
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {payphoneEnabled
                                ? 'Tarjeta o app PayPhone. Confirmación automática al terminar el pago.'
                                : 'Se activa con las credenciales de negocio de PayPhone. Mientras tanto usa transferencia.'}
                            </p>
                          </div>
                        </div>
                      </button>

                      {/* Transferencia (comprobante + validación) */}
                      <button
                        onClick={() => setView('transfer')}
                        className="w-full text-left rounded-xl border border-primary/40 bg-primary/5 hover:border-primary hover:bg-primary/10 transition p-4 cursor-pointer"
                      >
                        <div className="flex items-start gap-3">
                          <div className="size-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                            <Landmark className="size-5 text-primary" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm">Transferencia o app PayPhone</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              Deposita o transfiere, sube tu comprobante y validamos en minutos.
                            </p>
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground pt-1">
                        <Info className="size-3" />
                        Comisiones N0-N3 distribuidas automáticamente al confirmar el pago
                      </div>
                    </div>
                  )}

                  {view === 'transfer' && (
                    <div className="space-y-4 pt-1">
                      <div className="rounded-lg border bg-muted/30 p-3 text-xs whitespace-pre-line leading-relaxed">
                        {manualInstructions || 'Cargando instrucciones…'}
                      </div>

                      <div className="space-y-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="payer-name" className="text-xs">Nombre del pagador</Label>
                          <Input
                            id="payer-name"
                            value={payerName}
                            onChange={(e) => setPayerName(e.target.value)}
                            placeholder={currentUser?.name || 'Tu nombre'}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="payment-reference" className="text-xs">Número de referencia de la transferencia</Label>
                          <Input
                            id="payment-reference"
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                            placeholder="Ej: 0012345678"
                            inputMode="numeric"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="receipt-upload" className="text-xs">Comprobante (foto o captura)</Label>
                          <label
                            htmlFor="receipt-upload"
                            className="flex items-center gap-2 rounded-md border border-dashed border-input p-3 text-xs text-muted-foreground hover:border-primary hover:text-foreground transition cursor-pointer"
                          >
                            {uploading ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Upload className="size-4" />
                            )}
                            {receiptUrl ? 'Comprobante adjuntado — toca para cambiarlo' : 'Toca para adjuntar imagen'}
                          </label>
                          <input
                            id="receipt-upload"
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              if (f) handleUploadReceipt(f)
                              e.currentTarget.value = ''
                            }}
                          />
                          {receiptUrl && (
                            <img
                              src={receiptUrl}
                              alt="Comprobante adjuntado"
                              className="mt-1 max-h-40 rounded-md border object-contain"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {cart.length > 0 && (
                <SheetFooter className="border-t p-4 gap-3">
                  {view === 'cart' && (
                    <>
                      {summary}
                      <Button onClick={goCheckout} className="w-full" size="lg">
                        <Lock className="size-4" /> Finalizar compra · ${subtotal.toFixed(2)}
                      </Button>
                      <p className="text-[10px] text-center text-muted-foreground flex items-center justify-center gap-1.5">
                        <CreditCard className="size-3" /> PayPhone y transferencia — comisiones de red automáticas
                      </p>
                    </>
                  )}

                  {view === 'choose' && (
                    <p className="text-xs text-muted-foreground text-center">
                      Total a pagar: <span className="font-bold text-foreground">${subtotal.toFixed(2)}</span>
                    </p>
                  )}

                  {view === 'transfer' && (
                    <>
                      {summary}
                      <Button
                        onClick={startTransferCheckout}
                        disabled={submitting || uploading}
                        className="w-full"
                        size="lg"
                      >
                        {submitting ? (
                          <>
                            <Loader2 className="size-4 animate-spin" /> Enviando comprobante…
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="size-4" /> Enviar comprobante · ${subtotal.toFixed(2)}
                          </>
                        )}
                      </Button>
                      <p className="text-[10px] text-center text-muted-foreground">
                        Al enviar, tu pedido queda en validación. No se confirma hasta revisar tu comprobante.
                      </p>
                    </>
                  )}
                </SheetFooter>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
