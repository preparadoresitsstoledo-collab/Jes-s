// Lectura de la plantilla Excel del registro retributivo (rellenada por la empresa)
// y exportación del resultado calculado en la web a un libro Excel.

import ExcelJS from 'exceljs'
import JSZip from 'jszip'
import { CONCEPTOS_POR_DEFECTO, TOTAL_EMPRESA } from './calculo.js'
import { AUTOR, TEXTO_LICENCIA, textoCopyright } from '../../data/autoria.js'

const AZUL = 'FF13233D'
const GRIS = 'FFF2F4F7'
const AMBAR = 'FFFDF3E0'
const FMT_EUR = '#,##0.00 "€"'
const FMT_PCT = '0.00%'
const BORDE = { style: 'thin', color: { argb: 'FF9AA5B1' } }
const BORDES = { top: BORDE, left: BORDE, bottom: BORDE, right: BORDE }

// ── Lector ligero de .xlsx (JSZip). ExcelJS no abre bien libros con comentarios
// de celda, como la plantilla, así que la lectura se hace directamente del XML.

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const desescapar = (t) =>
  t.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTIDADES[e],
  )
const textoDeSi = (xml) => desescapar([...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))

function columnaANumero(letras) {
  let n = 0
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n
}

async function leerHojas(buffer, nombres) {
  const zip = await JSZip.loadAsync(buffer)
  const leer = async (ruta) => (zip.file(ruta) ? zip.file(ruta).async('string') : '')
  const wbXml = await leer('xl/workbook.xml')
  const relsXml = await leer('xl/_rels/workbook.xml.rels')
  if (!wbXml) throw new Error('El archivo no es un libro Excel (.xlsx) válido.')
  const rels = {}
  for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = m[0].match(/Id="([^"]+)"/)?.[1]
    const target = m[0].match(/Target="([^"]+)"/)?.[1]
    if (id && target) rels[id] = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')
  }
  const sst = []
  const sstXml = await leer('xl/sharedStrings.xml')
  for (const m of sstXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) sst.push(textoDeSi(m[1]))
  const hojas = {}
  for (const m of wbXml.matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = desescapar(m[0].match(/name="([^"]*)"/)?.[1] || '')
    const rid = m[0].match(/r:id="([^"]+)"/)?.[1] || m[0].match(/\bid="([^"]+)"/)?.[1]
    if (!nombres.includes(nombre) || !rels[rid]) continue
    const xml = await leer(rels[rid])
    const celdas = {}
    for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1]
      const ref = attrs.match(/r="([A-Z]+)(\d+)"/)
      if (!ref || !c[2]) continue
      const tipo = attrs.match(/t="([^"]+)"/)?.[1]
      const v = c[2].match(/<v>([\s\S]*?)<\/v>/)?.[1]
      let val
      if (tipo === 's') val = sst[+v] ?? ''
      else if (tipo === 'inlineStr') val = textoDeSi(c[2])
      else if (tipo === 'str' || tipo === 'e') val = v === undefined ? '' : desescapar(v)
      else if (tipo === 'b') val = v === '1'
      else val = v === undefined || v === '' ? '' : Number(v)
      celdas[`${columnaANumero(ref[1])},${ref[2]}`] = val
    }
    hojas[nombre] = (fila, col) => celdas[`${col},${fila}`] ?? ''
  }
  return hojas
}

function fechaISO(v) {
  if (v === '' || v === null || v === undefined) return ''
  if (typeof v === 'number') return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10)
  const s = String(v).trim()
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''
}

const texto = (v) => String(v ?? '').trim()
const limpiarMarcador = (s) => (/^\[.*\]$/.test(s) ? '' : s)

