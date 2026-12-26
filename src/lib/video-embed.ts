// Resolución de URLs de video para los sitios Web Express.
// Devuelve la mejor forma de mostrar el video en la página pública y la
// vista previa del editor:
// - YouTube → iframe de embed (watch?v=, youtu.be, shorts, live, embed)
// - Facebook → iframe del plugin oficial (watch?v=, /videos/, /reel/)
// - Otro (fb share/r, TikTok, links directos) → tarjeta "Ver video" que abre
//   el link en una pestaña nueva. Nunca se rompe el sitio ni se inventa embed.

export type VideoEmbed =
  | { kind: 'youtube'; videoId: string }
  | { kind: 'facebook'; embedSrc: string }
  | { kind: 'external'; href: string; network: 'facebook' | 'tiktok' | 'video' }

// YouTube: watch?v=ID (con o sin params extra), youtu.be/ID, shorts/ID,
// live/ID y embed/ID — ID de 11 caracteres.
const YT_RE = /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/

// Facebook embebible con el plugin oficial: watch?v=ID, /videos/ID,
// /videos/slug/ID y /reel/ID. Los links share/r NO son embebibles.
const FB_EMBEDDABLE_RE = /facebook\.com\/(?:watch\/?\?v=\d+|[^/]+\/videos\/(?:\d+|[^/?#]+\/\d+)|reel\/\d+)/i

export function resolveVideoEmbed(url: string | null | undefined): VideoEmbed | null {
  if (!url) return null
  const clean = url.trim()
  if (!/^https?:\/\//i.test(clean)) return null

  const yt = clean.match(YT_RE)
  if (yt) return { kind: 'youtube', videoId: yt[1] }

  if (/facebook\.com\//i.test(clean) || /fb\.watch\//i.test(clean)) {
    if (FB_EMBEDDABLE_RE.test(clean)) {
      const embedSrc = `https://www.facebook.com/plugins/video.php?height=480&href=${encodeURIComponent(clean)}&show_text=false&width=854`
      return { kind: 'facebook', embedSrc }
    }
    return { kind: 'external', href: clean, network: 'facebook' }
  }

  if (/tiktok\.com\//i.test(clean)) return { kind: 'external', href: clean, network: 'tiktok' }

  return { kind: 'external', href: clean, network: 'video' }
}

export function videoNetworkLabel(network: 'facebook' | 'tiktok' | 'video'): string {
  if (network === 'facebook') return 'Ver video en Facebook'
  if (network === 'tiktok') return 'Ver video en TikTok'
  return 'Ver video'
}
