import { db } from '@/lib/db'

/**
 * Crea la tabla Payment si aún no existe (DDL idempotente, sin migraciones).
 * Necesario porque el deploy de Vercel no ejecuta `prisma db push`: con este
 * ensure, la primera llamada a cualquier endpoint de pagos deja la tabla lista
 * en producción sin pasos manuales (mismo patrón que ensure-refhit.ts).
 */
let ensuredInInstance = false

export async function ensurePaymentTable(): Promise<void> {
  if (ensuredInInstance) return
  await db.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS "Payment" (
       "id" TEXT NOT NULL PRIMARY KEY,
       "orderId" TEXT NOT NULL,
       "method" TEXT NOT NULL DEFAULT 'MANUAL',
       "status" TEXT NOT NULL DEFAULT 'PENDING',
       "amount" DOUBLE PRECISION NOT NULL,
       "currency" TEXT NOT NULL DEFAULT 'USD',
       "reference" TEXT,
       "payerName" TEXT,
       "receiptUrl" TEXT,
       "reviewedBy" TEXT,
       "reviewedAt" TIMESTAMP(3),
       "reviewNote" TEXT,
       "gatewayTxId" TEXT,
       "gatewayData" TEXT,
       "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
       "updatedAt" TIMESTAMP(3) NOT NULL
     )`,
  )
  await db.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "Payment_orderId_key" ON "Payment"("orderId")`,
  )
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "Payment_status_idx" ON "Payment"("status")`,
  )
  ensuredInInstance = true
}