/** Lee la plantilla de la web (hojas Empresa y DATOS), rellenada en Excel. */
export async function leerPlantilla(buffer) {
  const hojas = await leerHojas(buffer, ['Empresa', 'DATOS'])
  const E = hojas.Empresa
  const D = hojas.DATOS
  if (!E || !D)
    throw new Error('El archivo no tiene las hojas «Empresa» y «DATOS». Use la plantilla que se descarga desde esta página.')

  const agrupaciones = []
  for (let r = 16; r <= 30; r++) {
    const g = texto(E(r, 1))
    if (g) agrupaciones.push(g)
  }
  const plantilla = E(7, 2)
  const empresa = {
    razonSocial: limpiarMarcador(texto(E(3, 2))),
    nif: limpiarMarcador(texto(E(4, 2))),
    inicio: fechaISO(E(5, 2)),
    fin: fechaISO(E(6, 2)),
    plantilla: plantilla === '' ? '' : Number(plantilla) || '',
    fechaConsulta: fechaISO(E(9, 2)),
    fechaElaboracion: fechaISO(E(10, 2)),
    agrupaciones,
  }

  // Columnas F..T (6..20): salario base, 10 complementos y 4 percepciones extrasalariales
  const cab = (c) => texto(D(5, c))
  const nombres = {
    base: cab(6) || CONCEPTOS_POR_DEFECTO.base,
    complementos: Array.from({ length: 10 }, (_, i) => cab(7 + i) || CONCEPTOS_POR_DEFECTO.complementos[i]),
    extrasalariales: Array.from({ length: 4 }, (_, i) => cab(17 + i) || CONCEPTOS_POR_DEFECTO.extrasalariales[i]),
  }

  const personas = []
  for (let r = 6; r <= 1005; r++) {
    const id = texto(D(r, 1))
    if (!id) continue // el Excel solo calcula las filas con id
    personas.push({
      id,
      sexo: texto(D(r, 2)),
      grupo: texto(D(r, 3)),
      horas: D(r, 5),
      base: D(r, 6),
      complementos: Array.from({ length: 10 }, (_, i) => D(r, 7 + i)),
      extrasalariales: Array.from({ length: 4 }, (_, i) => D(r, 17 + i)),
    })
  }
  return { empresa, nombres, personas }
}

function cabecera(ws, fila, textos) {
  const r = ws.getRow(fila)
  textos.forEach((x, i) => {
    const c = r.getCell(i + 1)
    c.value = x
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AZUL } }
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    c.border = BORDES
  })
  r.height = 34
}

const n = (x) => (x === null || x === undefined ? '' : x)

