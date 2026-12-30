// Propuesta Comercial Dimarclub para Empresas — versión Word (.docx)
// Receta de portada R4 (Top Color Block) + paleta de marca Dimarclub (teal/ámbar)
// con estructura equivalente a GO-1 (fondo oscuro, acento claro, tabla desaturada).
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, PageNumber, NumberFormat, AlignmentType, HeadingLevel,
  WidthType, BorderStyle, ShadingType, TableLayoutType, SectionType,
  LevelFormat,
} = require("docx");
const fs = require("fs");

// ── Paleta DIMAR (teal de marca, misma estructura que GO-1) ──
const P = {
  bg: "0A2A26",            // bloque superior oscuro: teal profundo
  primary: "0F4C42",       // títulos del cuerpo (teal oscuro)
  body: "000000",          // texto del cuerpo (Perfil A: negro puro)
  accent: "2DD4BF",        // acento claro sobre fondo oscuro (etiqueta + divisor)
  cover: { titleColor: "FFFFFF", subtitleColor: "B8D8D2", metaColor: "5E7370", footerColor: "8A8A8A" },
  table: { headerBg: "3A6B60", headerText: "FFFFFF", accentLine: "3A6B60", innerLine: "C5D8D3", surface: "EFF6F4" },
  accentAmber: "D97706",   // ámbar de marca: solo chips pequeños (precio fundador)
  muted: "5E7370",
};

const NB = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: NB, bottom: NB, left: NB, right: NB };
const allNoBorders = { top: NB, bottom: NB, left: NB, right: NB, insideHorizontal: NB, insideVertical: NB };
const emptyPara = () => new Paragraph({ spacing: { before: 0, after: 0 } });

// ── Ancho estimado (mixto CJK/latino — títulos en español son latinos ~11tw/pt) ──
function estimateTextWidth(text, pt) {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0);
    const isCJK = (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef);
    width += isCJK ? pt * 20 : pt * 11;
  }
  return width;
}

// calcTitleLayout (design-system) adaptado a títulos latinos con líneas semánticas
// predefinidas; mantiene el cálculo dinámico de tamaño exigido por la regla 1.
function calcTitleLayoutCustom(titleLines, maxWidthTwips, preferredPt = 40, minPt = 26) {
  let titlePt = preferredPt;
  while (titlePt >= minPt) {
    const fits = titleLines.every((l) => estimateTextWidth(l, titlePt) <= maxWidthTwips);
    if (fits) break;
    titlePt -= 2;
  }
  return { titlePt: Math.max(titlePt, minPt), titleLines };
}

