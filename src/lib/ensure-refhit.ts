import { db } from '@/lib/db'

/**
 * Crea la tabla RefHit si aún no existe (DDL idempotente, sin migraciones).
 * Necesario porque el deploy de Vercel no ejecuta `prisma db push`: con este
 * ensure, la primera llamada a /api/ref/hit o /api/affiliates/qr-stats deja
 * la tabla lista en producción sin pasos manuales.
 */
let ensuredInInstance = false

export async function ensureRefHitTable(): Promise<void> {
  if (ensuredInInstance) return
  await db.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "RefHit" (
       "id" TEXT NOT NULL PRIMARY KEY,
       "code" TEXT NOT NULL,
       "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
     )`,
  )
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "RefHit_code_idx" ON "RefHit"("code")`)
  ensuredInInstance = true
}
