#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Propuesta comercial Dimarclub para Empresas — cuerpo ReportLab + fusión con portada.
Paleta: cascade recalculada sobre el hue de marca Dimarclub (teal ~175°),
con ámbar de marca como acento secundario (override de usuario para XS).
"""
import os
import sys

PDF_SKILL_DIR = "/home/z/my-project/skills/pdf"
sys.path.insert(0, os.path.join(PDF_SKILL_DIR, "scripts"))

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import inch, cm
from reportlab.lib import colors
from reportlab.lib.enums import TA_JUSTIFY, TA_LEFT, TA_CENTER
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle,
    KeepTogether, CondPageBreak,
)
from pypdf import PdfReader, PdfWriter

# ────────────────────────── Fuentes ──────────────────────────
FONT_DIR = "/usr/share/fonts"
pdfmetrics.registerFont(TTFont("NotoSerifSC", f"{FONT_DIR}/truetype/noto-serif-sc/NotoSerifSC-Regular.ttf"))
pdfmetrics.registerFont(TTFont("NotoSerifSC-Bold", f"{FONT_DIR}/truetype/noto-serif-sc/NotoSerifSC-Bold.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif", f"{FONT_DIR}/truetype/freefont/FreeSerif.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Bold", f"{FONT_DIR}/truetype/freefont/FreeSerifBold.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-Italic", f"{FONT_DIR}/truetype/freefont/FreeSerifItalic.ttf"))
pdfmetrics.registerFont(TTFont("FreeSerif-BoldItalic", f"{FONT_DIR}/truetype/freefont/FreeSerifBoldItalic.ttf"))
pdfmetrics.registerFont(TTFont("DejaVuSans", f"{FONT_DIR}/truetype/dejavu/DejaVuSansMono.ttf"))
registerFontFamily("NotoSerifSC", normal="NotoSerifSC", bold="NotoSerifSC-Bold")
registerFontFamily("FreeSerif", normal="FreeSerif", bold="FreeSerif-Bold",
                   italic="FreeSerif-Italic", boldItalic="FreeSerif-BoldItalic")
registerFontFamily("DejaVuSans", normal="DejaVuSans", bold="DejaVuSans")

from pdf import install_font_fallback  # noqa: E402
install_font_fallback()

# ──────── Cascade palette — hue de marca teal (~175°), mismo sistema de niveles ────────
# XL (S<=0.08) / L (S<=0.15) / M (S<=0.30) / S (S<=0.50) / XS (acento de marca, override usuario)
PAGE_BG       = colors.HexColor("#FFFFFF")
SECTION_BG    = colors.HexColor("#F0F7F5")   # XL tinte teal
CARD_BG       = colors.HexColor("#E8F2EF")   # L superficie
TABLE_STRIPE  = colors.HexColor("#EFF6F4")   # L franja
HEADER_FILL   = colors.HexColor("#3A6B60")   # M teal estructural (S=0.30)
COVER_BLOCK   = colors.HexColor("#33665C")
BORDER        = colors.HexColor("#C2D8D2")   # S
ICON          = colors.HexColor("#3A7A6C")   # S
ACCENT        = colors.HexColor("#0D9488")   # XS — teal de marca (override usuario)
ACCENT_2      = colors.HexColor("#D97706")   # XS — ámbar de marca (solo chips pequeños)
TEXT_PRIMARY  = colors.HexColor("#1D2B28")
TEXT_MUTED    = colors.HexColor("#5E7370")

TABLE_HEADER_COLOR = HEADER_FILL
TABLE_HEADER_TEXT  = colors.white
TABLE_ROW_EVEN     = colors.white
TABLE_ROW_ODD      = TABLE_STRIPE

# ────────────────────────── Documento ──────────────────────────
OUT_BODY = "/home/z/my-project/scripts/propuesta_cuerpo.pdf"
OUT_FINAL = "/home/z/my-project/download/Propuesta_Comercial_Dimarclub_Empresas.pdf"
COVER_PDF = "/home/z/my-project/scripts/propuesta_portada.pdf"

MARGIN = 2.1 * cm  # simétrico
doc = SimpleDocTemplate(
    OUT_BODY, pagesize=A4,
    leftMargin=MARGIN, rightMargin=MARGIN,
    topMargin=2.3 * cm, bottomMargin=2.2 * cm,
    title="Propuesta Comercial Dimarclub para Empresas",
    author="Z.ai", creator="Z.ai",
    subject="Paquete comercial del buscador Dimarclub para empresas",
)
AVAIL_W = A4[0] - 2 * MARGIN

# ────────────────────────── Estilos ──────────────────────────
h1 = ParagraphStyle("H1", fontName="FreeSerif", fontSize=16, leading=21,
                    textColor=HEADER_FILL, spaceBefore=16, spaceAfter=8)
h2 = ParagraphStyle("H2", fontName="FreeSerif", fontSize=12.5, leading=17,
                    textColor=TEXT_PRIMARY, spaceBefore=12, spaceAfter=6)
body = ParagraphStyle("Body", fontName="FreeSerif", fontSize=10.5, leading=16,
                      textColor=TEXT_PRIMARY, alignment=TA_JUSTIFY, spaceAfter=8)
body_l = ParagraphStyle("BodyL", parent=body, alignment=TA_LEFT)
bullet = ParagraphStyle("Bullet", parent=body, leftIndent=14, bulletIndent=2,
                        spaceAfter=5, alignment=TA_LEFT)
kicker = ParagraphStyle("Kicker", fontName="FreeSerif", fontSize=9, leading=13,
                        textColor=ACCENT, spaceAfter=2)
cell = ParagraphStyle("Cell", fontName="FreeSerif", fontSize=9.5, leading=13,
                      textColor=TEXT_PRIMARY, alignment=TA_LEFT)
cell_c = ParagraphStyle("CellC", parent=cell, alignment=TA_CENTER)
cell_h = ParagraphStyle("CellH", fontName="FreeSerif", fontSize=9.5, leading=13,
                        textColor=colors.white, alignment=TA_CENTER)
stat_big = ParagraphStyle("StatBig", fontName="FreeSerif", fontSize=19, leading=24,
                          textColor=ACCENT_2, alignment=TA_CENTER)
stat_lbl = ParagraphStyle("StatLbl", fontName="FreeSerif", fontSize=9.5, leading=13,
                          textColor=TEXT_MUTED, alignment=TA_CENTER)
quote = ParagraphStyle("Quote", fontName="FreeSerif-Italic", fontSize=10.5, leading=16,
                       textColor=TEXT_PRIMARY, leftIndent=24, spaceAfter=8)

H1_ORPHAN = (A4[1] - 4.5 * cm) * 0.20


def heading(text, style=h1):
    return [CondPageBreak(H1_ORPHAN), KeepTogether([Paragraph(f"<b>{text}</b>", style)])]


# ────────────────────────── Encabezado / pie ──────────────────────────
def on_page(canvas, doc_):
    canvas.saveState()
    canvas.setFont("FreeSerif", 7.5)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(MARGIN, A4[1] - 1.35 * cm, "Dimarclub para Empresas — Propuesta Comercial")
    canvas.setStrokeColor(ACCENT)
    canvas.setLineWidth(1.2)
    canvas.line(MARGIN, A4[1] - 1.55 * cm, A4[0] - MARGIN, A4[1] - 1.55 * cm)
    canvas.setFont("FreeSerif", 7.5)
    canvas.drawString(MARGIN, 1.15 * cm, "www.dimarclub.com")
    canvas.drawRightString(A4[0] - MARGIN, 1.15 * cm, f"Página {doc_.page}")
    canvas.setStrokeColor(BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN, 1.45 * cm, A4[0] - MARGIN, 1.45 * cm)
    canvas.restoreState()


# ────────────────────────── Contenido ──────────────────────────
story = []

# ── 1. Resumen ejecutivo ──
story += heading("1. Resumen ejecutivo")
story.append(Paragraph(
    "Dimarclub es el marketplace ecuatoriano que conecta a los negocios locales con clientes a través de un "
    "buscador con voz, un directorio de proveedores y una red de afiliados de tres niveles que recomienda los "
    "productos de cada empresa a nuevos compradores. La plataforma entra en operación oficial el "
    "<b>lunes 4 de enero de 2027</b>, con más de <b>100 proveedores ya registrados</b> y su infraestructura "
    "publicitaria lista, incluidas las bolsas PubliBags impresas con espacios publicitarios de 5×5 cm.", body))
story.append(Paragraph(
    "Este documento presenta el paquete comercial <b>\u201cque la encuentren\u201d</b>: una suscripción mensual "
    "que combina cuatro piezas que hoy se venden por separado en el mercado — posición en un buscador, página "
    "web propia, publicidad física impresa y estadísticas verificables. La propuesta está pensada para PyMEs y "
    "emprendimientos que necesitan que sus clientes los encuentren sin depender únicamente del boca a boca o de "
    "publicidad digital dispersa.", body))

# ── 2. El paquete completo ──
story += heading("2. El paquete completo: cuatro piezas, una sola suscripción")
story.append(Paragraph(
    "<b>Buscador Dimarclub con voz.</b> El cliente abre el buscador, habla y encuentra. Basta decir "
    "\u201czapatos deportivos en Guayaquil\u201d para que aparezcan los negocios de la categoría. Es la pieza "
    "diferencial de Dimarclub: se puede demostrar en treinta segundos frente al cliente y funciona igual de "
    "bien escrito que hablado.", body))
story.append(Paragraph(
    "<b>Directorio y página Web Express.</b> Cada empresa registrada obtiene su ficha en el directorio por "
    "categoría y, con los planes superiores, una página propia dentro de dimarclub.com (su-negocio.dimarclub.com) "
    "con fotos, video de presentación, redes sociales, horarios y botón directo de WhatsApp. Ya operan en la "
    "plataforma más de 100 páginas Web Express activas.", body))
story.append(Paragraph(
    "<b>Código QR en las bolsas PubliBags.</b> Dimarclub imprime bolsas publicitarias que se entregan en "
    "puntos de venta: cada espacio de 5×5 cm lleva el QR del negocio anunciado. El escaneo lleva al cliente "
    "directamente a la página del negocio — publicidad física con medición digital exacta.", body))
story.append(Paragraph(
    "<b>Red de afiliados que promociona su negocio.</b> La red de afiliados de tres niveles de Dimarclub gana "
    "comisión cuando una venta se concreta, por lo que cada afiliado tiene incentivo directo para recomendar y "
    "compartir los productos de las empresas registradas. El negocio no paga nada por esa promoción: la comisión "
    "nace de la venta realizada.", body))

# ── 3. Cómo funciona ──
story += heading("3. Cómo funciona: de la firma a los resultados en tres pasos")
story.append(Paragraph("<b>Paso 1 — Registro y verificación.</b> La empresa envía sus datos básicos (nombre, "
                       "categoría, contacto) y Dimarclub verifica y crea su ficha en el directorio. El proceso "
                       "toma menos de un día hábil.", bullet))
story.append(Paragraph("<b>Paso 2 — Configuración de su página.</b> Con acompañamiento del equipo, se carga el "
                       "contenido de la empresa: logo, fotos, catálogo, horarios, redes y WhatsApp. No se "
                       "requieren conocimientos técnicos ni de diseño.", bullet))
story.append(Paragraph("<b>Paso 3 — Sus clientes la encuentran.</b> Desde el día uno, la empresa aparece en el "
                       "buscador (escrito y por voz), en su categoría del directorio y, si contrata el plan "
                       "Premium, también en las bolsas PubliBags impresas. Todas las visitas y escaneos quedan "
                       "registrados en su panel.", bullet))
story.append(Spacer(1, 6))

# ── 4. Planes y precios ──
story += heading("4. Planes y precios")
story.append(Paragraph(
    "Los tres planes comparten la misma base técnica y se diferencian por el alcance de la promoción. Los "
    "precios son mensuales, en dólares, sin permanencia mínima: la empresa puede subir de plan o cancelar "
    "cuando lo necesite.", body))
story.append(Spacer(1, 4))

pl_col = ParagraphStyle("Pl", parent=cell_h, fontSize=10)
head = [
    Paragraph("<b>Incluye</b>", pl_col),
    Paragraph("<b>Básico</b><br/>$15/mes", pl_col),
    Paragraph("<b>Completo</b><br/>$35/mes", pl_col),
    Paragraph("<b>Premium</b><br/>$60/mes", pl_col),
]
rows = [
    ["Ficha en el directorio de proveedores, por categoría", "Sí", "Sí", "Sí"],
    ["Aparición en el buscador (escrito y con voz)", "Sí", "Sí", "Sí"],
    ["Enlace directo a WhatsApp y redes de la empresa", "Sí", "Sí", "Sí"],
    ["Página Web Express propia con fotos, video y horarios", "No", "Sí", "Sí"],
    ["Destacado dentro de su categoría", "No", "Sí", "Sí"],
    ["QR impreso en las bolsas PubliBags de la edición vigente", "No", "No", "Sí"],
    ["Posición preferente en resultados del buscador", "No", "No", "Sí"],
    ["Panel de estadísticas: visitas, escaneos y búsquedas", "Básico", "Completo", "Completo"],
]
data = [head] + [[Paragraph(r[0], cell)] + [Paragraph(v, cell_c) for v in r[1:]] for r in rows]
col_ratios = [0.46, 0.18, 0.18, 0.18]
col_widths = [r * AVAIL_W for r in col_ratios]
assert sum(col_widths) <= AVAIL_W + 0.5
plan_table = Table(data, colWidths=col_widths, hAlign="CENTER", repeatRows=1)
plan_style = [
    ("BACKGROUND", (0, 0), (-1, 0), TABLE_HEADER_COLOR),
    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
    ("LEFTPADDING", (0, 0), (-1, -1), 7),
    ("RIGHTPADDING", (0, 0), (-1, -1), 7),
    ("TOPPADDING", (0, 0), (-1, -1), 5),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
]
for i in range(1, len(data)):
    plan_style.append(("BACKGROUND", (0, i), (-1, i), TABLE_ROW_ODD if i % 2 else TABLE_ROW_EVEN))
plan_table.setStyle(TableStyle(plan_style))
story.append(plan_table)
story.append(Spacer(1, 4))
story.append(Paragraph("Tabla 1: comparación de planes Dimarclub para Empresas (precios mensuales en USD).",
                       ParagraphStyle("Cap", parent=stat_lbl, spaceAfter=10)))

# ── 5. Precio fundador ──
story += heading("5. Precio fundador de lanzamiento")
callout = Table(
    [[Paragraph("<b>2 meses gratis con el pago anual</b>", stat_big)],
     [Paragraph("Para los primeros 20 negocios que activen su plan antes del 30 de abril de 2027. "
                "Equivale a un ahorro cercano al 17% y bloquea el precio actual de por vida del plan elegido.",
                stat_lbl)]],
    colWidths=[AVAIL_W * 0.86], hAlign="CENTER",
)
callout.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), CARD_BG),
    ("BOX", (0, 0), (-1, -1), 1.2, ACCENT_2),
    ("TOPPADDING", (0, 0), (-1, 0), 10),
    ("BOTTOMPADDING", (0, -1), (-1, -1), 10),
    ("LEFTPADDING", (0, 0), (-1, -1), 14),
    ("RIGHTPADDING", (0, 0), (-1, -1), 14),
    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
]))
story.append(KeepTogether(callout))
story.append(Spacer(1, 8))
story.append(Paragraph(
    "El precio fundador solo está vigente durante el despegue de la plataforma y no se repetirá en renovaciones "
    "posteriores: quien lo toma mantiene su tarifa mientras su suscripción permanezca activa. No exige contrato "
    "a plazo; la anualidad es opcional y existe únicamente como vía para acceder al beneficio.", body))

# ── 6. Por qué ahora ──
story += heading("6. Por qué ahora")
story.append(Paragraph(
    "Dimarclub despega el 4 de enero de 2027 y los primeros negocios de cada categoría serán los que definen "
    "el orden de los resultados. Entrar ahora tiene tres ventajas concretas. Primera: <b>posición fundadora</b> — "
    "la empresa llega a la plataforma cuando la atención de la campaña de lanzamiento está en su punto más alto. "
    "Segunda: <b>precio bloqueado</b> — la tarifa fundador se mantiene mientras la suscripción siga activa. "
    "Tercera: <b>estadísticas reales desde el día uno</b> — cada visita a su página, cada escaneo de su QR y cada "
    "búsqueda que conduce hasta su negocio queda registrada en su panel, de modo que la inversión se puede "
    "seguir con números y no con promesas.", body))

# ── 7. Cierre y contacto ──
story += heading("7. Cierre y contacto")
story.append(Paragraph(
    "Dimarclub asume la configuración completa: la empresa solo entrega su información y aprueba el resultado. "
    "Sin permanencia obligatoria, sin costos de salida y con soporte directo del equipo fundador durante toda "
    "la vigencia del plan.", body))
story.append(Paragraph("El acompañamiento de Dimarclub durante la vigencia del plan incluye:", body_l))
for item in [
    "Configuración completa de su ficha, página y contenido por nuestro equipo.",
    "Revisión conjunta de sus estadísticas de visitas y escaneos cada mes.",
    "Soporte directo del equipo fundador para cualquier cambio o consulta.",
]:
    story.append(Paragraph(f"•  {item}", bullet))
story.append(Paragraph(
    "Para activar el plan y asegurar el precio fundador, coordinar la firma con el asesor comercial:",
    body_l))
contact_rows = [
    [Paragraph("Asesor comercial:", cell), Paragraph("________________________________________", cell)],
    [Paragraph("WhatsApp / teléfono:", cell), Paragraph("________________________________________", cell)],
    [Paragraph("Correo electrónico:", cell), Paragraph("________________________________________", cell)],
]
contact = Table(contact_rows, colWidths=[AVAIL_W * 0.28, AVAIL_W * 0.62], hAlign="CENTER")
contact.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ("TOPPADDING", (0, 0), (-1, -1), 7),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ("LEFTPADDING", (0, 0), (-1, -1), 2),
]))
story.append(KeepTogether([Spacer(1, 4), contact]))
story.append(Spacer(1, 10))
story.append(Paragraph(
    "Su cliente ya está buscando lo que usted vende. Nosotros hacemos que lo encuentre.", quote))

doc.build(story, onFirstPage=on_page, onLaterPages=on_page)
print("Cuerpo generado:", OUT_BODY)

# ────────────────────────── Fusión portada + cuerpo ──────────────────────────
A4_W, A4_H = 595.28, 841.89

def normalize(page):
    w, h = float(page.mediabox.width), float(page.mediabox.height)
    if abs(w - A4_W) > 0.1 or abs(h - A4_H) > 0.1:
        page.scale_to(A4_W, A4_H)
    return page

writer = PdfWriter()
writer.add_page(normalize(PdfReader(COVER_PDF).pages[0]))
for p in PdfReader(OUT_BODY).pages:
    writer.add_page(normalize(p))
writer.add_metadata({
    "/Title": "Propuesta Comercial Dimarclub para Empresas",
    "/Author": "Z.ai", "/Creator": "Z.ai",
    "/Subject": "Paquete comercial del buscador Dimarclub para empresas",
})
os.makedirs(os.path.dirname(OUT_FINAL), exist_ok=True)
with open(OUT_FINAL, "wb") as f:
    writer.write(f)
print("PDF final:", OUT_FINAL)