// ── Receta R4: Top Color Block ──
function buildCoverR4(config) {
  const padL = 1200, padR = 800;
  const availableWidth = 11906 - padL - padR;
  const { titlePt, titleLines } = calcTitleLayoutCustom(config.titleLines, availableWidth, 40, 26);
  const titleSize = titlePt * 2;

  const titleBlockHeight = titleLines.length * (titlePt * 23 + 200);
  const englishLabelH = config.englishLabel ? (9 * 23 + 500) : 0;
  const subtitleH = config.subtitle ? (12 * 23 + 200) : 0;
  const upperContentH = englishLabelH + titleBlockHeight + subtitleH;
  const UPPER_MIN = 7500;
  const UPPER_H = Math.max(UPPER_MIN, upperContentH + 1500 + 800);
  const DIVIDER_H = 60;

  const contentEstimate = englishLabelH + titleBlockHeight + subtitleH;
  const spacerIntrinsic = 280;
  const topSpacing = Math.max(UPPER_H - contentEstimate - spacerIntrinsic - 800, 400);

  const upperBlock = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: UPPER_H, rule: "exact" },
      children: [new TableCell({
        shading: { fill: P.bg, type: ShadingType.CLEAR }, borders: noBorders,
        verticalAlign: "top",
        margins: { left: padL, right: padR },
        children: [
          new Paragraph({ spacing: { before: topSpacing } }),
          config.englishLabel ? new Paragraph({
            spacing: { after: 500 },
            children: [new TextRun({ text: config.englishLabel.split("").join(" "),
              size: 18, color: P.accent, font: { ascii: "Calibri" }, characterSpacing: 60 })],
          }) : null,
          ...titleLines.map((line, i) => new Paragraph({
            spacing: { line: Math.ceil(titlePt * 23), lineRule: "atLeast",
                       after: i < titleLines.length - 1 ? 100 : 200 },
            children: [new TextRun({ text: line, size: titleSize, bold: true,
              color: P.cover.titleColor, font: { eastAsia: "SimHei", ascii: "Arial" } })],
          })),
          config.subtitle ? new Paragraph({
            spacing: { after: 100 },
            children: [new TextRun({ text: config.subtitle, size: 24, color: P.cover.subtitleColor,
              font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
          }) : null,
        ].filter(Boolean),
      })],
    })],
  });

  const divider = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: DIVIDER_H, rule: "exact" },
      children: [new TableCell({ borders: noBorders,
        shading: { fill: P.accent, type: ShadingType.CLEAR }, children: [emptyPara()] })],
    })],
  });

  const lowerContent = [
    new Paragraph({ spacing: { before: 800 } }),
    ...(config.metaLines || []).map((line) => new Paragraph({
      indent: { left: padL }, spacing: { after: 100 },
      children: [new TextRun({ text: line, size: 26, color: P.cover.metaColor,
        font: { eastAsia: "Microsoft YaHei", ascii: "Arial" } })],
    })),
    new Paragraph({ spacing: { before: 2000 } }),
    new Paragraph({
      indent: { left: padL },
      children: [
        new TextRun({ text: config.footerLeft || "", size: 22, color: P.cover.footerColor }),
        new TextRun({ text: "          " }),
        new TextRun({ text: config.footerRight || "", size: 22, color: P.cover.footerColor }),
      ],
    }),
  ];

  return [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    borders: allNoBorders,
    rows: [new TableRow({
      height: { value: 16838, rule: "exact" },
      children: [new TableCell({
        shading: { fill: "FFFFFF", type: ShadingType.CLEAR }, borders: noBorders,
        verticalAlign: "top",
        children: [upperBlock, divider, ...lowerContent],
      })],
    })],
  })];
}

// ── Constructores del cuerpo ──
function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 320, after: 140, line: 312 },
    children: [new TextRun({ text, bold: true, size: 30, color: P.primary,
      font: { ascii: "Times New Roman", eastAsia: "SimHei" } })],
  });
}
function body(text, opts = {}) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: [new TextRun({ text, size: 24, color: P.body,
      font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
    ...opts,
  });
}
function bodyRuns(runs) {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 120 },
    children: runs.map((r) => new TextRun({ size: 24, color: P.body,
      font: { ascii: "Times New Roman", eastAsia: "SimSun" }, ...r })),
  });
}
function bullet(text) {
  return new Paragraph({
    bullet: { level: 0 },
    alignment: AlignmentType.LEFT,
    spacing: { line: 312, after: 80 },
    children: [new TextRun({ text, size: 24, color: P.body,
      font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
  });
}
function paso(text) {
  return new Paragraph({
    numbering: { reference: "lista-pasos", level: 0 },
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312, after: 100 },
    children: [new TextRun({ text, size: 24, color: P.body,
      font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
  });
}
function cellPara(text, opts = {}) {
  return new Paragraph({
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { line: 276 },
    children: [new TextRun({ text, size: 21,
      bold: !!opts.bold, color: opts.color || P.body,
      font: { ascii: "Times New Roman", eastAsia: "SimSun" } })],
  });
}

// ── Tabla comparativa de planes ──
const planHeader = ["Incluye", "Básico\n$15/mes", "Completo\n$35/mes", "Premium\n$60/mes"];
const planRows = [
  ["Ficha en el directorio de proveedores, por categoría", "Sí", "Sí", "Sí"],
  ["Aparición en el buscador (escrito y con voz)", "Sí", "Sí", "Sí"],
  ["Enlace directo a WhatsApp y redes de la empresa", "Sí", "Sí", "Sí"],
  ["Página Web Express propia con fotos, video y horarios", "No", "Sí", "Sí"],
  ["Destacado dentro de su categoría", "No", "Sí", "Sí"],
  ["QR impreso en las bolsas PubliBags de la edición vigente", "No", "No", "Sí"],
  ["Posición preferente en resultados del buscador", "No", "No", "Sí"],
  ["Panel de estadísticas: visitas, escaneos y búsquedas", "Básico", "Completo", "Completo"],
];

const planTable = new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  layout: TableLayoutType.FIXED,
  borders: {
    top: { style: BorderStyle.SINGLE, size: 4, color: P.table.accentLine },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: P.table.accentLine },
    left: NB, right: NB,
    insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: P.table.innerLine },
    insideVertical: { style: BorderStyle.SINGLE, size: 2, color: P.table.innerLine },
  },
  rows: [
    new TableRow({
      tableHeader: true, cantSplit: true,
      children: planHeader.map((text, i) => new TableCell({
        width: { size: i === 0 ? 40 : 20, type: WidthType.PERCENTAGE },
        shading: { fill: P.table.headerBg, type: ShadingType.CLEAR },
        margins: { top: 80, bottom: 80, left: 120, right: 120 },
        children: text.split("\n").map((line, j) => new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { line: 276 },
          children: [new TextRun({ text: line, bold: true, size: 21, color: P.table.headerText,
            font: { ascii: "Times New Roman" } })],
        })),
      })),
    }),
    ...planRows.map((row, ri) => new TableRow({
      cantSplit: true,
      children: row.map((val, ci) => new TableCell({
        width: { size: ci === 0 ? 40 : 20, type: WidthType.PERCENTAGE },
        shading: ri % 2 === 1 ? { fill: P.table.surface, type: ShadingType.CLEAR } : undefined,
        margins: { top: 60, bottom: 60, left: 120, right: 120 },
        children: [cellPara(val, { center: ci !== 0 })],
      })),
    })),
  ],
});

