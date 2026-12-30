#!/usr/bin/env node
// Fija una contrasena nueva para el proveedor Solutec y verifica que el login funciona.
// 1) login admin  2) POST /api/admin/users/<id>/password  3) login como el proveedor con la clave nueva
const BASE = 'https://dimarclub.com'
const USER_ID = process.env.TARGET_USER_ID || 'cmy93f9ng0000jv072sa7pjf3' // Solutec
const NEW_PW = process.env.NEW_PW || 'Solutec2027'
const SUPPLIER_EMAIL = 'geovanillumiquinga72@gmail.com'

const cookies = {}
const setCookie = (c) => {
  const [pair] = c.split(';')
  const i = pair.indexOf('=')
  if (i > 0) cookies[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
}
const cookieHeader = () => Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')
const clearCookies = () => { for (const k of Object.keys(cookies)) delete cookies[k] }

async function login(email, password) {
  clearCookies()
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`)
  for (const c of csrfRes.headers.getSetCookie?.() ?? []) setCookie(c)
  const { csrfToken } = await csrfRes.json()
  const body = new URLSearchParams({ csrfToken, email, password, json: 'true' })
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', cookie: cookieHeader() },
    body,
    redirect: 'manual',
  })
  for (const c of res.headers.getSetCookie?.() ?? []) setCookie(c)
  const hasSession = Object.keys(cookies).some(k => k.includes('session-token'))
  return { status: res.status, hasSession }
}

// 1) esperar a que el deploy de Vercel este vivo (el endpoint antes devuelve 404)
let deployed = false
for (let i = 0; i < 40; i++) {
  const probe = await fetch(`${BASE}/api/admin/users/${USER_ID}/password`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  if (probe.status !== 404) { deployed = true; console.error(`endpoint vivo (HTTP ${probe.status}) tras ${i * 10}s`); break }
  console.error(`esperando deploy... (${i * 10}s)`)
  await new Promise(r => setTimeout(r, 10000))
}
if (!deployed) { console.error('el deploy no aparecio en 6-7 min'); process.exit(1) }

// 2) login admin
const adminLogin = await login('admin@dimarclub.com', 'dimar123')
if (!adminLogin.hasSession) { console.error('login admin fallo', adminLogin); process.exit(1) }
console.error('login admin ok')

// 3) fijar contrasena nueva
const res = await fetch(`${BASE}/api/admin/users/${USER_ID}/password`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', cookie: cookieHeader() },
  body: JSON.stringify({ password: NEW_PW }),
})
const data = await res.json().catch(() => ({}))
console.log('reset ->', res.status, JSON.stringify(data))
if (res.status !== 200) process.exit(1)

// 4) verificar: login como el proveedor con la clave nueva
const supLogin = await login(SUPPLIER_EMAIL, NEW_PW)
console.log('login proveedor con clave nueva ->', JSON.stringify(supLogin))
if (supLogin.hasSession && [200, 302].includes(supLogin.status)) {
  console.log('VERIFICADO: ' + SUPPLIER_EMAIL + ' ya entra con la contrasena nueva')
} else {
  console.log('OJO: el login del proveedor no devolvio sesion; revisar')
  process.exit(1)
}
