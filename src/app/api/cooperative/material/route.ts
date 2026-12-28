import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession } from '@/lib/security/auth'

/**
 * Aporte de materiales reciclados -> se convierte en capital según la
 * valorización del día (precio unitario del material en MaterialPrice).
 *
 * POLÍTICA: la cooperativa solo recibe aportes EN MATERIALES, nunca en dinero.
 * - El socio registra su aporte desde su sesión.
 * - El ADMIN puede registrar la recepción en bodega a nombre de un socio
 *   enviando `socioEmail` (o `userId`) en el body.
 *
 * Cada aporte devuelve un FOLIO de ticket (MAT-XXXXXX) para imprimir el
 * comprobante firmado en bodega.
 */
export async function POST(req: NextRequest) {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth
  const session = auth as { id: string; role: string }
  const isAdmin = session.role === 'ADMIN' || session.role === 'SADMIN'

  const body = await req.json()
  const { materialType, quantity, socioEmail, userId: targetUserId } = body as {
    materialType: string
    quantity: number
    socioEmail?: string
    userId?: string
  }

  if (!materialType || !quantity || quantity <= 0) {
    return NextResponse.json({ error: 'Material y cantidad requeridos' }, { status: 400 })
  }

  // Resolver a quién se le acredita el aporte
  let ownerUserId = session.id
  if (socioEmail) {
    if (!isAdmin) {
      return NextResponse.json({ error: 'Solo la administración puede registrar aportes de otros socios' }, { status: 403 })
    }
    const socio = await db.user.findUnique({
      where: { email: socioEmail.trim().toLowerCase() },
      select: { id: true, name: true },
    })
    if (!socio) return NextResponse.json({ error: `Socio no encontrado: ${socioEmail}` }, { status: 400 })
    ownerUserId = socio.id
  } else if (targetUserId && isAdmin && targetUserId !== session.id) {
    ownerUserId = targetUserId
  }

  const price = await db.materialPrice.findUnique({ where: { materialType } })
  if (!price) return NextResponse.json({ error: 'Material no válido' }, { status: 400 })

  const totalAmount = +(price.unitPrice * quantity).toFixed(2)
  const receivedByAdmin = ownerUserId !== session.id

  let account = await db.cooperativeAccount.findUnique({ where: { userId: ownerUserId } })
  if (!account) account = await db.cooperativeAccount.create({ data: { userId: ownerUserId } })

  const [updatedAccount, tx] = await db.$transaction([
    db.cooperativeAccount.update({
      where: { userId: ownerUserId },
      data: { balance: { increment: totalAmount }, totalContributed: { increment: totalAmount } },
    }),
    db.cooperativeTransaction.create({
      data: {
        accountId: account.id,
        type: 'MATERIAL',
        amount: totalAmount,
        description: `${receivedByAdmin ? 'Recepción en bodega: ' : ''}${quantity} ${price.unit}(s) de ${price.name} a $${price.unitPrice}/${price.unit}`,
        materialType,
        materialQuantity: quantity,
        materialUnitPrice: price.unitPrice,
        status: 'COMPLETED',
      },
    }),
  ])

  // Inventario de bodega: crear la fila si aún no existe (updateMany no crea filas)
  const inv = await db.materialInventory.findFirst({ where: { materialType } })
  if (inv) {
    await db.materialInventory.update({ where: { id: inv.id }, data: { quantity: { increment: quantity } } })
  } else {
    await db.materialInventory.create({ data: { materialType, quantity, unit: price.unit } })
  }

  // Folio del ticket de ingreso (mismo cálculo en cliente para reimprimir)
  const folio = `MAT-${tx.id.slice(-6).toUpperCase()}`

  return NextResponse.json({ account: updatedAccount, transaction: tx, materialValue: totalAmount, folio }, { status: 201 })
}

// Precios por defecto (referencia chatarra Ecuador; la admin los ajusta desde el panel Admin)
const DEFAULT_PRICES = [
  { materialType: 'COPPER', name: 'Cobre', unitPrice: 4.45, unit: 'libra' },
  { materialType: 'ALUMINUM', name: 'Aluminio', unitPrice: 0.5, unit: 'libra' },
  { materialType: 'BOTTLE_SMALL', name: 'Botella pequeña', unitPrice: 0.05, unit: 'unidad' },
  { materialType: 'BOTTLE_LARGE', name: 'Botella 1L', unitPrice: 0.1, unit: 'unidad' },
]

// Listar precios de materiales (público). Si la tabla está vacía, sembrar los
// precios por defecto UNA sola vez (idempotente, patrón ensureDimaCardPacks).
export async function GET() {
  let prices = await db.materialPrice.findMany({ where: { active: true }, orderBy: { name: 'asc' } })
  if (prices.length === 0) {
    try {
      await db.materialPrice.createMany({ data: DEFAULT_PRICES })
    } catch (seedErr) {
      console.error('[cooperative/material] seed precios:', seedErr)
    }
    prices = await db.materialPrice.findMany({ where: { active: true }, orderBy: { name: 'asc' } })
  }
  return NextResponse.json(prices)
}
