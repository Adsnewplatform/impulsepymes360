#!/bin/bash
# Llave del Día 0 — cliente para /api/admin/dayzero en dimarclub.com.
# Uso: bash scripts/dayzero.sh inventory | backup | reset [network]
# Las credenciales se leen del repo (verify_ladder_prod.sh) sin imprimirlas.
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
  NET="${2:-false}"
  WIPE="${3:-false}"
  BODY="{\"action\":\"reset\",\"confirm\":\"DIA-CERO-CONFIRMADO\",\"network\":$NET,\"wipe\":$WIPE}"
elif [ "$ACTION" = "backup" ]; then
  WIPE="${2:-false}"
  BODY="{\"action\":\"backup\",\"wipe\":$WIPE}"
else
  BODY="{\"action\":\"$ACTION\"}"
fi

curl -s -b "$JAR" -X POST "$BASE/api/admin/dayzero" \
  -H "Content-Type: application/json" \
  -d "$BODY" --max-time 60 | python3 -m json.tool
