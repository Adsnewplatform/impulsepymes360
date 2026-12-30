#!/usr/bin/env node
// Busca un proveedor/usuario en producción por texto (nombre, email o empresa).
// Uso: node scripts/buscar_solutec.mjs [texto]
const BASE = 'https://dimarclub.com'
const q = (process.argv[2] || 'solutec').toLowerCase()

const cookies = {}
const setCookie = (c) => {
  const [pair] = c.split(';')
  const i = pair.indexOf('=')
  if (i > 0) cookies[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
}
const cookieHeader = () => Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')

async function login() {
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`)
  for (const c of csrfRes.headers.getSetCookie?.() ?? []) setCookie(c)
  const { csrfToken } = await csrfRes.json()
  const body = new URLSearchParams({ csrfToken, email: 'admin@dimarclub.com', password: 'dimar123', json: 'true' })
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie: cookieHeader() },
    body,
    redirect: 'manual',
  })
  for (const c of res.headers.getSetCookie?.() ?? []) setCookie(c)
  if (![200, 302].includes(res.status)) throw new Error(`login falló HTTP ${res.status}`)
  console.error('login ok')
}

await login()

// 1) usuarios
const users = await fetch(`${BASE}/api/users`, { headers: { cookie: cookieHeader() } }).then(r => r.json())
const uHits = (Array.isArray(users) ? users : []).filter(u => JSON.stringify(u).toLowerCase().includes(q))
console.log('== USUARIOS que contienen', JSON.stringify(q), ':', uHits.length)
for (const u of uHits) console.log(JSON.stringify(u))

// 2) proveedores (público)
const sups = await fetch(`${BASE}/api/suppliers`).then(r => r.json())
const sHits = (Array.isArray(sups) ? sups : []).filter(s => JSON.stringify(s).toLowerCase().includes(q))
console.log('== PROVEEDORES que contienen', JSON.stringify(q), ':', sHits.length)
for (const s of sHits) {
  console.log(JSON.stringify({
    supplierId: s.id, companyName: s.companyName, category: s.category, city: s.city,
    verified: s.verified, user: s.user, emailUsuario: s.user?.email,
  }))
}
