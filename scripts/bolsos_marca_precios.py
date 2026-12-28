# Análisis: escalera de precios bolsos con marca del cliente + aportes en materiales
COSTO_DIMA = 2.50          # combo Dima: tela 0.87 + DTF 0.045 + cocida 1.00 + tarjeta 0.11 + overhead 0.475
COSTO_BRANDED = 0.87 + 0.045 + 1.00 + 0.475   # bolso con marca del cliente: SIN tarjeta Dima ($0.11)

print("=== Costo de producción ===")
print(f"Bolso Dima (combo con tarjeta): ${COSTO_DIMA:.3f}")
print(f"Bolso con marca del cliente (sin tarjeta Dima): ${COSTO_BRANDED:.3f}")

print("\n=== Escalera de precios propuesta (100/300/500/1000) ===")
print(f"{'paquete':>8} {'precio/u':>9} {'descuento':>9} {'total':>9} {'margen/u':>9} {'margen total':>12} {'neto eco/u (con 9%)':>20}")
escalera = [(100, 4.80), (300, 4.60), (500, 4.40), (1000, 4.20)]
for q, p in escalera:
    desc = 100 * (5 - p) / 5
    total = q * p
    margen_u = p - COSTO_BRANDED
    neto_u = p * 0.91 - COSTO_BRANDED   # si el comprador tiene padrinos (9% a la red)
    print(f"{q:>8} {p:>9.2f} {desc:>8.0f}% {total:>9.0f} {margen_u:>9.2f} {q*margen_u:>12.0f} {neto_u:>20.2f}")

print("\n=== Referencia: el combo Dima de $5 sigue igual ===")
print(f"Margen combo Dima: ${5 - COSTO_DIMA:.2f} | neto ecosistema tras 9% de red: ${5*0.91 - COSTO_DIMA:.2f}")

print("\n=== Comparación de piso: $4.20 vs costo ===")
print(f"Markup sobre costo branded: {100*(4.20-COSTO_BRANDED)/COSTO_BRANDED:.0f}% | margen como % del precio: {100*(4.20-COSTO_BRANDED)/4.20:.0f}%")
print(f"Capital de insumos para 1,000 bolsos branded: tela ${0.87*1000:.0f} + cocida ${1.0*1000:.0f} + DTF ~${45:.0f} = ~${(0.87+1.0+0.045)*1000:.0f}")
