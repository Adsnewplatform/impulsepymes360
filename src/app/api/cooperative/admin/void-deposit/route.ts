import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'

/**
 * POST /api/cooperative/admin/void-deposit   body: { transactionId }
 *
 * Anula un APORTE EN DINERO (type DEPOSIT).
 *
 * Política de la cooperativa (dic-2026): los aportes de capital se reciben
 * ÚNICAMENTE en materiales — nunca en dinero (Art. 323 COIP: la captación
 * ilegal aplica a dinero del público; LOEPS permite capital por "bienes o
 * trabajo"). Si por cualquier vía del sistema entra una transacción DEPOSIT,
 * la administración la anula aquí:
 *
 *  - La transacción NO se borra: queda en estado VOID con nota de anulación
 *    (los libros de la cooperativa deben ser trazables para la asamblea).
 *  - El balance y el totalContributed de la cuenta se revierten al valor
 *    previo.
 *
 * Solo anula transacciones DEPOSIT en estado COMPLETED: jamás toca los
 * aportes en materiales (MATERIAL) ni los rendimientos (INTEREST).
 */
export async function POST(req: NextRequest) {
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  const body = await req.json().catch(() => null)
  const transactionId = (body as { transactionId?: string } | null)?.transactionId
  if (!transactionId) {
    return NextResponse.json({ error: 'transactionId requerido' }, { status: 400 })
  }

  const tx = await db.cooperativeTransaction.findUnique({
    where: { id: transactionId },
    include: { account: { select: { id: true, userId: true } } },
  })
  if (!tx) return NextResponse.json({ error: 'Transacción no encontrada' }, { status: 404 })
  if (tx.type !== 'DEPOSIT') {
    return NextResponse.json(
      { error: `Solo se anulan aportes en DINERO (DEPOSIT). Esta transacción es ${tx.type}.` },
      { status: 400 },
    )
  }
  if (tx.status !== 'COMPLETED') {
    return NextResponse.json({ error: `La transacción ya está en estado ${tx.status}` }, { status: 400 })
  }

  const [updatedTx, updatedAccount] = await db.$transaction([
    db.cooperativeTransaction.update({
      where: { id: tx.id },
      data: {
        status: 'VOID',
        description: `${tx.description || 'Aporte de efectivo'} — ANULADO (la cooperativa no recibe dinero; nunca fue recibido)`,
      },
    }),
    db.cooperativeAccount.update({
      where: { id: tx.accountId },
      data: { balance: { decrement: tx.amount }, totalContributed: { decrement: tx.amount } },
    }),
  ])

  return NextResponse.json({
    ok: true,
    transaction: { id: updatedTx.id, status: updatedTx.status, description: updatedTx.description },
    account: { balance: updatedAccount.balance, totalContributed: updatedAccount.totalContributed },
  })
}