// ── Callout precio fundador ──
const fundadorCallout = new Table({
  width: { size: 86, type: WidthType.PERCENTAGE },
  alignment: AlignmentType.CENTER,
  borders: {
    top: { style: BorderStyle.SINGLE, size: 8, color: P.accentAmber },
    bottom: { style: BorderStyle.SINGLE, size: 8, color: P.accentAmber },
    left: { style: BorderStyle.SINGLE, size: 8, color: P.accentAmber },
    right: { style: BorderStyle.SINGLE, size: 8, color: P.accentAmber },
    insideHorizontal: NB, insideVertical: NB,
  },
  rows: [new TableRow({
    cantSplit: true,
    children: [new TableCell({
      shading: { fill: P.table.surface, type: ShadingType.CLEAR },
      margins: { top: 160, bottom: 160, left: 200, right: 200 },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { after: 80, line: 312 },
          children: [new TextRun({ text: "2 meses gratis con el pago anual", bold: true, size: 30,
            color: P.accentAmber, font: { ascii: "Times New Roman" } })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER, spacing: { line: 276 },
          children: [new TextRun({ text: "Para los primeros 20 negocios que activen su plan antes del 30 de abril de 2027. Equivale a un ahorro cercano al 17% y bloquea el precio actual de por vida del plan elegido.", size: 21,
            color: P.muted, font: { ascii: "Times New Roman" } })],
        }),
      ],
    })],
  })],
});

// ── Tabla de contacto (líneas editables a mano) ──
const contactRow = (label) => new TableRow({
  cantSplit: true,
  children: [
    new TableCell({
      width: { size: 30, type: WidthType.PERCENTAGE }, borders: noBorders,
      margins: { top: 80, bottom: 80, left: 0, right: 120 },
      children: [cellPara(label, { bold: true })],
    }),
    new TableCell({
      width: { size: 70, type: WidthType.PERCENTAGE }, borders: noBorders,
      margins: { top: 80, bottom: 80, left: 0, right: 0 },
      children: [cellPara("_________________________________________________")],
    }),
  ],
});
const contactTable = new Table({
  width: { size: 92, type: WidthType.PERCENTAGE },
  alignment: AlignmentType.CENTER,
  borders: allNoBorders,
  rows: [
    contactRow("Asesor comercial:"),
    contactRow("WhatsApp / teléfono:"),
    contactRow("Correo electrónico:"),
  ],
});

