import { db } from '@/lib/db'

/**
 * Garantiza las columnas de la jerarquía Admin → equipo en la tabla User
 * (DDL idempotente, sin migraciones). Mismo patrón que ensure-payment-tables.ts:
 * el deploy de Vercel no ejecuta `prisma db push`, así que la primera llamada
 * a los endpoints de equipo deja la estructura lista en producción.
 */
let ensuredInInstance = false

export async function ensureTeamColumns(): Promise<void> {
  if (ensuredInInstance) return
  await db.$executeRawUnsafe(
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "adminId" TEXT`,
  )
  await db.$executeRawUnsafe(
    `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "projectName" TEXT`,
  )
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "User_adminId_idx" ON "User"("adminId")`,
  )
  ensuredInInstance = true
}
