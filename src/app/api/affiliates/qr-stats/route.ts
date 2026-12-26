import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/security/auth'
import { ensureRefHitTable } from '@/lib/ensure-refhit'

/**
 * Estadísticas del QR del afiliado autenticado:
 *  - hits: escaneos registrados de su tarjeta (visitas con ?ref=SU_CODIGO)
 *  - referrals: personas en su red directa (nivel 1)
 *  - network: personas en toda su red (3 niveles)
 */
export async function GET() {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth

  // La tabla debe existir (deploy de Vercel no corre migraciones)
  try {
    await ensureRefHitTable()
  } catch (e) {
    console.error('[qr-stats] ensure table:', e)
    return NextResponse.json({ hits: 0, referrals: 0, network: 0 })
  }

  const me = await db.user.findUnique({
    where: { id: auth.id },
    select: { affiliateCode: true },
  })
  const code = me?.affiliateCode
  if (!code) return NextResponse.json({ hits: 0, referrals: 0, network: 0 })

  const [hits, referrals, l2, l3] = await Promise.all([
    db.refHit.count({ where: { code } }),
    db.user.count({ where: { sponsorId: auth.id } }),
    db.user.count({ where: { sponsor: { sponsorId: auth.id } } }),
    db.user.count({ where: { sponsor: { sponsor: { sponsorId: auth.id } } } }),
  ])

  return NextResponse.json({ hits, referrals, network: referrals + l2 + l3 })
}
