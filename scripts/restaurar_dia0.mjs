#!/usr/bin/env node
// Restaura el contenido del marketplace (proveedores, productos, webs, grilla,
// ofertas, cuentas) desde un respaldo pre-Día 0. Las transacciones y el dinero
// NO se restauran: el servidor aplica transforms que dejan métricas y saldos
// en cero y la red de referidos vacía.
//
// Uso: node scripts/restaurar_dia0.mjs [ruta-del-respaldo.json]
//   (por defecto usa download/respaldo-total-pre-dia0.json)

const BASE = 'https://dimarclub.com'
const ALLOW = [
  'User', 'Supplier', 'SupplierBranch', 'Provider', 'WebsiteExpress', 'Product',
  'Offer', 'QRCode', 'GridSpace', 'Courier', 'CooperativeAccount', 'AutomationRule',
]
const backupPath = process.argv[2] || 'download/respaldo-total-pre-dia0.json'

import fs from 'node:fs'

const dump = JSON.parse(fs.readFileSync(backupPath, 'utf8'))
const tables = dump.tables || {}
const payload = {}
for (const t of ALLOW) {
  if (Array.isArray(tables[t]) && tables[t].length > 0) payload[t] = tables[t]
}
const resumen = Object.entries(payload).map(([t, rows]) => `${t}:${rows.length}`).join(', ')
console.error(`respaldo: ${backupPath} (exportado ${dump.exportedAt})`)
console.error(`tablas a restaurar: ${resumen}`)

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
  const body = new URLSearchParams({
    csrfToken, email: 'admin@dimarclub.com', password: 'dimar123', json: 'true',
  })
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
let ok = true
for (const [name, rows] of Object.entries(payload)) {
  const kb = Math.round(JSON.stringify(rows).length / 1024)
  process.stderr.write(`restaurando ${name} (${rows.length} filas, ${kb} KB)... `)
  try {
    const res = await fetch(`${BASE}/api/admin/dayzero`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', cookie: cookieHeader() },
      body: JSON.stringify({ action: 'restore', confirm: 'RESTAURAR-CONTENIDO', tables: { [name]: rows } }),
      maxDuration: 120,
    })
    const json = await res.json().catch(() => ({}))
    const r = json.restored?.[name]
    if (res.ok && json.ok !== false && !r?.error) {
      console.log(`ok (insertadas ${r?.inserted ?? '?'}, ya existían ${r?.skippedExisting ?? 0})`)
    } else {
      ok = false
      console.log(`FALLO HTTP ${res.status} ${r?.error ?? json.error ?? ''}`)
    }
  } catch (e) {
    ok = false
    console.log(`ERROR ${e.message}`)
  }
}
console.log(ok ? 'RESTAURACIÓN COMPLETA' : 'RESTAURACIÓN CON ERRORES (revisar arriba)')
process.exit(ok ? 0 : 1)