// ── Cuerpo del documento ──
const bodyChildren = [
  h1("1. Resumen ejecutivo"),
  bodyRuns([
    { text: "Dimarclub es el marketplace ecuatoriano que conecta a los negocios locales con clientes a través de un buscador con voz, un directorio de proveedores y una red de afiliados de tres niveles que recomienda los productos de cada empresa a nuevos compradores. La plataforma entra en operación oficial el " },
    { text: "lunes 4 de enero de 2027", bold: true },
    { text: ", con más de " },
    { text: "100 proveedores ya registrados", bold: true },
    { text: " y su infraestructura publicitaria lista, incluidas las bolsas PubliBags impresas con espacios publicitarios de 5×5 cm." },
  ]),
  bodyRuns([
    { text: "Este documento presenta el paquete comercial " },
    { text: "\u201cque la encuentren\u201d", bold: true },
    { text: ": una suscripción mensual que combina cuatro piezas que hoy se venden por separado en el mercado — posición en un buscador, página web propia, publicidad física impresa y estadísticas verificables. La propuesta está pensada para PyMEs y emprendimientos que necesitan que sus clientes los encuentren sin depender únicamente del boca a boca o de publicidad digital dispersa." },
  ]),

  h1("2. El paquete completo: cuatro piezas, una sola suscripción"),
  bodyRuns([
    { text: "Buscador Dimarclub con voz. ", bold: true },
    { text: "El cliente abre el buscador, habla y encuentra. Basta decir \u201czapatos deportivos en Guayaquil\u201d para que aparezcan los negocios de la categoría. Es la pieza diferencial de Dimarclub: se puede demostrar en treinta segundos frente al cliente y funciona igual de bien escrito que hablado." },
  ]),
  bodyRuns([
    { text: "Directorio y página Web Express. ", bold: true },
    { text: "Cada empresa registrada obtiene su ficha en el directorio por categoría y, con los planes superiores, una página propia dentro de dimarclub.com (su-negocio.dimarclub.com) con fotos, video de presentación, redes sociales, horarios y botón directo de WhatsApp. Ya operan en la plataforma más de 100 páginas Web Express activas." },
  ]),
  bodyRuns([
    { text: "Código QR en las bolsas PubliBags. ", bold: true },
    { text: "Dimarclub imprime bolsas publicitarias que se entregan en puntos de venta: cada espacio de 5×5 cm lleva el QR del negocio anunciado. El escaneo lleva al cliente directamente a la página del negocio — publicidad física con medición digital exacta." },
  ]),
  bodyRuns([
    { text: "Red de afiliados que promociona su negocio. ", bold: true },
    { text: "La red de afiliados de tres niveles de Dimarclub gana comisión cuando una venta se concreta, por lo que cada afiliado tiene incentivo directo para recomendar y compartir los productos de las empresas registradas. El negocio no paga nada por esa promoción: la comisión nace de la venta realizada." },
  ]),

  h1("3. Cómo funciona: de la firma a los resultados en tres pasos"),
  paso("Paso 1 — Registro y verificación. La empresa envía sus datos básicos (nombre, categoría, contacto) y Dimarclub verifica y crea su ficha en el directorio. El proceso toma menos de un día hábil."),
  paso("Paso 2 — Configuración de su página. Con acompañamiento del equipo, se carga el contenido de la empresa: logo, fotos, catálogo, horarios, redes y WhatsApp. No se requieren conocimientos técnicos ni de diseño."),
  paso("Paso 3 — Sus clientes la encuentran. Desde el día uno, la empresa aparece en el buscador (escrito y por voz), en su categoría del directorio y, si contrata el plan Premium, también en las bolsas PubliBags impresas. Todas las visitas y escaneos quedan registrados en su panel."),

  h1("4. Planes y precios"),
  body("Los tres planes comparten la misma base técnica y se diferencian por el alcance de la promoción. Los precios son mensuales, en dólares, sin permanencia mínima: la empresa puede subir de plan o cancelar cuando lo necesite."),
  new Paragraph({
    keepNext: true, spacing: { after: 80 },
    children: [new TextRun({ text: "Tabla 1: comparación de planes Dimarclub para Empresas (precios mensuales en USD).", bold: true, size: 21, color: P.muted, font: { ascii: "Times New Roman" } })],
  }),
  planTable,
  new Paragraph({ spacing: { after: 120 }, children: [] }),

  h1("5. Precio fundador de lanzamiento"),
  fundadorCallout,
  new Paragraph({ spacing: { after: 60 }, children: [] }),
  body("El precio fundador solo está vigente durante el despegue de la plataforma y no se repetirá en renovaciones posteriores: quien lo toma mantiene su tarifa mientras su suscripción permanezca activa. No exige contrato a plazo; la anualidad es opcional y existe únicamente como vía para acceder al beneficio."),

  h1("6. Por qué ahora"),
  bodyRuns([
    { text: "Dimarclub despega el 4 de enero de 2027 y los primeros negocios de cada categoría serán los que definen el orden de los resultados. Entrar ahora tiene tres ventajas concretas. Primera: " },
    { text: "posición fundadora", bold: true },
    { text: " — la empresa llega a la plataforma cuando la atención de la campaña de lanzamiento está en su punto más alto. Segunda: " },
    { text: "precio bloqueado", bold: true },
    { text: " — la tarifa fundador se mantiene mientras la suscripción siga activa. Tercera: " },
    { text: "estadísticas reales desde el día uno", bold: true },
    { text: " — cada visita a su página, cada escaneo de su QR y cada búsqueda que conduce hasta su negocio queda registrada en su panel, de modo que la inversión se puede seguir con números y no con promesas." },
  ]),

  h1("7. Cierre y contacto"),
  body("Dimarclub asume la configuración completa: la empresa solo entrega su información y aprueba el resultado. Sin permanencia obligatoria, sin costos de salida y con soporte directo del equipo fundador durante toda la vigencia del plan."),
  body("El acompañamiento de Dimarclub durante la vigencia del plan incluye:"),
  bullet("Configuración completa de su ficha, página y contenido por nuestro equipo."),
  bullet("Revisión conjunta de sus estadísticas de visitas y escaneos cada mes."),
  bullet("Soporte directo del equipo fundador para cualquier cambio o consulta."),
  body("Para activar el plan y asegurar el precio fundador, coordinar la firma con el asesor comercial:"),
  contactTable,
  new Paragraph({ spacing: { after: 120 }, children: [] }),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: 312 },
    children: [new TextRun({ text: "Su cliente ya está buscando lo que usted vende. Nosotros hacemos que lo encuentre.", italics: true, size: 24, color: P.primary, font: { ascii: "Times New Roman" } })],
  }),
];

