import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { requireSession, isOwnerOrAdmin } from '@/lib/security/auth'
import { publishToFacebookPage } from '@/lib/services/facebook'

/**
 * POST /api/social/posts/publish/[id]
 *
 * Publica un post en la Página de Facebook de Dimarclub usando la
 * Meta Graph API (publicación REAL).
 *
 * Flujo:
 * 1. Busca el post y sus cuentas asociadas
 * 2. Valida permisos (dueño del post o admin)
 * 3. Llama a publishToFacebookPage() que hace el POST a la API de Facebook
 * 4. Si se publicó: marca como PUBLISHED con el permalink real
 * 5. Si falló: retorna el error sin cambiar el estado del post
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession()
  if (auth instanceof NextResponse) return auth
  const { id } = await params
  const post = await db.socialPost.findUnique({ where: { id }, include: { accounts: true } })
  if (!post) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  if (!isOwnerOrAdmin(auth, post.userId)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }

  if (post.status === 'PUBLISHED') {
    return NextResponse.json({ error: 'El post ya fue publicado' }, { status: 400 })
  }

  // El mensaje del post es el caption
  const message = post.caption

  // Extraer la primera imagen de mediaUrls (si existe)
  let imageUrl: string | null = null
  if (post.mediaUrls) {
    try {
      const urls = JSON.parse(post.mediaUrls) as string[]
      if (Array.isArray(urls) && urls.length > 0) {
        imageUrl = urls[0]
      }
    } catch {
      // mediaUrls no es un JSON array válido
    }
  }

  // Publicar en Facebook
  const result = await publishToFacebookPage(message, imageUrl)

  if (!result.success) {
    return NextResponse.json(
      {
        error: 'No se pudo publicar en Facebook',
        detail: result.error,
        hint: 'Verifica que el token de la página no haya expirado (dura 60 días).',
      },
      { status: 502 }
    )
  }

  // Marcar como publicado con el permalink real
  const updated = await db.socialPost.update({
    where: { id },
    data: {
      status: 'PUBLISHED',
      publishedAt: new Date(),
      reach: 0, // las métricas reales se obtienen después
      likes: 0,
      comments: 0,
      shares: 0,
      clicks: 0,
      attributedOrders: 0,
      attributedRevenue: 0,
    },
  })

  // Marcar cada cuenta asociada con el permalink real
  for (const pa of post.accounts) {
    await db.socialPostAccount
      .update({
        where: { id: pa.id },
        data: { status: 'PUBLISHED', permalink: result.permalinkUrl },
      })
      .catch(() => null)
  }

  return NextResponse.json({
    ...updated,
    facebookPostId: result.postId,
    facebookPermalink: result.permalinkUrl,
    message: '¡Publicado exitosamente en Facebook!',
  })
}