/** Genera el libro Excel con el registro calculado (valores, no fórmulas). */
export async function generarExcelRegistro(resultado, empresa = {}) {
  const wb = new ExcelJS.Workbook()
  wb.creator = AUTOR
  wb.title = 'Registro retributivo'
  wb.description = `Registro retributivo. ${textoCopyright()} ${TEXTO_LICENCIA}`
  wb.created = new Date()

  const ident = `${empresa.razonSocial || '[Razón social]'} · NIF ${empresa.nif || '[NIF]'} · Periodo ${empresa.inicio || '—'} a ${empresa.fin || '—'}`

  // ── REGISTRO ──
  const wr = wb.addWorksheet('REGISTRO', { views: [{ state: 'frozen', ySplit: 4, xSplit: 2 }] })
  wr.columns = [{ width: 22 }, { width: 32 }, { width: 10 }, { width: 10 }, ...Array(12).fill({ width: 13 })]
  wr.getCell('A1').value = 'REGISTRO RETRIBUTIVO. Media y mediana de lo realmente percibido, por sexo, por agrupación y por concepto'
  wr.getCell('A1').font = { bold: true, size: 13 }
  wr.getCell('A2').value = ident
  wr.mergeCells('E3:J3')
  wr.getCell('E3').value = 'CÓMPUTO ANUAL (euros)'
  wr.mergeCells('K3:P3')
  wr.getCell('K3').value = 'POR HORA TRABAJADA (euros por hora)'
  for (const c of ['E3', 'K3']) {
    wr.getCell(c).font = { bold: true }
    wr.getCell(c).alignment = { horizontal: 'center' }
  }
  cabecera(wr, 4, [
    'Agrupación', 'Concepto retributivo', 'Mujeres que lo perciben', 'Hombres que lo perciben',
    'Media mujeres', 'Media hombres', 'Brecha de la media', 'Mediana mujeres', 'Mediana hombres', 'Brecha de la mediana',
    'Media mujeres', 'Media hombres', 'Brecha de la media', 'Mediana mujeres', 'Mediana hombres', 'Brecha de la mediana',
  ])
  let fila = 5
  for (const b of resultado.bloques) {
    for (const f of b.filas) {
      const r = wr.getRow(fila)
      const a = f.anual
      const h = f.hora
      r.values = [
        b.agrupacion, f.concepto, f.mujeres, f.hombres,
        n(a.mediaM), n(a.mediaH), n(a.brechaMedia), n(a.medianaM), n(a.medianaH), n(a.brechaMediana),
        n(h.mediaM), n(h.mediaH), n(h.brechaMedia), n(h.medianaM), n(h.medianaH), n(h.brechaMediana),
      ]
      ;[5, 6, 8, 9, 11, 12, 14, 15].forEach((c) => (r.getCell(c).numFmt = FMT_EUR))
      ;[7, 10, 13, 16].forEach((c) => (r.getCell(c).numFmt = FMT_PCT))
      if (f.concepto.startsWith('Total')) {
        r.font = { bold: true }
        r.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GRIS } }))
      }
      fila++
    }
  }
  wr.autoFilter = { from: 'A4', to: `P${fila - 1}` }
  const nota = wr.getCell(`A${fila + 1}`)
  nota.value =
    'Media y mediana sobre las personas que perciben cada concepto (importe mayor que cero). Brecha = (hombres − mujeres) / hombres (art. 2 bis.4 RD 902/2020). Valor positivo: cobran más los hombres.'
  nota.font = { italic: true, size: 9 }

  // ── BRECHA 28.3 ──
  const wbr = wb.addWorksheet('BRECHA 28.3')
  wbr.columns = [{ width: 48 }, ...Array(10).fill({ width: 15 })]
  wbr.getCell('A1').value = 'BRECHA GLOBAL DE LA EMPRESA Y JUSTIFICACIÓN DEL ARTÍCULO 28.3 DEL ESTATUTO DE LOS TRABAJADORES'
  wbr.getCell('A1').font = { bold: true, size: 13 }
  wbr.getCell('A2').value = ident
  cabecera(wbr, 4, [
    'Magnitud', 'Media mujeres', 'Media hombres', 'Brecha de la media', 'Mediana mujeres', 'Mediana hombres',
    'Brecha de la mediana', 'Diferencia entre promedios (mayor sobre menor)', 'Diferencia entre medianas (mayor sobre menor)',
    '¿Alcanza el umbral la media?', '¿Alcanza el umbral la mediana?',
  ])
  const siNo = (x) => (x === null ? (resultado.umbral.valor === null ? 'No aplica' : '') : x ? 'SÍ' : 'NO')
  resultado.magnitudes.forEach((m, i) => {
    const r = wbr.getRow(5 + i)
    r.values = [
      m.nombre, n(m.mediaM), n(m.mediaH), n(m.brechaMedia), n(m.medianaM), n(m.medianaH), n(m.brechaMediana),
      n(m.difMedia), n(m.difMediana), siNo(m.alcanzaMedia), siNo(m.alcanzaMediana),
    ]
    ;[2, 3, 5, 6].forEach((c) => (r.getCell(c).numFmt = FMT_EUR))
    ;[4, 7, 8, 9].forEach((c) => (r.getCell(c).numFmt = FMT_PCT))
  })
  wbr.getCell('A10').value = 'Umbral aplicable a la empresa'
  wbr.getCell('B10').value = resultado.umbral.texto
  wbr.getCell('A11').value = '¿Hay que incluir justificación en el registro?'
  wbr.getCell('B11').value = resultado.justificacion.texto
  ;['A10', 'A11', 'B11'].forEach((c) => (wbr.getCell(c).font = { bold: true }))
  wbr.getCell('A13').value = 'JUSTIFICACIÓN. Motivos no relacionados con el sexo de las personas trabajadoras'
  wbr.getCell('A13').font = { bold: true }
  wbr.mergeCells('A14:K20')
  const just = wbr.getCell('A14')
  just.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AMBAR } }
  just.alignment = { wrapText: true, vertical: 'top' }
  just.border = BORDES
  wbr.getCell('A22').value =
    'Artículo 12.2 del Real Decreto 902/2020: esta justificación no sirve para descartar indicios de discriminación. Debe apoyarse en criterios objetivos, escritos, anteriores a la diferencia y comprobables.'
  wbr.getCell('A22').font = { italic: true, size: 9 }

  // ── CONTROL POR GRUPO ──
  const wc = wb.addWorksheet('CONTROL POR GRUPO')
  wc.columns = [{ width: 26 }, { width: 10 }, { width: 10 }, ...Array(4).fill({ width: 14 }), { width: 16 }, { width: 44 }, { width: 34 }]
  wc.getCell('A1').value = 'CONTROL POR AGRUPACIÓN. Brecha de la retribución total y explicación de cada diferencia'
  wc.getCell('A1').font = { bold: true, size: 13 }
  wc.getCell('A2').value = ident
  cabecera(wc, 4, [
    'Agrupación', 'Mujeres', 'Hombres', 'Brecha de la media anual', 'Brecha de la mediana anual',
    'Brecha de la media por hora', 'Brecha de la mediana por hora', '¿Alguna brecha alcanza el umbral?',
    'Motivo objetivo no relacionado con el sexo', 'Documento que lo acredita y su fecha',
  ])
  resultado.control.forEach((g, i) => {
    const r = wc.getRow(5 + i)
    r.values = [g.agrupacion, g.mujeres, g.hombres, ...g.brechas.map(n), g.alcanza, '', '']
    ;[4, 5, 6, 7].forEach((c) => (r.getCell(c).numFmt = FMT_PCT))
    ;[9, 10].forEach((c) => (r.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AMBAR } }))
  })

  // ── EMPRESA ──
  const we = wb.addWorksheet('Empresa')
  we.columns = [{ width: 52 }, { width: 44 }]
  ;[
    ['Razón social', empresa.razonSocial || ''],
    ['NIF', empresa.nif || ''],
    ['Periodo de referencia. Inicio', empresa.inicio || ''],
    ['Periodo de referencia. Fin', empresa.fin || ''],
    ['Número de personas trabajadoras de la empresa', empresa.plantilla ?? ''],
    ['Umbral del artículo 28.3 ET', resultado.umbral.texto],
    ['Fecha de la consulta previa a la representación legal', empresa.fechaConsulta || ''],
    ['Fecha de elaboración del registro', empresa.fechaElaboracion || ''],
    ['¿Consulta con diez días de antelación? (art. 5.6 RD 902/2020)', resultado.consulta],
    ['Conservar el registro y sus datos hasta (art. 5.7 RD 902/2020)', resultado.conservarHasta],
    ['Personas incluidas en el cálculo', `${resultado.personas} (${resultado.mujeres} mujeres, ${resultado.hombres} hombres)`],
  ].forEach(([a, b], i) => {
    const r = we.getRow(i + 1)
    r.getCell(1).value = a
    r.getCell(1).font = { bold: true }
    r.getCell(2).value = b
  })
  we.getCell('A14').value =
    'Libro generado con la herramienta de registro retributivo de la web. No es la herramienta oficial del Ministerio de Trabajo y Economía Social ni del Ministerio de Igualdad. Contraste el cálculo cuando se publique la versión oficial actualizada.'
  we.getCell('A14').font = { italic: true, size: 9 }
  we.getCell('A15').value = textoCopyright()
  we.getCell('A15').font = { size: 9 }

  return wb.xlsx.writeBuffer()
}

export { TOTAL_EMPRESA }
