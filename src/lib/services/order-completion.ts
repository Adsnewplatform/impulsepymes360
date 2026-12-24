import { db } from '@/lib/db'
import { createOrderCommissions } from '@/lib/commissions'

/**
 * Finaliza el cobro de una orden: la marca CONFIRMED/PAID, descuenta stock,
 * crea comisiones de red (3% × 3 niveles) y crea el delivery.
 * Idempotente: si la orden ya está PAID no vuelve a ejecutar nada.
 *
 * Se usa desde /api/payments/confirm (pago automático), /api/payments/payphone/confirm
 * y /api/admin/payments (validación manual de comprobantes).
 */
export async function finalizeOrderPayment(
  orderId: string
): Promise<{ ok: boolean; orderNumber?: string; alreadyPaid?: boolean; warning?: string; error?: string }> {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { items: true } })
  if (!order) return { ok: false, error: 'Orden no encontrada' }
  if (order.paymentStatus === 'PAID') return { ok: true, orderNumber: order.orderNumber, alreadyPaid: true }

  try {
    await db.$transaction(async (tx) => {
      // a. Orden CONFIRMED + PAID
      await tx.order.update({
        where: { id: orderId },
        data: { status: 'CONFIRMED', paymentStatus: 'PAID' },
      })

      // b. Descontar stock (no bloqueante si el producto se borra)
      for (const item of order.items) {
        await tx.product
          .update({
            where: { id: item.productId },
            data: { stock: { decrement: item.quantity } },
          })
          .catch(() => null)
      }

      // c. Comisiones de red (3% × 3 niveles) — no falla si no hay sponsor
      await createOrderCommissions(tx, { orderId, buyerId: order.userId, base: order.subtotal }).catch(
        (e) => console.error('[order-completion] commissions error (non-blocking):', e)
      )

      // d. Delivery para logística (idempotente, no bloqueante).
      //    Las ventas de mostrador del POS (shippingAddress con prefijo "POS")
      //    no necesitan envío → no se crea delivery.
      const isPosSale = !!order.shippingAddress && order.shippingAddress.startsWith('POS')
      if (!isPosSale) {
        try {
          const firstItem = await tx.orderItem.findFirst({
            where: { orderId },
            include: { product: { include: { supplier: true } } },
          })
          const pickupAddress = firstItem?.product?.supplier
            ? `${firstItem.product.supplier.companyName} — ${
                firstItem.product.supplier.address || firstItem.product.supplier.city || 'Por coordinar'
              }`
            : 'Por coordinar'

          const existingDelivery = await tx.delivery.findUnique({ where: { orderId } })
          if (!existingDelivery) {
            await tx.delivery.create({
              data: {
                orderId,
                status: 'PENDING',
                pickupAddress,
                deliveryAddress: order.shippingAddress || 'Por coordinar',
                amountToCollect: 0,
              },
            })
          }
        } catch (deliveryErr) {
          console.error('[order-completion] delivery error (non-blocking):', deliveryErr)
        }
      }
    })
  } catch (txErr) {
    console.error('[order-completion] DB transaction error:', txErr)
    await db.order
      .update({
        where: { id: orderId },
        data: { status: 'CONFIRMED', paymentStatus: 'PAID' },
      })
      .catch(() => null)
    return {
      ok: true,
      orderNumber: order.orderNumber,
      warning: 'Pago confirmado, pero hubo un problema al registrar el envío. Lo resolveremos manualmente.',
    }
  }

  // Notificaciones (fuera de la transacción, no bloqueantes)
  try {
    const buyer = await db.user.findUnique({ where: { id: order.userId }, select: { name: true } })

    await db.notification.create({
      data: {
        userId: order.userId,
        type: 'ORDER_RECEIVED',
        title: `¡Pedido ${order.orderNumber} confirmado!`,
        message: `Tu pedido por $${order.total.toFixed(2)} fue confirmado. Estamos preparando tu envío.`,
        link: '/?module=marketplace',
      },
    })

    const admins = await db.user.findMany({ where: { role: 'ADMIN' }, select: { id: true } })
    if (admins.length > 0) {
      await db.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: 'ORDER_RECEIVED',
          title: `Nuevo pedido ${order.orderNumber}`,
          message: `Pedido de ${buyer?.name || 'cliente'} por $${order.total.toFixed(2)} (${order.items.length} items). Requiere asignar mensajero en Logística.`,
          link: '/?module=logistics',
        })),
      })
    }
  } catch (notifErr) {
    console.error('[order-completion] notification error (non-blocking):', notifErr)
  }

  return { ok: true, orderNumber: order.orderNumber }
}
