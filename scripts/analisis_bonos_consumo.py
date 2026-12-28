# Análisis: bonos de consumo sobre el combo bolso+tarjeta Dima ($5)
PRECIO = 5.0
COSTO = 2.50
COMPONENTES = {"tela": 0.87, "dtf": 0.00045, "cocida": 1.00, "tarjeta": 0.11}
COM_PCT = 0.03 * 3  # 3% por nivel x 3 niveles sobre el subtotal (como el marketplace)
BONOS = [(50, 10), (100, 20), (150, 30)]

print("=== 1. Validación de costos (segunda pasada) ===")
s = sum(COMPONENTES.values())
print(f"Componentes directos: ${s:.4f} -> overhead implícito dentro de los $2.50: ${COSTO - s:.4f}")
print(f"Utilidad bruta por combo: ${PRECIO - COSTO:.2f}  (markup {100*(PRECIO-COSTO)/COSTO:.0f}% sobre costo, margen {100*(PRECIO-COSTO)/PRECIO:.0f}% sobre precio)")
for k, v in COMPONENTES.items():
    print(f"  {k}: ${v:.5f} = {100*v/COSTO:.1f}% del costo")

print("\n=== 2. La escala de bonos es un 20% de devolución sobre el consumo ===")
for gasto, bono in BONOS:
    combos = gasto / PRECIO
    print(f"Gasto ${gasto} ({combos:.0f} combos) -> bono ${bono} = {100*bono/gasto:.0f}%  | precio efectivo por combo: ${PRECIO - bono/combos:.2f}")

print("\n=== 3. Flujo mensual por afiliado nivel 1 (10 combos = $50) ===")
gasto = 50.0
prod = COSTO * 10
com = COM_PCT * gasto
bono = 10.0
print(f"Producción 10 combos: ${prod:.2f} | comisiones 9% a su red: ${com:.2f}")
for nombre, match in [("Interp. A: 3% TOTAL del bono repartido en la red (1%/nivel)", 0.03),
                      ("Interp. B: 3% POR NIVEL, como el marketplace (9% total)", 0.09),
                      ("Interp. C: 3% solo al N1", 0.03)]:
    m = bono * match
    neto = gasto - prod - com - bono - m
    print(f"{nombre}: match ${m:.2f} -> ecosistema neto ${neto:.2f} ({100*neto/gasto:.1f}% del gasto, ${neto/10:.2f} por combo)")
print(f"Sin bono: ecosistema neto ${gasto-prod-com:.2f} ({100*(gasto-prod-com)/gasto:.0f}%)")
print(f"Lo que recibe el padrino por CADA afiliado nivel 1 activo: comisiones ${com:.2f} + match ${bono*0.03:.2f} (A/C) o ${bono*0.09:.2f} (B)")

print("\n=== 4. Ejemplo María: 10 combos propios + 8 directos x 10 combos ===")
mis, directos, combos_directo = 10, 8, 10
gasto_propio = mis * PRECIO
bono_propio = 10.0
comision_red = 0.03 * directos * combos_directo * PRECIO
for nombre, pct in [("match A/C (3% del bono de cada directo):", 0.03), ("match B (9% del bono de cada directo):", 0.09)]:
    mv = pct * directos * bono_propio
    ingreso = bono_propio + comision_red + mv
    print(f"{nombre} ${mv:.2f} -> ingreso total de María ${ingreso:.2f}/mes | material le cuesta neto ${gasto_propio - ingreso:.2f}/mes")

print("\n=== 5. Escalas (suponiendo todos en nivel 1, matching 3% total) ===")
print(f"{'afiliados':>9} {'combos/mes':>10} {'ventas':>8} {'producción':>10} {'bonos':>7} {'red 9%':>7} {'match':>6} {'neto':>8}")
for n in (100, 250, 500, 1000):
    v = n * 50
    p, b, c, m = 0.5*v, 0.2*v, 0.09*v, 0.006*v
    print(f"{n:>9} {n*10:>10} {v:>8.0f} {p:>10.0f} {b:>7.0f} {c:>7.0f} {m:>6.0f} {v-p-b-c-m:>8.0f}")
net_pct = 1 - 0.5 - 0.2 - 0.09 - 0.006
print(f"Neto = {100*net_pct:.1f}% de las ventas -> punto de equilibrio = costos fijos / {net_pct:.3f}")
print(f"Ej.: si fijos = $500/mes -> ventas mínimas ${500/net_pct:,.0f} = {500/net_pct/50:.0f} afiliados nivel 1")
print(f"Insumos (capital de trabajo) por 1,000 combos: tela ${0.87*1000:.0f} + cocida ${1.00*1000:.0f} + tarjetas ${0.11*1000:.0f} = ${(0.87+1.00+0.11)*1000:.0f}")

print("\n=== 6. Bono de Impulso opcional (una vez, al llegar por primera vez a nivel 1) ===")
impulso = {"N1": 2.0, "N2": 1.0, "N3": 0.5}
tot = sum(impulso.values())
print(f"Costo único por afiliado nuevo activado: ${tot:.2f}  (el afiliado deja ~$10.20 netos AL MES después)")
