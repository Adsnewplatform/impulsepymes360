#!/bin/bash
# Verificación en producción (dimarclub.com): escalera de bolsos personalizados + módulo cooperativa
BASE="https://dimarclub.com"
JAR=/tmp/dima_cookies.txt
rm -f "$JAR"

echo "== 1. CSRF =="
CSRF=$(curl -s -c "$JAR" "$BASE/api/auth/csrf" | python3 -c "import sys,json;print(json.load(sys.stdin)['csrfToken'])")
echo "csrf ok: ${CSRF:0:10}..."

echo "== 2. Login admin =="
CODE=$(curl -s -b "$JAR" -c "$JAR" -o /dev/null -w "%{http_code}" \
  -X POST "$BASE/api/auth/callback/credentials" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "csrfToken=$CSRF" \
  --data-urlencode "email=admin@dimarclub.com" \
  --data-urlencode "password=dimar123" \
  --data-urlencode "json=true")
echo "login HTTP $CODE"

echo "== 3. /api/auth/me =="
curl -s -b "$JAR" "$BASE/api/auth/me" | python3 -c "import sys,json;d=json.load(sys.stdin);u=d.get('user',d);print(u.get('name'),'/',u.get('role'))" 2>/dev/null || echo "me fallo"

echo "== 4. Bootstrap paquetes =="
curl -s -b "$JAR" "$BASE/api/products/bootstrap-publibags" | python3 -m json.tool 2>/dev/null || echo "(no JSON - build viejo o error)"

echo "== 5. Productos ACTIVE 'Personalizados' en tienda =="
curl -s "$BASE/api/products?q=Personalizados&limit=50" | python3 -c "
import sys,json
try:
    for p in json.load(sys.stdin):
        if 'bolso-personalizado' in p['slug']:
            print(f\"{p.get('sku') or 'sin-sku':16} {p['name'][:48]:50} \${p['price']:>9,.2f}  {p['status']}\")
except Exception as e:
    print('parse error', e)"

echo "== 6. Precios materiales cooperativa (seed publico) =="
curl -s "$BASE/api/cooperative/material" | python3 -c "
import sys,json
try:
    for m in json.load(sys.stdin):
        print(f\"{m['materialType']:14} {m['name']:20} \${m['unitPrice']:>6}/{m['unit']}\")
except Exception as e:
    print('parse error', e)"

echo "== 7. Dinero BLOQUEADO (deposit debe dar 403) =="
curl -s -b "$JAR" -o /dev/null -w "POST /api/cooperative/deposit HTTP %{http_code} (esperado 403)\n" \
  -X POST "$BASE/api/cooperative/deposit" -H "Content-Type: application/json" -d '{"amount":100}'
