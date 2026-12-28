# Economía completa del sobre de mensajería ($2) con el pago real del mensajero
PRECIO = 2.00
RED = PRECIO * 0.03 * 3          # 0.18 a la red (3% x 3 niveles)

print("=== Reparto del sobre de $2 ===")
for tarifa, nota in ((0.75, "tarifa normal (<20 sobres/dia)"), (1.00, "tarifa con meta cumplida (>=20/dia)")):
    plataforma = PRECIO - RED - tarifa
    print(f"Red ${RED:.2f} + mensajero ${tarifa:.2f} -> plataforma ${plataforma:.2f} ({100*plataforma/PRECIO:.0f}% del precio)  [{nota}]")

print("\n=== Dia del mensajero (pago en efectivo, fuera del sistema) ===")
for sobres in (10, 15, 19, 20, 25, 30):
    tarifa = 1.00 if sobres >= 20 else 0.75
    print(f"{sobres:>2} sobres x ${tarifa:.2f} = ${sobres*tarifa:.2f}")
print(f"El salto de 19 a 20 sobres: de $14.25 a $20.00 -> el sobre numero 20 'vale' $5.75 extra")

print("\n=== Mes del mensajero cumpliendo la meta (20/dia) ===")
for dias in (20, 26):
    print(f"{dias} dias x $20 = ${20*dias:.2f}/mes")

print("\n=== Para la plataforma a escala (mensajeros ya en tarifa $1) ===")
for sobres_mes in (500, 1000, 2500, 5000):
    plat = sobres_mes * 0.82
    red = sobres_mes * RED
    couriers = sobres_mes / 20 / 22   # sobres/dia / meta, dias laborables
    print(f"{sobres_mes:>5} sobres/mes: plataforma ~${plat:>7,.0f} | a la red ~${red:>5,.0f} | mensajeros activos ~{couriers:.1f}")
