# Matemática del modelo: bolsos personalizados + aportes en materiales al 5% mensual compuesto

print("=" * 60)
print("1) ESCALERA DE PRECIOS BOLSO PERSONALIZADO (costo $2.50)")
print("=" * 60)
cost = 2.50
ladder = [(100, 4.90), (300, 4.75), (500, 4.55), (1000, 4.20)]
for qty, price in ladder:
    m_unit = price - cost
    m_pct = m_unit / price * 100
    total = qty * price
    print(f"{qty:>5} bolsos | ${price:.2f}/u | utilidad ${m_unit:.2f}/u ({m_pct:.1f}%) | utilidad paquete ${m_unit*qty:,.2f}")

print()
print("Si la venta pasa por el marketplace (comisiones de red 9% = 3% x 3 niveles):")
for qty, price in ladder:
    total = qty * price
    red = total * 0.09
    neto = total - red - qty * cost
    print(f"{qty:>5} bolsos | bruto ${total:,.2f} | red ${red:,.2f} | neto tras costo y red ${neto:,.2f} (${neto/qty:.2f}/bolso)")

print()
print("Sin tarjeta en volumen (-$0.11 costo): costo pasa a $2.39")
for qty, price in ladder:
    m_unit = price - 2.39
    print(f"{qty:>5} bolsos a ${price:.2f}: utilidad ${m_unit:.2f}/u -> paquete ${m_unit*qty:,.2f}")

print()
print("=" * 60)
print("2) APORTE EN MATERIALES AL 5% MENSUAL COMPUESTO")
print("=" * 60)
print(f"{'Mes':>4} | factor | $100 aportados valen")
for m in [1, 2, 3, 6, 9, 12, 18, 24]:
    print(f"{m:>4} | {1.05**m:>6.4f} | ${100*1.05**m:>8.2f}")

eff = (1.05**12 - 1) * 100
print(f"\n5% mensual compuesto = {eff:.2f}% ANUAL efectivo")
print(f"Duplicación del compromiso: ln2/ln1.05 = {__import__('math').log(2)/__import__('math').log(1.05):.2f} meses")

eq = (2.0**(1/12) - 1) * 100
print(f"\nSu utilidad del 100% anual equivale a {eq:.3f}% mensual compuesto")
print(f"  -> 100% anual vs 5% compuesto: {2.0:.4f} vs {1.05**12:.4f} | colchón = {(2.0-1.05**12)*100:.2f}% de la base")
print(f"  -> Escenario A (100% ANUAL): base $100 produce $200, debe ${100*1.05**12:.2f}, se queda ${200-100*1.05**12:.2f}")
print(f"  -> Escenario B (100% POR SEMESTRE, x2 cada 6m): base $100 produce $400 en 12m, debe ${100*1.05**12:.2f}, se queda ${400-100*1.05**12:.2f}")

print()
print("Alternativas si el colchón anual se ve delgado:")
print(f"  5% mensual SIMPLE 12m:  x{1+0.05*12:.2f}  = {60:.0f}% anual")
print(f"  4% mensual COMPUESTO:   x{1.04**12:.4f} = {(1.04**12-1)*100:.2f}% anual")
print(f"  3% mensual COMPUESTO:   x{1.03**12:.4f} = {(1.03**12-1)*100:.2f}% anual")

print()
print("=" * 60)
print("3) EJEMPLO CON COBRE REAL (Guayaquil ~$4.45/lb = ~$9.81/kg)")
print("=" * 60)
kg_cobre = 10
valor = kg_cobre * 4.45 * 2.20462
print(f"Socio aporta {kg_cobre} kg de cobre brillante -> valoración de entrada ~${valor:.2f}")
for m in [6, 12, 24]:
    print(f"  A los {m:>2} meses compuestos: debe ${valor*1.05**m:,.2f}")
