#!/usr/bin/env python3
"""Finalización en producción dimarclub.com:
1) Espera a que el deploy nuevo esté vivo (void-deposit existe -> 401 unauth)
2) Login admin (NextAuth credentials)
3) Bootstrap de los 4 paquetes de bolsos (precio por paquete, ACTIVE)
4) Verifica productos publicados en la tienda
5) Anula el DEPOSIT de prueba ($100) que creó el route viejo
6) Verifica cuenta cooperativa limpia + precios de materiales + dinero bloqueado
"""
import json, sys, time, urllib.request, urllib.error, urllib.parse, http.cookiejar

BASE = 'https://dimarclub.com'
cj = http.cookiejar.CookieJar()
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

def req(path, data=None, method=None, form=False):
    """Returns (status, parsed_json_or_None)."""
    url = BASE + path
    body = None
    if data is not None:
        if form:
            body = urllib.parse.urlencode(data).encode()
        else:
            body = json.dumps(data).encode()
    r = urllib.request.Request(url, data=body, method=method or ('POST' if body else 'GET'))
    if body and not form:
        r.add_header('Content-Type', 'application/json')
    if body and form:
        r.add_header('Content-Type', 'application/x-www-form-urlencoded')
    try:
        with op.open(r, timeout=30) as resp:
            raw = resp.read().decode()
            try:
                return resp.status, json.loads(raw)
            except Exception:
                return resp.status, None
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, None

# ---------- 1. Esperar deploy ----------
print('== 1. Esperando deploy nuevo (poll cada 60s, max 30 min) ==')
live = False
for i in range(60):
    st, d = req('/api/cooperative/admin/void-deposit', data={}, method='POST')
    if st == 401:
        print(f'   intento {i+1}: deploy VIVO (401 unauth en void-deposit)')
        live = True
        break
    print(f'   intento {i+1}: HTTP {st} {str(d)[:60]} (build en cola, esperando)')
    time.sleep(60)
if not live:
    sys.exit('TIMEOUT: el deploy no salió en 60 min')

# ---------- 2. Login admin ----------
print('== 2. Login admin ==')
st, d = req('/api/auth/csrf')
csrf = d.get('csrfToken')
st, _ = req('/api/auth/callback/credentials', data={
    'csrfToken': csrf, 'email': 'admin@dimarclub.com', 'password': 'dimar123', 'json': 'true'
}, method='POST', form=True)
st, me = req('/api/auth/me')
u = (me or {}).get('user', me or {})
print(f"   me: {u.get('name')} / {u.get('role')}")
if u.get('role') != 'ADMIN':
    sys.exit('login fallo')

# ---------- 3. Bootstrap paquetes ----------
print('== 3. Bootstrap paquetes de bolsos ==')
st, d = req('/api/products/bootstrap-publibags')
print(f'   HTTP {st}')
for r in (d or {}).get('results', []):
    print('   -', r)
if not (d or {}).get('ok'):
    print('   RESPUESTA:', d)
    sys.exit('bootstrap fallo')

# ---------- 4. Productos publicados ----------
print('== 4. Productos ACTIVE en la tienda ==')
st, prods = req('/api/products?q=Personalizados&limit=50')
ladder = [p for p in (prods or []) if 'bolso-personalizado' in p.get('slug', '')]
for p in ladder:
    print(f"   {p.get('sku','-'):16} {p['name'][:46]:48} ${p['price']:>9,.2f}  {p['status']}")
ok_prices = sorted(p['price'] for p in ladder) == [490, 1425, 2275, 4200]
print('   ESCALERA OK' if ok_prices and len(ladder) == 4 else '   REVISAR PRECIOS')

# ---------- 5. Anular DEPOSIT de prueba ----------
print('== 5. Anulando DEPOSIT de prueba ($100) ==')
st, acct = req('/api/cooperative')
txs = (acct or {}).get('transactions', [])
deps = [t for t in txs if t.get('type') == 'DEPOSIT' and t.get('status') == 'COMPLETED']
print(f"   balance antes: ${(acct or {}).get('balance', 0):,.2f} | totalContributed: ${(acct or {}).get('totalContributed', 0):,.2f} | DEPOSITs activos: {len(deps)}")
for t in deps:
    st, r = req('/api/cooperative/admin/void-deposit', data={'transactionId': t['id']}, method='POST')
    print(f"   anular {t['id'][-6:]} (${t['amount']:,.2f}): HTTP {st} -> {str((r or {}).get('transaction', {}).get('status'))}")

st, acct2 = req('/api/cooperative')
print(f"   balance despues: ${(acct2 or {}).get('balance', 0):,.2f} | totalContributed: ${(acct2 or {}).get('totalContributed', 0):,.2f}")
for t in (acct2 or {}).get('transactions', [])[:5]:
    print(f"   tx {t['type']:10} ${t['amount']:>8,.2f} {t['status']:9} {str(t.get('description'))[:70]}")

# ---------- 6. Precios materiales + dinero bloqueado ----------
print('== 6. Precios de materiales (seed publico) ==')
st, prices = req('/api/cooperative/material')
for m in (prices or []):
    print(f"   {m['materialType']:14} {m['name']:20} ${m['unitPrice']:>6}/{m['unit']}")

print('== 7. Dinero bloqueado (esperado 403) ==')
st, d = req('/api/cooperative/deposit', data={'amount': 50}, method='POST')
print(f'   POST /api/cooperative/deposit -> HTTP {st} | policy: {(d or {}).get("policy")}')

print('FIN')
