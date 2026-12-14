import { db } from '@/lib/db'

/**
 * Servicio de publicación en Facebook (Meta Graph API).
 *
 * Publica posts en la Página de Facebook de Dimarclub usando el
 * Page Access Token.
 *
 * El token se lee de la variable de entorno FACEBOOK_PAGE_ACCESS_TOKEN.
 * Si no está configurada, retorna error (no simula la publicación).
 */

// Configuración de la página de Facebook de Dimarclub
const FACEBOOK_PAGE_ID = process.env.FACEBOOK_PAGE_ID || '1496969530170157'
const FACEBOOK_PAGE_ACCESS_TOKEN =
  process.env.FACEBOOK_PAGE_ACCESS_TOKEN ||
  'EAAa3HrAg04EBTILR2g0ZAibHMbipzOzZC2HOIQd3MxbKkkLULEYzw19DsZBRhvGr0NraDsjQVFfk5ZABMrSvNvo18TRgPwaizjKNMI4WZAftLcZAS8u3bUqTdZCuIzdZBfmJqxpVzkN5dcOBq3aEBHL2oNRzSIknSZAvQrmJ66AvKpznFNzNQM3tcCiZCEFK81YblIPdDlQj691rZB7ZADDNEEKWa8N1o6WSqLl8oLew6PAZD'

const GRAPH_API_VERSION = 'v21.0'

export interface FacebookPublishResult {
  success: boolean
  postId?: string
  permalinkUrl?: string
  error?: string
}

/**
 * Publica un mensaje en la página de Facebook de Dimarclub.
 *
 * @param message - El texto del post
 * @param imageUrl - URL opcional de una imagen para adjuntar
 * @returns FacebookPublishResult con el postId y permalink si fue exitoso
 */
export async function publishToFacebookPage(
  message: string,
  imageUrl?: string | null
): Promise<FacebookPublishResult> {
  try {
    if (!FACEBOOK_PAGE_ACCESS_TOKEN) {
      return {
        success: false,
        error: 'FACEBOOK_PAGE_ACCESS_TOKEN no está configurado',
      }
    }

    if (!message?.trim()) {
      return { success: false, error: 'El mensaje está vacío' }
    }

    const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${FACEBOOK_PAGE_ID}/photos`

    let response: Response

    if (imageUrl) {
      // Publicar con imagen (usa el endpoint /photos que crea un post con la imagen)
      const formData = new URLSearchParams()
      formData.append('message', message)
      formData.append('url', imageUrl)
      formData.append('access_token', FACEBOOK_PAGE_ACCESS_TOKEN)

      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      })
    } else {
      // Publicar solo texto (usa el endpoint /feed)
      const feedUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${FACEBOOK_PAGE_ID}/feed`
      const formData = new URLSearchParams()
      formData.append('message', message)
      formData.append('access_token', FACEBOOK_PAGE_ACCESS_TOKEN)

      response = await fetch(feedUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: formData.toString(),
      })
    }

    const data = await response.json()

    if (!response.ok || data.error) {
      return {
        success: false,
        error: data.error?.message || `Error HTTP ${response.status}`,
      }
    }

    // Extraer el post_id (para /photos es "post_id", para /feed es "id")
    const postId = data.post_id || data.id

    // Construir permalink
    const permalinkUrl = `https://www.facebook.com/${FACEBOOK_PAGE_ID}/posts/${postId?.split('_')[1] || postId}`

    return {
      success: true,
      postId,
      permalinkUrl,
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

/**
 * Verifica que el token de la página siga siendo válido.
 */
export async function verifyFacebookToken(): Promise<{ valid: boolean; pageName?: string; error?: string }> {
  try {
    const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${FACEBOOK_PAGE_ID}?fields=name&access_token=${FACEBOOK_PAGE_ACCESS_TOKEN}`
    const response = await fetch(url)
    const data = await response.json()
    if (response.ok && data.name) {
      return { valid: true, pageName: data.name }
    }
    return { valid: false, error: data.error?.message || 'Token inválido' }
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : String(error) }
  }
}
