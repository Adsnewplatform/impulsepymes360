import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// Reglas de oro de Dima (decisión de la fundadora): la IA existe para UBICAR y
// RECOMENDAR los negocios de los clientes/proveedores de Dimarclub. Nada más.
// Nunca inventa negocios: solo puede recomendar lo que sale de la base de datos.
const DIMA_ANSWER_SYSTEM =
  'Eres Dima, el robot localizador de negocios de Dimarclub (Ecuador). ' +
  'Tu ÚNICA misión: ubicar y recomendar los negocios de los clientes/proveedores de Dimarclub para que la gente los encuentre y compre en ellos. ' +
  'Reglas inquebrantables: ' +
  '1) Solo recomiendas negocios y productos del listado que te entregan. NUNCA inventas ni sugieres negocios que no estén en ese listado. ' +
  '2) Si la pregunta no trata de encontrar negocios o productos, respondes en una frase que eres el localizador de negocios de Dimarclub y que puedes ayudarle a encontrar dónde comprar lo que necesita; si el listado trae negocios, devuelves la conversación a ellos. ' +
  '3) Mencionas los negocios por su nombre y cierras siempre con una llamada a la acción: visitar la tienda del proveedor en Dimarclub, escribirle por WhatsApp o llamar. ' +
  'Estilo: español ecuatoriano, cálido, claro y breve (2 a 4 frases), sin listas, sin markdown, sin emojis, sin comillas al inicio ni al final. ' +
  'Responde SOLO con el texto de tu respuesta.'

// ---------- Utilidades de relevancia ----------
// Dima solo recomienda negocios RELEVANTES con lo que el usuario busca.
// Separamos el QUÉ (producto/servicio) del DÓNDE (ciudad/sector): un negocio
// NO entra a los resultados por estar solo en la ciudad pedida — debe
// matchear además con el producto/servicio (texto propio, frases pagadas o
// productos activos suyos).
const ES_STOPWORDS = new Set([
  'para', 'como', 'donde', 'busco', 'buscar', 'buscando', 'necesito', 'quiero',
  'comprar', 'compra', 'compras', 'vendo', 'venta', 'ventas', 'oferta', 'ofertas',
  'precio', 'precios', 'mejor', 'barato', 'baratos', 'cerca', 'tengo', 'hacer',
  'dime', 'dame', 'puedo', 'favor', 'ecuador', 'todo', 'toda', 'todos', 'todas',
  'esta', 'este', 'esto', 'aqui', 'alli', 'hay', 'mas', 'muy', 'sin', 'con',
  'por', 'las', 'los', 'que', 'una', 'uno', 'unos', 'unas', 'del', 'sus', 'usted',
  'quieres', 'puedes', 'saber', 'donde', 'cuanto', 'cuestan', 'cuesta', 'tal',
  // Palabras genéricas de navegar: no describen el QUÉ (producto/servicio).
  'negocio', 'negocios', 'tienda', 'tiendas', 'empresa', 'empresas',
  'proveedor', 'proveedores', 'lugar', 'lugares', 'encontrar', 'encuentra',
  'busca', 'listado', 'directorio', 'registrados', 'inscritos', 'afiliados',
])

// Normaliza: minúsculas, sin acentos (año -> ano, ferretería -> ferreteria).
const norm = (s: string): string =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

// Tokens significativos: palabras de 4+ letras, sin stopwords.
const tokenize = (s: string): string[] =>
  norm(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 4 && !ES_STOPWORDS.has(t))

// Tallo simple: quita la 's' final de plurales (secadoras -> secadora,
// jaulas -> jaula) para matchear singular/plural en ambos sentidos.
const stemOf = (t: string): string =>
  t.length >= 5 && t.endsWith('s') ? t.slice(0, -1) : t

