// Cliente PayPhone (Ecuador) — Botón de pago web v2.
//
// Para ACTIVAR el cobro automático, configurar en Vercel las variables:
//   PAYPHONE_TOKEN     → token del panel de negocio de PayPhone (app PayPhone Business)
//   PAYPHONE_PHONE     → teléfono comercial registrado en PayPhone (sin +593, ej: 0992689844)
//   PAYPHONE_STORE_ID  → (opcional) id de tienda del panel
//   PAYPHONE_MODE      → 'live' (default) | 'stg' (sandbox de pruebas)
//
// Flujo: prepare → redirigir al payUrl → PayPhone devuelve a responseUrl
// (/?pago=payphone&order=...) → confirmamos consultando la transacción.
//
// Mientras no haya credenciales, payphoneConfigured() = false y el sitio usa
// el modo cobro por transferencia con comprobante (validado desde Admin → Cobros).

const HOSTS = {
  live: 'https://pay.payphonetodoesposible.com',
  stg: 'https://stg.payphonetodoesposible.com',
}

export function payphoneConfigured(): boolean {
  return !!(process.env.PAYPHONE_TOKEN && process.env.PAYPHONE_PHONE)
}

function host(): string {
  return process.env.PAYPHONE_MODE === 'stg' ? HOSTS.stg : HOSTS.live
}

function authHeaders(): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.PAYPHONE_TOKEN}`,
    'Content-Type': 'application/json',
  }
}

/**
 * Crea una intención de pago en PayPhone y devuelve la URL para redirigir al
 * cliente. amountUsd en dólares (ej: 5.0). siteUrl se usa para responseUrl.
 */
export async function preparePayPhonePayment(params: {
  amountUsd: number
  orderId: string
  orderNumber: string
  siteUrl: string
  email?: string
}): Promise<{ payUrl: string; clientTransactionId: string }> {
  const { amountUsd, orderId, orderNumber, siteUrl, email } = params
  const cents = Math.round(amountUsd * 100)
  const clientTransactionId = `${orderNumber}-${Date.now()}`

  const body: Record<string, unknown> = {
    amount: cents,
    amountWithoutTax: cents,
    currency: 'USD',
    reference: orderId,
    clientTransactionId,
    responseUrl: `${siteUrl}/?pago=payphone&order=${encodeURIComponent(orderId)}`,
    cancellationUrl: `${siteUrl}/?pago=cancelado&order=${encodeURIComponent(orderId)}`,
  }
  if (process.env.PAYPHONE_PHONE) body.phone = process.env.PAYPHONE_PHONE
  if (process.env.PAYPHONE_STORE_ID) body.storeId = process.env.PAYPHONE_STORE_ID
  if (email) body.email = email

  const res = await fetch(`${host()}/api/button/v2/Prepare`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  })

  const raw = await res.text()
  let json: any = null
  try {
    json = JSON.parse(raw)
  } catch {
    // respuesta no-JSON → error genérico con el texto para debug
  }

  if (!res.ok) {
    throw new Error(
      `PayPhone Prepare rechazó la petición (${res.status}): ${raw?.slice(0, 300) || 'sin detalle'}`
    )
  }

  // PayPhone puede responder { data: { url } } o { url } según versión de la API
  const payUrl: string | undefined = json?.data?.url || json?.url || json?.link || json?.data?.link
  if (!payUrl) {
    throw new Error(
      `PayPhone no devolvió url de pago: ${JSON.stringify(json)?.slice(0, 300) || raw?.slice(0, 300)}`
    )
  }

  return { payUrl, clientTransactionId }
}

/**
 * Consulta el estado real de una transacción PayPhone.
 * Devuelve approved=true cuando el estado es "Approved".
 */
export async function getPayPhoneTransaction(
  clientTransactionId: string
): Promise<{ approved: boolean; status: string; raw: unknown }> {
  const res = await fetch(
    `${host()}/api/v2/transactions/${encodeURIComponent(clientTransactionId)}`,
    { headers: authHeaders() }
  )
  const raw = await res.text()
  let json: any = null
  try {
    json = JSON.parse(raw)
  } catch {}

  if (!res.ok) {
    throw new Error(
      `PayPhone no devolvió la transacción (${res.status}): ${raw?.slice(0, 300) || 'sin detalle'}`
    )
  }

  const status: string = String(json?.transactionStatus || json?.status || json?.data?.transactionStatus || 'UNKNOWN')
  const approved = status.toLowerCase() === 'approved'
  return { approved, status, raw: json ?? raw }
}
