import { NextRequest, NextResponse } from 'next/server'
import { requireSession } from '@/lib/security/auth'

/**
 * POLÍTICA DE LA COOPERATIVA (decisión de la administración, dic. 2026):
 * Los aportes de capital se reciben ÚNICAMENTE EN MATERIALES
 * (botellas, aluminio, cobre). NUNCA en dinero.
 *
 * Razón legal: la captación ilegal de dinero (Art. 323 COIP) aplica a la
 * intermediación financiera que capta DINERO del público. Los aportes en
 * especie son aportes de ley para cooperativas (LOEPS: el capital social está
 * constituido por aportaciones "en numerario, bienes o trabajo") y la
 * cooperativa solo acepta la vía de bienes.
 *
 * La ruta se conserva para documentar la política y responder con un mensaje
 * claro en lugar de un 404.
 */
export async function POST(_req: NextRequest) {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth

  return NextResponse.json(
    {
      error:
        'La cooperativa recibe aportes únicamente en MATERIALES (botellas, aluminio, cobre). No se aceptan aportes en dinero. Usa la pestaña Materiales.',
      policy: 'MATERIALS_ONLY',
    },
    { status: 403 },
  )
}
