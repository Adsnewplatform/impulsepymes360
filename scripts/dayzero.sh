#!/bin/bash
# Llave del Día 0 (v4) — cliente para /api/admin/dayzero en dimarclub.com.
# Uso: bash scripts/dayzero.sh inventory | backup | reset
#   inventory : conteos de dinero/números + contenido del marketplace
#   backup    : descarga respaldo completo (piping a un archivo recomendado)
#   reset     : pone en CERO solo dólares y números (proveedores/productos/
#               usuarios NUNCA se tocan). Pide frase DIA-CERO-CONFIRMADO.
# Para restaurar contenido desde un respaldo usa: node scripts/restaurar_dia0.mjs
set -e
BASE="https://dimarclub.com"
JAR=/tmp/dia0_cookies.txt
ACTION="${1:-inventory}"
rm -f "$JAR"

CSRF=$(curl -s -c "$JAR" "$BASE/api/auth/csrf" | python3 -c "import sys,json;print(json.load(sys.stdin)['csrfToken'])")
CODE=$(curl -s -b "$JAR" -c "$JAR" -o /dev/null -w "%{http_code}" \
  -X POST "$BASE/api/auth/callback/credentials" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "csrfToken=$CSRF" \
  --data-urlencode "email=admin@dimarclub.com" \
  --data-urlencode "password=dimar123" \
  --data-urlencode "json=true")
if [ "$CODE" != "200" ] && [ "$CODE" != "302" ]; then echo "LOGIN FALLO HTTP $CODE"; exit 1; fi
echo "login ok (HTTP $CODE)" >&2

if [ "$ACTION" = "reset" ]; then
  BODY='{"action":"reset","confirm":"DIA-CERO-CONFIRMADO"}'
elif [ "$ACTION" = "backup" ]; then
  BODY='{"action":"backup"}'
else
  BODY="{\"action\":\"$ACTION\"}"
fi

curl -s -b "$JAR" -X POST "$BASE/api/admin/dayzero" \
  -H "Content-Type: application/json" \
  -d "$BODY" --max-time 120 | python3 -m json.tool
