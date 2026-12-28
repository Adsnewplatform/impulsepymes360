#!/usr/bin/env python3
"""Maqueta tarjeta de afiliado: poster completo de Dima de fondo + QR en el cuadro blanco (12px/mm)."""
from PIL import Image, ImageDraw, ImageFont

S = 12  # px por mm
W, H = int(85.6 * S), int(54 * S)  # 1027 x 648

card = Image.new('RGB', (W, H), '#0B1120')

# Fondo: poster completo pre-cortado al ratio de la tarjeta (cover sin recorte apreciable)
fondo = Image.open('/home/z/my-project/public/images/dima/dima-card.jpg')
scale = max(W / fondo.width, H / fondo.height)
fw, fh = int(fondo.width * scale) + 1, int(fondo.height * scale) + 1
fondo = fondo.resize((fw, fh), Image.LANCZOS)
fx, fy = (W - fw) // 2, (H - fh) // 2
card.paste(fondo.crop((fx if fx < 0 else 0, fy if fy < 0 else 0,
                       fx + W if fx < 0 else fw, fy + H if fy < 0 else fh), (0, 0)) if False else
           fondo.crop((-fx, -fy, -fx + W, -fy + H)) if (fx < 0 or fy < 0) else fondo, (0, 0))

d = ImageDraw.Draw(card)

def font(sz, bold=True):
    p = f'/usr/share/fonts/truetype/dejavu/DejaVuSans{"-Bold" if bold else ""}.ttf'
    return ImageFont.truetype(p, sz)

# ---------- QR falso dentro del cuadro blanco del poster ----------
qr_mm, qx_mm, qy_mm = 16.5, 14.1, 19.3
qr = int(qr_mm * S)
qx, qy = int(qx_mm * S), int(qy_mm * S)
d.rectangle([qx, qy, qx + qr, qy + qr], fill='#FFFFFF')
import random
random.seed(7)
cell = qr // 21
for r in range(21):
    for c in range(21):
        if random.random() < 0.45:
            d.rectangle([qx + c * cell, qy + r * cell, qx + (c + 1) * cell - 1, qy + (r + 1) * cell - 1], fill='#000000')
for (r0, c0) in [(0, 0), (0, 14), (14, 0)]:  # ojos del QR
    d.rectangle([qx + c0 * cell, qy + r0 * cell, qx + (c0 + 7) * cell, qy + (r0 + 7) * cell], outline='#000000', width=cell)
    d.rectangle([qx + (c0 + 2) * cell, qy + (r0 + 2) * cell, qx + (c0 + 4) * cell, qy + (r0 + 4) * cell], fill='#000000')

# ---------- Nombre + codigo dentro del cuadro, debajo del QR ----------
bx0, bw = int(10.3 * S), int(24.1 * S)
f_name = font(int(1.8 * S))
name = 'Regalo de Ana Mendoza'
nw = d.textlength(name, font=f_name)
if nw > bw:  # ellipsis como en CSS
    while d.textlength(name + '…', font=f_name) > bw and len(name) > 4:
        name = name[:-1]
    name += '…'
d.text((bx0 + (bw - d.textlength(name, font=f_name)) / 2, int(36.4 * S)), name, font=f_name, fill='#0B1120')
code = 'ANA-002'
f_code = font(int(2.4 * S))
d.text((bx0 + (bw - d.textlength(code, font=f_code)) / 2, int(38.9 * S)), code, font=f_code, fill='#0D9488')

# ---------- DIMARCLUB abajo derecha con sombra ----------
f_brand = font(int(2 * S))
brand_x = W - int(3 * S) - d.textlength('DIMARCLUB', font=f_brand)
brand_y = H - int(1.6 * S) - int(2 * S)
d.text((brand_x + 1, brand_y + 1), 'DIMARCLUB', font=f_brand, fill=(11, 17, 32))
w_dimar = d.textlength('DIMAR', font=f_brand)
d.text((brand_x, brand_y), 'DIMAR', font=f_brand, fill='#F1F5F9')
d.text((brand_x + w_dimar, brand_y), 'CLUB', font=f_brand, fill='#FBBF24')

# ---------- Borde esmeralda 0.6mm encima de todo ----------
bw2 = int(0.6 * S)
d.rounded_rectangle([bw2 // 2, bw2 // 2, W - 1 - bw2 // 2, H - 1 - bw2 // 2], radius=int(3.2 * S), outline='#0D9488', width=bw2)

card.save('/tmp/render/tarjeta-preview.png')
print('OK', card.size)
