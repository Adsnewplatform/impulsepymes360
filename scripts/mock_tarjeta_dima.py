#!/usr/bin/env python3
"""Maqueta visual de la tarjeta de afiliado con Dima (medidas reales en mm, escala 12px/mm)."""
from PIL import Image, ImageDraw, ImageFont

S = 12  # px por mm
W, H = int(85.6 * S), int(54 * S)

card = Image.new('RGB', (W, H), '#0B1120')
d = ImageDraw.Draw(card)

# Borde esmeralda 0.6mm
bw = int(0.6 * S)
d.rounded_rectangle([bw//2, bw//2, W-1-bw//2, H-1-bw//2], radius=int(3.2*S), outline='#0D9488', width=bw)

pad_x, pad_y = int(4*S), int(2.6*S)
gap = int(1.6*S)

def font(sz, bold=True):
    p = f'/usr/share/fonts/truetype/dejavu/DejaVuSans{"-Bold" if bold else ""}.ttf'
    return ImageFont.truetype(p, sz)

# ---------- Header ----------
hdr_h = int(4.5 * S)
y0 = pad_y
f_logo = font(int(3.4*S))
w_dimar = d.textlength('DIMAR', font=f_logo)
d.text((pad_x, y0), 'DIMAR', font=f_logo, fill='#2DD4BF')
d.text((pad_x + w_dimar, y0), 'CLUB', font=f_logo, fill='#FBBF24')
f_tag = font(int(2.1*S), bold=False)
tag = 'Dima te ayuda a encontrarlo'
d.text((W - pad_x - d.textlength(tag, font=f_tag), y0 + int(0.6*S)), tag, font=f_tag, fill='#94A3B8')

# ---------- Fila central ----------
mid_y = y0 + hdr_h + gap
foot_h = int(3.5 * S)
mid_h = H - pad_y*2 - hdr_h - foot_h - gap*2

# Dima (26mm ancho, alto completo de la fila, esquinas redondeadas)
dima_w = int(26 * S)
dima = Image.open('/home/z/my-project/download/dima-card.jpg')
# cover crop al ratio del panel
pw, ph = dima_w, mid_h
ratio_panel, ratio_img = pw/ph, dima.width/dima.height
if ratio_img > ratio_panel:  # recortar ancho
    nw = int(dima.height * ratio_panel)
    x0 = (dima.width - nw)//2
    dima = dima.crop((x0, 0, x0+nw, dima.height))
else:
    nh = int(dima.width / ratio_panel)
    ym = (dima.height - nh)//2
    dima = dima.crop((0, ym, dima.width, ym+nh))
dima = dima.resize((pw, ph))
# marco + esquinas
mask = Image.new('L', (pw, ph), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, pw, ph], radius=int(1.8*S), fill=255)
card.paste(dima, (pad_x, mid_y), mask)
d.rounded_rectangle([pad_x, mid_y, pad_x+pw, mid_y+ph], radius=int(1.8*S), outline='#1E293B', width=int(0.3*S))

# QR (20mm) en caja blanca, a la derecha
qr = int(20 * S)
box = qr + int(1.2*S)*2
bx = W - pad_x - box
by = mid_y + (mid_h - box)//2
d.rounded_rectangle([bx, by, bx+box, by+box], radius=int(1.2*S), fill='#FFFFFF')
# QR falso (patron)
qd = ImageDraw.Draw(card)
cell = qr // 21
qx, qy = bx + int(1.2*S), by + int(1.2*S)
import random
random.seed(7)
for r in range(21):
    for c in range(21):
        if random.random() < 0.45:
            qd.rectangle([qx+c*cell, qy+r*cell, qx+(c+1)*cell-1, qy+(r+1)*cell-1], fill='#000000')
for (r0, c0) in [(0,0),(0,14),(14,0)]:  # ojos del QR
    qd.rectangle([qx+c0*cell, qy+r0*cell, qx+(c0+7)*cell, qy+(r0+7)*cell], outline='#000000', width=cell)
    qd.rectangle([qx+(c0+2)*cell, qy+(r0+2)*cell, qx+(c0+4)*cell, qy+(r0+4)*cell], fill='#000000')

# ---------- Footer ----------
fy = H - pad_y - foot_h
f_foot = font(int(2.2*S))
d.text((pad_x, fy), 'Regalo de Ana Mendoza', font=f_foot, fill='#F1F5F9')
code = 'ANA-002'
d.text((W - pad_x - d.textlength(code, font=f_foot), fy), code, font=f_foot, fill='#2DD4BF')

card.save('/tmp/render/tarjeta-preview.png')
print('OK', card.size)
