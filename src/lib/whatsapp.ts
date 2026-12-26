// Enlaces de WhatsApp con números ecuatorianos.
//
// wa.me exige el número en formato internacional SIN el cero inicial:
//   096 741 5995  ->  wa.me/0967415995   (ROTO: WhatsApp no encuentra al
//                         contacto y sugiere SMS)
//   096 741 5995  ->  wa.me/593967415995 (CORRECTO)
//
// Todo botón de WhatsApp de la app debe pasar por aquí. Si el número guardado
// no se puede normalizar, devolvemos null y la UI oculta el botón en vez de
// abrir un chat roto.

/**
 * Normaliza un número (Ecuador por defecto) a formato internacional wa.me:
 * - '0967415995'            -> '593967415995'  (local con 0)
 * - '967415995'             -> '593967415995'  (local sin 0)
 * - '+593 99 268 9844'      -> '593992689844'  (ya internacional)
 * - '00593992689844'        -> '593992689844'
 * Devuelve null si no se puede formar un número razonable.
 */
export function waNumber(raw?: string | null): string | null {
  if (!raw) return null
  let d = String(raw).replace(/\D/g, '')
  if (!d) return null
  if (d.startsWith('00')) d = d.replace(/^00+/, '')
  // Ya trae código de país (593 + 9 a 10 dígitos).
  if (d.startsWith('593') && (d.length === 11 || d.length === 12)) return d
  // Quita el 0 nacional (0967415995 -> 967415995).
  if (d.startsWith('0')) d = d.slice(1)
  d = `593${d}`
  // 593 + móvil (9 dígitos) = 12; 593 + fijo (8 dígitos) = 11.
  return d.length === 11 || d.length === 12 ? d : null
}

/**
 * Construye el enlace https://wa.me/<numero> con texto opcional prellenado.
 * Devuelve null si el número no es utilizable.
 */
export function waLink(raw?: string | null, text?: string): string | null {
  const n = waNumber(raw)
  if (!n) return null
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