// ── Documento ──
const doc = new Document({
  styles: {
    default: {
      document: {
        run: { font: { ascii: "Times New Roman", eastAsia: "SimSun" }, size: 24, color: P.body },
        paragraph: { spacing: { line: 312 } },
      },
    },
  },
  numbering: {
    config: [{
      reference: "lista-pasos",
      levels: [{
        level: 0, format: LevelFormat.DECIMAL, text: "%1.",
        alignment: AlignmentType.LEFT,
        style: { paragraph: { indent: { left: 460, hanging: 360 } } },
      }],
    }],
  },
  sections: [
    {
      properties: {
        page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: 0, right: 0 } },
      },
      children: buildCoverR4({
        titleLines: ["DIMARCLUB", "PARA EMPRESAS"],
        englishLabel: "PROPUESTA COMERCIAL",
        subtitle: "Buscador con voz · Página Web Express · QR PubliBags",
        metaLines: [
          "Dimarclub — Marketplace con red de afiliados",
          "Guayaquil, Ecuador · Diciembre de 2026",
          "Precio fundador vigente hasta el 30 de abril de 2027",
        ],
        footerLeft: "www.dimarclub.com",
        footerRight: "DIM · 2027",
      }),
    },
    {
      properties: {
        type: SectionType.NEXT_PAGE,
        page: {
          size: { width: 11906, height: 16838 },
          margin: { top: 1440, bottom: 1440, left: 1701, right: 1417 },
          pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
        },
      },
      headers: {
        default: new Header({
          children: [new Paragraph({
            alignment: AlignmentType.LEFT,
            border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: P.table.accentLine, space: 4 } },
            children: [new TextRun({ text: "Dimarclub para Empresas — Propuesta Comercial", size: 18, color: "808080", font: { ascii: "Times New Roman" } })],
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "808080", font: { ascii: "Times New Roman" } })],
          })],
        }),
      },
      children: bodyChildren,
    },
  ],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync("/home/z/my-project/download/Propuesta_Comercial_Dimarclub_Empresas.docx", buf);
  console.log("DOCX generado: download/Propuesta_Comercial_Dimarclub_Empresas.docx");
});
