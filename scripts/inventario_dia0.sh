#!/bin/bash
# Inventario para el Día 0: cuenta qué datos no-cero hay en producción.
# La URL de conexión se lee de PRODUCTION.md y JAMÁS se imprime.
set -e
cd /home/z/my-project
DB_URL=$(grep -m1 -oE 'postgres(ql)?://[^" ]+' PRODUCTION.md)
if [ -z "$DB_URL" ]; then echo "ERROR: no hay URL en PRODUCTION.md"; exit 1; fi

# Verificar herramientas disponibles
if command -v psql >/dev/null 2>&1; then
  BIN=psql
else
  # fallback: usar Prisma via node con @prisma/client ya instalado
  BIN=prisma-node
fi

if [ "$BIN" = "psql" ]; then
  export PGSSLROOTCERT="" 2>/dev/null || true
  q() { psql "$DB_URL" -t -A -c "$1" 2>&1 | head -40; }
  echo "== USUARIOS por rol =="
  q "SELECT role, COUNT(*) FROM \"User\" GROUP BY role ORDER BY COUNT(*) DESC;"
  echo "== USUARIOS con sponsor (red activa) =="
  q "SELECT COUNT(*) FROM \"User\" WHERE \"sponsorId\" IS NOT NULL;"
  echo "== PEDIDOS por estado =="
  q "SELECT status, COUNT(*) FROM \"Order\" GROUP BY status;"
  echo "== PAGOS =="
  q "SELECT COUNT(*) FROM \"Payment\";"
  echo "== COMISIONES =="
  q "SELECT COUNT(*) FROM \"Commission\";"
  echo "== ESCANEOS RefHit =="
  q "SELECT code, COUNT(*) FROM \"RefHit\" GROUP BY code ORDER BY COUNT(*) DESC LIMIT 15;"
  echo "== ESCANEOS totales =="
  q "SELECT COUNT(*) FROM \"RefHit\";"
  echo "== CARRITOS =="
  q "SELECT COUNT(*) FROM \"Cart\";"
  echo "== ENTREGAS =="
  q "SELECT COUNT(*) FROM \"Delivery\";"
  echo "== POSTULACIONES Application =="
  q "SELECT COUNT(*) FROM \"Application\";"
  echo "== SOCIOS Partner / aportes =="
  q "SELECT COUNT(*) FROM \"Partner\";"
  q "SELECT COUNT(*) FROM \"PartnerContribution\";"
  echo "== PRODUCTOS por estado =="
  q "SELECT status, COUNT(*) FROM \"Product\" GROUP BY status;"
  echo "== SUSCRIPCIONES =="
  q "SELECT COUNT(*) FROM \"Subscription\";"
  echo "== SUBSCRIBERS email =="
  q "SELECT COUNT(*) FROM \"EmailSubscriber\";"
else
  echo "psql no disponible — usar node"
fi
