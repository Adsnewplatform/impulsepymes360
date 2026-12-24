import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { ensureRefHitTable } from '@/lib/ensure-refhit'

/**
 * Registra un escaneo de tarjeta Dima (visita con ?ref=CODIGO).
 * Público: lo llama el portal cuando detecta el parámetro ref en la URL.
 * El cliente lo llama 1 vez por sesión y código (dedupe en sessionStorage),
 * así que no hace falta dedupe agresivo en el server.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    const code = typeof body?.code === 'string' ? body.code.trim().slice(0, 64) : ''
    if (!code) return NextResponse.json({ error: 'code requerido' }, { status: 400 })

    // La tabla debe existir (deploy de Vercel no corre migraciones)
    await ensureRefHitTable()

    // Solo registrar si el código existe (evita ruido de bots con códigos inventados)
    const owner = await db.user.findFirst({
      where: { affiliateCode: code },
      select: { id: true },
    })
    if (!owner) return NextResponse.json({ ok: false }, { status: 200 })

    await db.refHit.create({ data: { code } })
    return NextResponse.json({ ok: true }, { status: 201 })
  } catch (err) {
    console.error('[ref/hit]', err)
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
