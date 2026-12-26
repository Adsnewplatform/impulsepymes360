import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireRole } from '@/lib/security/auth'
import { ensureTeamColumns } from '@/lib/ensure-team-columns'

// ---------- helpers compartidos ----------

interface NetworkStats {
  networkSize: number
  salesCount: number
  salesTotal: number
  commissions: number
}

/**
 * Stats de una red de 3 niveles a partir de un usuario raíz.
 * Cuenta al propio raíz + referidos hasta nivel 3 (vía sponsorId):
 * - ventas: pedidos de todos los miembros de la red
 * - comisiones: comisiones ganadas por todos los miembros de la red
 */
async function networkStats(rootId: string): Promise<NetworkStats> {
  const seen = new Set<string>([rootId])
  let frontier = [rootId]

  let salesCount = 0
  let salesTotal = 0
  let commissions = 0

  // Nivel 0: el propio usuario
  const [rootOrders, rootComms] = await Promise.all([
    db.order.aggregate({ where: { userId: rootId }, _count: true, _sum: { total: true } }),
    db.commission.aggregate({ where: { userId: rootId }, _sum: { amount: true } }),
  ])
  salesCount += rootOrders._count
  salesTotal += rootOrders._sum.total ?? 0
  commissions += rootComms._sum.amount ?? 0

  // Niveles 1 → 3
  for (let level = 1; level <= 3; level++) {
    if (frontier.length === 0) break
    const next = await db.user.findMany({
      where: { sponsorId: { in: frontier } },
      select: { id: true },
    })
    const ids = next.map((u) => u.id).filter((id) => !seen.has(id))
    if (ids.length === 0) break
    ids.forEach((id) => seen.add(id))

    const [orders, comms] = await Promise.all([
      db.order.aggregate({ where: { userId: { in: ids } }, _count: true, _sum: { total: true } }),
      db.commission.aggregate({ where: { userId: { in: ids } }, _sum: { amount: true } }),
    ])
    salesCount += orders._count
    salesTotal += orders._sum.total ?? 0
    commissions += comms._sum.amount ?? 0
    frontier = ids
  }

  return {
    networkSize: seen.size,
    salesCount,
    salesTotal: +salesTotal.toFixed(2),
    commissions: +commissions.toFixed(2),
  }
}

// ---------- GET /api/team ----------

export async function GET() {
  await ensureTeamColumns()
  const auth = await requireRole('ADMIN', 'SOPER')
  if (auth instanceof NextResponse) return auth

  const me = await db.user.findUnique({ where: { id: auth.id } })
  if (!me) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })

  if (me.role === 'ADMIN' || me.role === 'SADMIN') {
    // ----- Vista del admin de proyecto -----
    const team = await db.user.findMany({
      where: { adminId: me.id },
      select: { id: true, name: true, email: true, phone: true, city: true, role: true, affiliateCode: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })

    const myStats = await networkStats(me.id)

    const members = await Promise.all(
      team.map(async (m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
        stats: await networkStats(m.id),
      })),
    )

    // Agregados del equipo (miembros + sus redes). La red propia del admin
    // va aparte para no inflar los números del equipo.
    const teamNetworkUsers = members.reduce((s, m) => s + m.stats.networkSize, 0)
    const teamSalesCount = members.reduce((s, m) => s + m.stats.salesCount, 0)
    const teamSalesTotal = members.reduce((s, m) => s + m.stats.salesTotal, 0)
    const teamCommissions = members.reduce((s, m) => s + m.stats.commissions, 0)

    return NextResponse.json({
      view: 'ADMIN' as const,
      projectName: me.projectName,
      affiliateCode: me.affiliateCode,
      myStats,
      stats: {
        members: members.length,
        networkUsers: teamNetworkUsers,
        salesCount: teamSalesCount,
        salesTotal: +teamSalesTotal.toFixed(2),
        commissions: +teamCommissions.toFixed(2),
      },
      members,
    })
  }

  // ----- Vista del soper -----
  const admin = me.adminId
    ? await db.user.findUnique({
        where: { id: me.adminId },
        select: { id: true, name: true, email: true, phone: true, city: true, projectName: true },
      })
    : null

  const myStats = await networkStats(me.id)

  return NextResponse.json({
    view: 'SOPER' as const,
    admin,
    affiliateCode: me.affiliateCode,
    myStats,
  })
}

// ---------- PATCH /api/team (renombrar proyecto) ----------

export async function PATCH(req: NextRequest) {
  await ensureTeamColumns()
  const auth = await requireRole('ADMIN')
  if (auth instanceof NextResponse) return auth

  let body: { projectName?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const projectName = typeof body.projectName === 'string' ? body.projectName.trim().slice(0, 120) : ''
  const updated = await db.user.update({
    where: { id: auth.id },
    data: { projectName: projectName || null },
    select: { projectName: true },
  })

  return NextResponse.json({ projectName: updated.projectName })
}
