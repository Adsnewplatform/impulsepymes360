# Verificación del costo DTF con la explicación de la usuaria + fondo CPA
# Datos de ella: metro de DTF = $9; impresión Dima en el bolso ~10x5 cm; rollo de 1 m de ancho -> 10,000 cm2 por metro

dtf_cm2 = 9 / 10000          # $ por cm2
area = 10 * 5                # cm2 de la impresión
dtf_img = dtf_cm2 * area
print(f"Costo DTF por cm2: ${dtf_cm2:.4f}")
print(f"Área de la impresión: {area} cm2")
print(f"Costo DTF por imagen: ${dtf_img:.4f}")

COMPONENTES = {"tela": 0.87, "dtf (50 cm2)": dtf_img, "cocida": 1.00, "tarjeta": 0.11}
COSTO = 2.50
s = sum(COMPONENTES.values())
print(f"\nComponentes directos: ${s:.4f} -> overhead implícito en los $2.50: ${COSTO - s:.4f}")
print(f"Utilidad bruta por combo: ${5 - COSTO:.2f} (markup {100*(5-COSTO)/COSTO:.0f}% sobre costo, margen {100*(5-COSTO)/5:.0f}% sobre precio)")
for k, v in COMPONENTES.items():
    print(f"  {k}: ${v:.4f} = {100*v/COSTO:.1f}% del costo")

# Sensibilidad: si el rollo fuera más angosto que 1 metro
for ancho in (0.60, 0.30):
    costo = 9 / (100 * ancho * 100) * area
    print(f"[hipotético] rollo de {int(ancho*100)} cm de ancho -> ${costo:.4f} por imagen")

# Fondo disponible para CPA por combo vendido (sin bonos)
neto_combo = 5 - 2.50 - 0.45   # precio - producción - comisiones 9% a la red
print(f"\nNeto del ecosistema por combo vendido: ${neto_combo:.2f} ({100*neto_combo/5:.0f}% del precio)")
for n in (100, 250, 500, 1000):
    combos = n * 10
    print(f"  {n:>4} afiliados x 10 combos = {combos:>5,} combos/mes -> fondo CPA disponible ~${neto_combo*combos:>8,.0f}/mes")
