import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

const MIN_DAYS_BETWEEN = 25

/**
 * Aplica el rendimiento MENSUAL COMPUESTO a todos los socios activos.
 *
 * Tasa: la prometida por la cooperativa = 5% mensual (campo interestRate de la
 * cuenta, por defecto 5). El interés se SUMA al balance, así que el siguiente
 * periodo se calcula sobre el nuevo saldo: eso es interés compuesto.
 *
 * Válvula de seguridad (decisión de la administración): el admin puede pasar
 * ratePct MÁS BAJO para cubrir un mes débil (nunca más alto que lo prometido).
 * Nunca se aplica dos veces en el mismo periodo (guard de 25 días).
 */
export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  let bodyRatePct: number | null = null
  try {
    const body = await req.json()
    if (body?.ratePct != null) bodyRatePct = Number(body.ratePct)
  } catch {
    // body opcional
  }
  if (bodyRatePct != null && (!Number.isFinite(bodyRatePct) || bodyRatePct < 0)) {
    return NextResponse.json({ error: 'ratePct inválido' }, { status: 400 })
  }

  const since = new Date(Date.now() - MIN_DAYS_BETWEEN * 86400000)
  const accounts = await db.cooperativeAccount.findMany({ where: { status: 'ACTIVE', balance: { gt: 0 } } })
  let totalInterest = 0
  let processed = 0

  for (const account of accounts) {
    const promisedPct = account.interestRate > 0 ? account.interestRate : 5
    const pct = bodyRatePct != null && bodyRatePct > 0 ? Math.min(bodyRatePct, promisedPct) : promisedPct
    const rate = pct / 100

    const interestAmount = +(account.balance * rate).toFixed(2)
    if (interestAmount <= 0) continue

    const recent = await db.cooperativeTransaction.findFirst({ where: { accountId: account.id, type: 'INTEREST', createdAt: { gte: since } }, select: { id: true } })
    if (recent) continue

    await db.$transaction([
      db.cooperativeAccount.update({
        where: { id: account.id },
        data: { balance: { increment: interestAmount }, totalEarned: { increment: interestAmount } },
      }),
      db.cooperativeTransaction.create({
        data: { accountId: account.id, type: 'INTEREST', amount: interestAmount, description: `Rendimiento mensual ${pct.toFixed(2)}% sobre $${account.balance.toFixed(2)} (interés compuesto)`, status: 'COMPLETED' },
      }),
    ])

    totalInterest += interestAmount
    processed++

    if (db.notification) {
      await db.notification.create({ data: { userId: account.userId, type: 'COMMISSION_EARNED', title: `Rendimiento: $${interestAmount.toFixed(2)}`, message: `Tu capital en materiales recibió el ${pct.toFixed(2)}% mensual compuesto de la cooperativa.`, link: '/?module=cooperativa' } }).catch(() => {})
    }
  }

  const rateInfo = bodyRatePct != null && bodyRatePct > 0 ? ` (tasa aplicada: ${bodyRatePct.toFixed(2)}%)` : ' (tasa prometida: 5%)'
  return NextResponse.json({ success: true, processed, totalInterest: +totalInterest.toFixed(2), message: `Rendimiento aplicado a ${processed} socio(s). Total: $${totalInterest.toFixed(2)}${rateInfo}` })
}
