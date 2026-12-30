#!/usr/bin/env node
// Crea el WebExpress para Solutec usando el endpoint admin existente
// POST /api/admin/web-express { supplierId } (no toca al usuario, por eso no hay conflicto de email)
const BASE = 'https://dimarclub.com'
const SUPPLIER_ID = 'cmy93f9o30002jv07y8lijxfe'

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
    body, redirect: 'manual',
  })
  for (const c of res.headers.getSetCookie?.() ?? []) setCookie(c)
  if (![200, 302].includes(res.status)) throw new Error(`login fallo HTTP ${res.status}`)
  console.error('login ok')
}

await login()
const res = await fetch(`${BASE}/api/admin/web-express`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', cookie: cookieHeader() },
  body: JSON.stringify({
    supplierId: SUPPLIER_ID,
    template: 'modern',
    primaryColor: '#0d9488', // teal Dimarclub
    accentColor: '#d97706',  // amber Dimarclub
  }),
})
const data = await res.json().catch(() => ({}))
console.log('crear sitio ->', res.status, JSON.stringify(data, null, 1))

// verificacion: estado del supplier y sitio publico
const estado = await fetch(`${BASE}/api/admin/web-express`, { headers: { cookie: cookieHeader() } }).then(r => r.json())
const s = (estado.suppliers || []).find(x => x.supplierId === SUPPLIER_ID)
console.log('estado tras crear:', JSON.stringify(s, null, 1))

if (s?.websiteUrl) {
  const pub = await fetch(s.websiteUrl, { redirect: 'manual' })
  console.log('sitio publico ->', s.websiteUrl, 'HTTP', pub.status)
}
