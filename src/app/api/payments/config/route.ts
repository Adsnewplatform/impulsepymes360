import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { payphoneConfigured } from '@/lib/services/payphone'
import { DEFAULT_MANUAL_INSTRUCTIONS, PAYMENT_INSTRUCTIONS_KEY } from '@/lib/services/payment-config'

// GET /api/payments/config — configuración pública de cobros para el checkout.
// payphoneEnabled = true solo cuando las credenciales existen en el entorno.
export async function GET() {
  let manualInstructions = DEFAULT_MANUAL_INSTRUCTIONS
  try {
    const setting = await db.siteSettings.findUnique({ where: { key: PAYMENT_INSTRUCTIONS_KEY } })
    if (setting?.value) manualInstructions = setting.value
  } catch {
    // si la tabla aún no está lista, usamos el texto por defecto
  }
  return NextResponse.json({
    payphoneEnabled: payphoneConfigured(),
    manualInstructions,
  })
}