// POST /api/dima/search — búsqueda pública con IA (no requiere auth)
// Body: { query, city?, sector?, lat?, lng?, limit? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const {
      query,
      city,
      sector,
      limit,
    } = body as {
      query: string
      city?: string
      sector?: string
      lat?: number
      lng?: number
      limit?: number
    }

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      return NextResponse.json(
        { ok: false, error: 'Consulta demasiado corta', results: [], aiContext: null },
        { status: 400 }
      )
    }

    const q = query.trim()
    const max = Math.min(Math.max(limit || 20, 1), 50)
    const qNorm = norm(q)
    const qTokens = tokenize(q)

    // ---- 1. Procesar query con IA para extraer intención + city + sector + category ----
    let aiContext: {
      intention: string
      city: string | null
      sector: string | null
      category: string | null
    } = {
      intention: q,
      city: city || null,
      sector: sector || null,
      category: null,
    }

    try {
      const ZAI = (await import('z-ai-web-dev-sdk')).default
      const zai = await ZAI.create()
      const completion = await zai.chat.completions.create({
        messages: [
          {
            role: 'assistant',
            content:
              'Eres Dima, un asistente que extrae intención de búsqueda de un proveedor en Ecuador. ' +
              'Devuelve EXCLUSIVAMENTE un JSON válido con las claves: ' +
              'intention (texto corto de lo que el usuario busca, sin ciudad), ' +
              'city (nombre de ciudad en Ecuador o null), ' +
              'sector (sector/barrio o null), ' +
              'category (categoría comercial probable como BAZAR, PAPELERIA, RESTAURANTE, MAYORISTA, TURISMO, COSMETICOS, IMPORTADORA, JUGUETES, TECNOLOGIA, MODA, COMIDA, SALUD, SERVICIOS o null). ' +
              'No incluyas explicaciones, solo el JSON.',
          },
          { role: 'user', content: q },
        ],
        thinking: { type: 'disabled' },
      })
      const raw = completion.choices?.[0]?.message?.content || ''
      const jsonMatch = raw.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        aiContext = {
          intention: parsed.intention || q,
          city: parsed.city || city || null,
          sector: parsed.sector || sector || null,
          category: parsed.category || null,
        }
      }
    } catch {
      // Si la IA falla, seguimos con el query en crudo + filtros pasados.
    }

    // ---- 1b. Separar el QUÉ del DÓNDE ----
    // Palabras de ciudades/sectores reales de la red: si un token del query es
    // una ciudad o sector conocido (santo, domingo, quito, norte...), es el
    // DÓNDE y NUNCA basta por sí solo para considerar relevante un negocio.
    const [cityRows, branchRows] = await Promise.all([
      db.supplier.findMany({ select: { city: true } }),
      db.supplierBranch.findMany({ select: { city: true, sector: true } }),
    ])
    const locationWords = new Set<string>()
    for (const c of [aiContext.city, city, aiContext.sector, sector]) {
      for (const w of tokenize(c || '')) locationWords.add(w)
    }
    for (const r of cityRows) for (const w of tokenize(r.city || '')) locationWords.add(w)
    for (const b of branchRows) {
      for (const w of tokenize(b.city || '')) locationWords.add(w)
      for (const w of tokenize(b.sector || '')) locationWords.add(w)
    }

    const whatTokens = qTokens.filter((t) => !locationWords.has(t))
    const locationTokensFromQuery = qTokens.filter((t) => locationWords.has(t))
    // Búsqueda solo por ciudad ("negocios en Sto Domingo"): el DÓNDE se vuelve
    // el QUÉ y el gate pasa a ser "el negocio está en esa ciudad".
    const isCitySearch = whatTokens.length === 0
    // Tokens para las cláusulas contains de la BD: tokens + tallos (singular).
    const relevanceTokens = isCitySearch ? qTokens : whatTokens
    const dbTokens = Array.from(new Set(relevanceTokens.flatMap((t) => [t, stemOf(t)])))

    // ---- 2. Búsqueda en SearchPhrase (status=ACTIVE) ----
    // Una frase paga matchea si contiene el query completo, o si contiene
    // alguno de los tokens del QUÉ (con tallo, insensible a acentos/plural).
    // Los tokens de ciudad SOLOS ya no bastan (bug: "secadoras de cacao en
    // Santo Domingo" metía todas las clínicas de la ciudad).
    const now = new Date()
    const allPhrases = await db.searchPhrase.findMany({
      where: {
        status: 'ACTIVE',
        OR: [{ paidUntil: null }, { paidUntil: { gte: now } }],
      },
      include: {
        supplier: { include: { branches: { where: { isActive: true } } } },
      },
    })

    const matchedPhrases = allPhrases.filter((p) => {
      const phraseNorm = norm(p.phrase)
      if (phraseNorm.includes(qNorm) || qNorm.includes(phraseNorm)) return true
      return relevanceTokens.some((t) => {
        const stem = stemOf(t)
        return phraseNorm.includes(t) || phraseNorm.includes(stem)
      })
    })

    if (matchedPhrases.length > 0) {
      db.searchPhrase
        .updateMany({
          where: { id: { in: matchedPhrases.map((p) => p.id) } },
          data: { searchCount: { increment: 1 } },
        })
        .catch(() => {})
    }

    // ---- 3. Búsqueda en Product (status=ACTIVE) ----
    // Insensible a mayúsculas y por tokens: "Secadoras  de cacao" (con doble
    // espacio y mayúsculas) ahora matchea "secadoras de cacao".
    const productOr: any[] = [
      { name: { contains: q, mode: 'insensitive' } },
      { description: { contains: q, mode: 'insensitive' } },
      { tags: { contains: q, mode: 'insensitive' } },
    ]
    for (const t of dbTokens) {
      productOr.push({ name: { contains: t, mode: 'insensitive' } })
      productOr.push({ description: { contains: t, mode: 'insensitive' } })
      productOr.push({ tags: { contains: t, mode: 'insensitive' } })
    }
    // NOTA: aiContext.category (adivinado por IA, ej: TECNOLOGIA) NO se usa
    // aquí a propósito: arrastraría productos de esa categoría aunque no
    // tengan nada que ver con lo que el usuario buscó (fuga de relevancia).
    const products = await db.product.findMany({
      where: { status: 'ACTIVE', OR: productOr },
      include: { supplier: true, category: true },
      take: 100,
    })

    // ---- 4. Búsqueda en Supplier (candidatos por texto o por ciudad) ----
    // Trae candidatos por texto relevante Y por ciudad pedida; la puerta de
    // relevancia real se aplica luego en JS (paso 4b).
    const supplierOr: any[] = [
      { companyName: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { address: { contains: q, mode: 'insensitive' } },
    ]
    for (const t of dbTokens) {
      supplierOr.push({ companyName: { contains: t, mode: 'insensitive' } })
      supplierOr.push({ category: { contains: t, mode: 'insensitive' } })
      // El negocio también es candidato si ALGÚN producto suyo matchea el QUÉ
      // (ej: JB Construcciones vende "Secadoras de cacao" aunque su nombre no
      // lo diga). Los productos ya se buscaron arriba con los mismos tokens.
      supplierOr.push({ products: { some: { name: { contains: t, mode: 'insensitive' } } } })
      supplierOr.push({ products: { some: { tags: { contains: t, mode: 'insensitive' } } } })
    }
    const cityNeed = aiContext.city || city
    if (cityNeed) {
      supplierOr.push({ city: { contains: cityNeed, mode: 'insensitive' } })
      supplierOr.push({ branches: { some: { city: { contains: cityNeed, mode: 'insensitive' } } } })
    }
    // Sin IA (o para asegurar), los tokens de ciudad del query también traen
    // candidatos: así la búsqueda por ciudad funciona incluso si la
    // extracción de intención falla.
    for (const t of locationTokensFromQuery) {
      supplierOr.push({ city: { contains: t, mode: 'insensitive' } })
      supplierOr.push({ branches: { some: { city: { contains: t, mode: 'insensitive' } } } })
    }
    const suppliers = await db.supplier.findMany({
      where: {
        OR: supplierOr,
      },
      include: {
        branches: { where: { isActive: true } },
        searchPhrases: { where: { status: 'ACTIVE' } },
      },
      take: 200,
    })

    // ---- 4b. Puerta de relevancia por negocio (en JS) ----
    // whatHits: cuántos tokens del QUÉ matchean el texto propio del negocio
    // (nombre, rubro y frases pagadas — la dirección y la ciudad son DÓNDE).
    const supplierWhatHits = (s: {
      companyName: string
      category: string | null
      searchPhrases?: Array<{ phrase: string }>
    }): number => {
      const hay = norm(
        [s.companyName, s.category, ...(s.searchPhrases || []).map((p) => p.phrase)]
          .filter(Boolean)
          .join(' | ')
      )
      if (!hay) return 0
      return relevanceTokens.filter((t) => {
        const stem = stemOf(t)
        return hay.includes(t) || hay.includes(stem)
      }).length
    }

    // Negocios con al menos un producto que matchea el QUÉ (ej: JB Construcciones
    // aparece porque vende "Secadoras de cacao" aunque su nombre no lo diga).
    const productMatchBySupplier = new Map<string, string[]>()
    for (const p of products) {
      const sid = p.supplierId || p.supplier?.id || null
      if (!sid) continue
      const arr = productMatchBySupplier.get(sid) || []
      arr.push(p.name)
      productMatchBySupplier.set(sid, arr)
    }

    const relevantSupplierIds = new Set<string>()
    for (const s of suppliers) {
      if (isCitySearch) {
        // Solo ciudad: basta con que el negocio esté en la ciudad pedida.
        const cityHay = norm(
          [s.city, ...(s.branches || []).map((b) => b.city)].filter(Boolean).join(' ')
        )
        if (
          locationTokensFromQuery.some((t) => cityHay.includes(t)) ||
          supplierWhatHits(s) >= 1
        ) {
          relevantSupplierIds.add(s.id)
        }
      } else if (supplierWhatHits(s) >= 1) {
        relevantSupplierIds.add(s.id)
      }
    }
    for (const sid of productMatchBySupplier.keys()) {
      relevantSupplierIds.add(sid)
    }

    // ---- 5. Búsqueda en Category ----
    const categoryOr: any[] = [
      { name: { contains: q, mode: 'insensitive' } },
      { slug: { contains: q, mode: 'insensitive' } },
    ]
    if (aiContext.category) {
      categoryOr.push({ name: { contains: aiContext.category, mode: 'insensitive' } })
    }
    const categories = await db.category.findMany({
      where: { OR: categoryOr },
      take: 5,
    })

    // ---- 5b. Búsqueda en ContentArticle (PUBLISHED) ----
    // Dima funciona como "el Google de Ecuador": además de proveedores,
    // muestra artículos/tips creados por el admin que responden a la
    // intención del usuario. Cada artículo termina con un CTA que
    // redirige al usuario a buscar proveedores en Dima.
    const articleOr: any[] = [
      { title: { contains: q, mode: 'insensitive' } },
      { content: { contains: q, mode: 'insensitive' } },
      { tags: { contains: q, mode: 'insensitive' } },
      { category: { contains: q, mode: 'insensitive' } },
      { excerpt: { contains: q, mode: 'insensitive' } },
    ]
    if (aiContext.category) {
      articleOr.push({ category: { contains: aiContext.category, mode: 'insensitive' } })
    }
    // Buscamos también por cada token significativo del query (para
    // mejorar el recall en consultas tipo "cómo controlar el estrés").
    for (const t of dbTokens) {
      articleOr.push({ title: { contains: t, mode: 'insensitive' } })
      articleOr.push({ tags: { contains: t, mode: 'insensitive' } })
    }
    const articles = await db.contentArticle.findMany({
      where: {
        status: 'PUBLISHED',
        OR: articleOr,
      },
      take: max,
      select: {
        id: true,
        title: true,
        slug: true,
        excerpt: true,
        category: true,
        tags: true,
        imageUrl: true,
        ctaText: true,
        ctaUrl: true,
        views: true,
      },
    })

    // ---- 6. Ranking y armado de resultados ----
    type Result = {
      type: 'SUPPLIER' | 'PRODUCT' | 'CATEGORY' | 'ARTICLE'
      id: string
      supplierId: string | null  // siempre el Supplier.id del proveedor (para /proveedor/[id])
      storeUrl: string | null    // URL absoluta al storefront del proveedor
      name: string
      description?: string | null
      city?: string | null
      sector?: string | null
      address?: string | null
      phone?: string | null
      whatsapp?: string | null
      rating: number
      imageUrl?: string | null
      matchedPhrases: string[]
      branch?: { name: string; address: string; city: string } | null
      isPremium: boolean
      supplierName?: string | null  // para PRODUCT: razón social del vendedor
      // Campos específicos de ARTICLE
      slug?: string | null
      excerpt?: string | null
      category?: string | null
      ctaText?: string | null
      ctaUrl?: string | null
      score: number
    }

    const results: Result[] = []

    // Helper para construir la URL pública del proveedor.
    const buildStoreUrl = (supplierId: string | null | undefined): string | null =>
      supplierId ? `/proveedor/${supplierId}` : null

    // Agrupar frases matcheadas por supplierId para evitar resultados
    // duplicados: un proveedor con 5 frases que matcheaban aparece 1 sola vez.
    const phrasesBySupplier = new Map<string, typeof matchedPhrases>()
    for (const sp of matchedPhrases) {
      if (!sp.supplier) continue
      const arr = phrasesBySupplier.get(sp.supplierId) || []
      arr.push(sp)
      phrasesBySupplier.set(sp.supplierId, arr)
    }

    // Frases pagadas: solo negocios que pasan la puerta de relevancia.
    for (const [sid, phrases] of phrasesBySupplier) {
      if (!relevantSupplierIds.has(sid)) continue
      const first = phrases[0]
      const supplier = first.supplier
      const fallback = suppliers.find((s) => s.id === sid)
      const branches = supplier?.branches || fallback?.branches || []
      const branch = branches.find((b) => b.isMain) || branches[0] || null
      const isPremium = phrases.some((p) => p.isPremium)
      const whatHits = supplier
        ? supplierWhatHits(supplier)
        : relevanceTokens.length // frase completa matcheada
      results.push({
        type: 'SUPPLIER',
        id: sid,
        supplierId: sid,
        storeUrl: buildStoreUrl(sid),
        name: supplier.companyName,
        description: supplier.category || phrases[0].phrase,
        city: branch?.city || supplier.city || null,
        sector: branch?.sector || null,
        address: branch?.address || supplier.address || null,
        phone: branch?.phone || supplier.phone || null,
        // Respaldo: si la sucursal no tiene WhatsApp, el teléfono del negocio
        // (en Ecuador el celular ES WhatsApp). La UI lo normaliza con waLink.
        whatsapp: branch?.whatsapp || supplier.phone || fallback?.phone || null,
        rating: supplier.rating || 0,
        imageUrl: null,
        matchedPhrases: phrases.map((p) => p.phrase),
        branch: branch ? { name: branch.name, address: branch.address, city: branch.city } : null,
        isPremium,
        score:
          100 +
          (isPremium ? 50 : 0) +
          (supplier.rating || 0) +
          Math.min(whatHits, 3) * 15,
      })
    }

    // Negocios por texto/ciudad: SOLO los relevantes entran a los resultados.
    for (const s of suppliers) {
      if (!relevantSupplierIds.has(s.id)) continue
      if (results.some((r) => r.type === 'SUPPLIER' && r.id === s.id)) continue
      const branch = s.branches.find((b) => b.isMain) || s.branches[0] || null
      const matchedForThis = s.searchPhrases
        .filter((p) => p.status === 'ACTIVE')
        .map((p) => p.phrase)
        .slice(0, 3)
      const whatHits = supplierWhatHits(s)
      const cityHay = norm(
        [s.city, ...(s.branches || []).map((b) => b.city)].filter(Boolean).join(' ')
      )
      const cityBonus = cityNeed && cityHay.includes(norm(cityNeed)) ? 10 : 0
      const productBonus = productMatchBySupplier.has(s.id) ? 15 : 0
      results.push({
        type: 'SUPPLIER',
        id: s.id,
        supplierId: s.id,
        storeUrl: buildStoreUrl(s.id),
        name: s.companyName,
        description: s.category || null,
        city: branch?.city || s.city || null,
        sector: branch?.sector || null,
        address: branch?.address || s.address || null,
        phone: branch?.phone || s.phone || null,
        // Respaldo: teléfono del negocio como WhatsApp (la UI normaliza).
        whatsapp: branch?.whatsapp || s.phone || null,
        rating: s.rating || 0,
        imageUrl: null,
        matchedPhrases: matchedForThis,
        branch: branch ? { name: branch.name, address: branch.address, city: branch.city } : null,
        isPremium: false,
        score:
          60 +
          (s.rating || 0) +
          cityBonus +
          productBonus +
          Math.min(whatHits, 3) * 20,
      })
    }

    for (const p of products) {
      // Un producto arrastra el supplierId para que el cliente pueda
      // saltar a la tienda del proveedor que lo vende. El score premia
      // los productos que matchean más tokens del QUÉ.
      const sid = p.supplierId || p.supplier?.id || null
      const pHay = norm([p.name, p.description, p.longDescription, p.tags].filter(Boolean).join(' | '))
      const hits = relevanceTokens.filter((t) => {
        const stem = stemOf(t)
        return pHay.includes(t) || pHay.includes(stem)
      }).length
      // Puerta de relevancia por producto: sin match del QUÉ no entra (evita
      // que arrastre a su proveedor por un tag de categoría suelto).
      if (hits === 0) continue
      results.push({
        type: 'PRODUCT',
        id: p.id,
        supplierId: sid,
        storeUrl: buildStoreUrl(sid),
        name: p.name,
        description: p.description,
        city: p.supplier?.city || null,
        sector: null,
        address: p.supplier?.address || null,
        phone: p.supplier?.phone || null,
        // Respaldo: teléfono del vendedor como WhatsApp (la UI normaliza).
        whatsapp: p.supplier?.phone || null,
        rating: p.rating || 0,
        imageUrl: p.imageUrl,
        matchedPhrases: [],
        branch: null,
        isPremium: false,
        supplierName: p.supplier?.companyName || null,
        score: 40 + (p.rating || 0) + (p.featured ? 5 : 0) + Math.min(hits, 3) * 25,
      })
    }

    for (const c of categories) {
      results.push({
        type: 'CATEGORY',
        id: c.id,
        supplierId: null,
        storeUrl: null,
        name: c.name,
        description: c.slug,
        city: null,
        sector: null,
        address: null,
        phone: null,
        whatsapp: null,
        rating: 0,
        imageUrl: null,
        matchedPhrases: [],
        branch: null,
        isPremium: false,
        score: 20,
      })
    }

    // ---- 6b. Artículos de contenido (ARTICLE) ----
    for (const a of articles) {
      const titleNorm = norm(a.title)
      const tagsNorm = norm(a.tags || '')
      let score = 35 + (a.views || 0) / 100
      if (titleNorm.includes(qNorm) || qNorm.includes(titleNorm)) score += 60
      if (tagsNorm && (tagsNorm.includes(qNorm) || qNorm.includes(tagsNorm))) score += 30
      for (const t of relevanceTokens) {
        if (titleNorm.includes(t) || titleNorm.includes(stemOf(t))) score += 8
      }
      results.push({
        type: 'ARTICLE',
        id: a.id,
        supplierId: null,
        storeUrl: null,
        name: a.title,
        description: a.excerpt || null,
        city: null,
        sector: null,
        address: null,
        phone: null,
        whatsapp: null,
        rating: 0,
        imageUrl: a.imageUrl || null,
        matchedPhrases: [],
        branch: null,
        isPremium: false,
        slug: a.slug,
        excerpt: a.excerpt || null,
        category: a.category || null,
        ctaText: a.ctaText || null,
        ctaUrl: a.ctaUrl || null,
        score,
      })
    }

    results.sort((a, b) => b.score - a.score || b.rating - a.rating)
    const finalResults = results.slice(0, max)

    // ---- 7. Respuesta conversacional de Dima ----
    // Negocios deduplicados por proveedor: si JB aparece como negocio y además
    // con su producto, cuenta como UN negocio con su producto destacado.
    const businessResults = finalResults.filter((r) => r.type === 'SUPPLIER' || r.type === 'PRODUCT')
    const articleResults = finalResults.filter((r) => r.type === 'ARTICLE')
    let answer = ''
    let answerType: 'BUSINESSES' | 'NO_BUSINESSES' | null = null

    if (businessResults.length > 0) {
      answerType = 'BUSINESSES'
      type Entry = {
        name: string
        city: string | null
        storeUrl: string | null
        premium: boolean
        products: string[]
        isSupplier: boolean
      }
      const entries = new Map<string, Entry>()
      for (const r of businessResults) {
        const sid = r.supplierId || r.id
        const cur = entries.get(sid)
        if (r.type === 'SUPPLIER') {
          if (cur) {
            cur.name = r.name
            cur.city = r.city ?? cur.city
            cur.storeUrl = r.storeUrl || cur.storeUrl
            cur.premium = cur.premium || r.isPremium
            cur.isSupplier = true
          } else {
            entries.set(sid, {
              name: r.name,
              city: r.city ?? null,
              storeUrl: r.storeUrl,
              premium: r.isPremium,
              products: [],
              isSupplier: true,
            })
          }
        } else {
          if (cur) {
            if (!cur.products.includes(r.name)) cur.products.push(r.name)
            if (!cur.isSupplier) {
              // El negocio se presenta por su razón social, no por el nombre del producto
              if (r.supplierName) cur.name = r.supplierName
            }
          } else {
            entries.set(sid, {
              name: r.supplierName || r.name,
              city: r.city ?? null,
              storeUrl: r.storeUrl,
              premium: false,
              products: [r.name],
              isSupplier: false,
            })
          }
        }
      }
      const answerList = Array.from(entries.values())

      const lines: string[] = answerList.slice(0, 8).map((e) => {
        const parts = [
          e.name,
          e.premium ? 'destacado Premium' : null,
          e.city || null,
          e.products.length ? `productos: ${e.products.slice(0, 3).join(', ')}` : null,
        ].filter(Boolean)
        return `- ${parts.join(' | ')} | tienda: ${e.storeUrl || 'no disponible'}`
      })
      const tipLines = articleResults.slice(0, 2).map((a) => `- ${a.name}`)
      const promptList =
        `Pregunta del usuario: "${q}"\n\n` +
        `Negocios/productos encontrados en Dimarclub:\n${lines.join('\n')}` +
        (tipLines.length ? `\n\nTips de la comunidad (opcional mencionar):\n${tipLines.join('\n')}` : '')
      try {
        const ZAI = (await import('z-ai-web-dev-sdk')).default
        const zai = await ZAI.create()
        const completion = await zai.chat.completions.create({
          messages: [
            { role: 'assistant', content: DIMA_ANSWER_SYSTEM },
            { role: 'user', content: promptList },
          ],
          thinking: { type: 'disabled' },
        })
        const raw = (completion.choices?.[0]?.message?.content || '').trim()
        answer = raw.replace(/^["“”']+|["“”']+$/g, '')
        if (!answer) throw new Error('respuesta vacía')
      } catch {
        // Fallback sin IA (p.ej. runtime sin salida a la pasarela del SDK):
        // recomendación compuesta 100% con datos reales del listado.
        const names = answerList.slice(0, 3).map((e) => {
          const cityPart = e.city ? ` (${e.city})` : ''
          const prodPart =
            e.products.length > 0 ? ` — con ${e.products[0].slice(0, 40)}` : ''
          return `${e.name}${cityPart}${prodPart}`
        })
        const mas = answerList.length > 3 ? ' y más' : ''
        answer =
          answerList.length === 1
            ? `¡Busca y encontrarás! Para "${q}" te encontré este negocio en Dimarclub: ${names[0]}. Visita su tienda o escríbele por WhatsApp — están listos para atenderte.`
            : `¡Busca y encontrarás! Para "${q}" te encontré ${answerList.length} negocios en Dimarclub: ${names.join(', ')}${mas}. Visita su tienda o escríbele por WhatsApp — están listos para atenderte.`
      }
    } else {
      answerType = 'NO_BUSINESSES'
      const tips = articleResults.slice(0, 3)
      answer =
        `Todavía no tengo ese tipo de negocio en la red de Dimarclub, pero no me rindo contigo: apenas un negocio así se registre, aparecerá aquí. ` +
        (tips.length ? `Mientras tanto, estos tips pueden ayudarte: ${tips.map((t) => `“${t.name}”`).join(', ')}. ` : '') +
        `¿Conoces un negocio de esto? Invítalo a registrarse en Dimarclub — busca y encontrarás.`
    }

    return NextResponse.json({
      ok: true,
      answer,
      answerType,
      results: finalResults.map((r) => ({
        type: r.type,
        id: r.id,
        supplierId: r.supplierId,
        storeUrl: r.storeUrl,
        name: r.name,
        description: r.description,
        city: r.city,
        sector: r.sector,
        address: r.address,
        phone: r.phone,
        whatsapp: r.whatsapp,
        rating: r.rating,
        imageUrl: r.imageUrl,
        matchedPhrases: r.matchedPhrases,
        branch: r.branch,
        isPremium: r.isPremium,
        // Campos de ARTICLE
        slug: r.slug || null,
        excerpt: r.excerpt || null,
        category: r.category || null,
        ctaText: r.ctaText || null,
        ctaUrl: r.ctaUrl || null,
      })),
      aiContext,
    })
  } catch (e: any) {
    console.error('[dima/search] error:', e?.message || e)
    return NextResponse.json(
      { ok: false, error: 'Error procesando búsqueda', results: [], aiContext: null },
      { status: 500 }
    )
  }
}
