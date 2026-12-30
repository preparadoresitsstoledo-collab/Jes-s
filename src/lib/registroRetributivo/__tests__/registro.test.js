// Pruebas del registro retributivo.
// Ejecutar con:  npm run test:registro

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import ExcelJS from 'exceljs'
import {
  calcularRegistro,
  datosEjemplo,
  media,
  mediana,
  brecha,
  diferenciaMayorMenor,
  umbral,
  normalizarSexo,
  aNumero,
  TOTAL_EMPRESA,
} from '../calculo.js'
import { leerPlantilla, generarExcelRegistro } from '../excel.js'

const cerca = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`)

test('media, mediana y brecha del artículo 2 bis.4', () => {
  assert.equal(media([1, 2, 3]), 2)
  assert.equal(mediana([5, 1, 3]), 3)
  assert.equal(mediana([4, 1, 3, 2]), 2.5)
  assert.equal(mediana([]), null)
  cerca(brecha(80, 100), 0.2)
  cerca(brecha(110, 100), -0.1)
  assert.equal(brecha(80, null), null)
  cerca(diferenciaMayorMenor(100, 80), 0.25)
  cerca(diferenciaMayorMenor(80, 100), 0.25)
})

test('umbral del artículo 28.3 según plantilla', () => {
  assert.equal(umbral(100).valor, 0.05)
  assert.equal(umbral(99).valor, 0.25)
  assert.equal(umbral(50).valor, 0.25)
  assert.equal(umbral(49).valor, null)
  assert.equal(umbral('').texto, 'Indique la plantilla')
})

test('normalización de sexo e importes', () => {
  assert.equal(normalizarSexo('mujer'), 'Mujer')
  assert.equal(normalizarSexo('H'), 'Hombre')
  assert.equal(normalizarSexo('x'), '')
  assert.equal(aNumero('1.234,56'), 1234.56)
  assert.equal(aNumero('1234.5'), 1234.5)
  assert.equal(aNumero('22.000'), 22000)
  assert.equal(aNumero('1.250.000'), 1250000)
  assert.equal(aNumero('52.50'), 52.5)
  assert.equal(aNumero('0.500'), 0.5)
  assert.equal(aNumero(''), 0)
})

test('media y mediana solo sobre quienes perciben el concepto; por hora sobre horas', () => {
  const r = calcularRegistro({
    empresa: { plantilla: 120 },
    personas: [
      { id: '1', sexo: 'Mujer', grupo: 'A', horas: 1000, base: 10000, complementos: [0], extrasalariales: [] },
      { id: '2', sexo: 'Mujer', grupo: 'A', horas: 2000, base: 20000, complementos: [500], extrasalariales: [] },
      { id: '3', sexo: 'Hombre', grupo: 'A', horas: 1000, base: 20000, complementos: [1000], extrasalariales: [] },
    ],
  })
  const total = r.bloques[0]
  assert.equal(total.agrupacion, TOTAL_EMPRESA)
  const base = total.filas[0]
  assert.equal(base.mujeres, 2)
  assert.equal(base.anual.mediaM, 15000)
  assert.equal(base.anual.mediaH, 20000)
  cerca(base.anual.brechaMedia, 0.25)
  assert.equal(base.hora.mediaM, 10) // 10 y 10 €/h
  cerca(base.hora.brechaMedia, 0.5)
  const antig = total.filas[1]
  assert.equal(antig.mujeres, 1) // solo la que lo cobra
  assert.equal(antig.anual.mediaM, 500)
  // Umbral 5 %: la retribución total anual difiere más → justificación obligatoria
  assert.equal(r.justificacion.nivel, 'si')
  assert.equal(r.control[0].alcanza, 'SÍ')
})

test('ejemplo completo: totales, consulta y conservación', () => {
  const r = calcularRegistro(datosEjemplo())
  assert.equal(r.personas, 12)
  assert.equal(r.bloques.length, 5)
  assert.equal(r.conceptos.length, 19)
  assert.equal(r.consulta, 'SÍ')
  assert.equal(r.conservarHasta, '2030-12-31')
  assert.ok(r.magnitudes[0].brechaMedia > 0)
})

test('lee la plantilla descargable (rellenada) y exporta un Excel válido', async () => {
  // Rellena la plantilla tal como la dejaría Excel, editando su XML (con sharedStrings).
  const JSZip = (await import('jszip')).default
  const buf = await readFile(new URL('../../../../public/documentos/registro-retributivo-RDL-39-2026.xlsx', import.meta.url))
  const zip = await JSZip.loadAsync(buf)
  zip.file('xl/sharedStrings.xml', '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Grupo 1</t></si><si><t>Mujer</t></si><si><t>Hombre</t></si></sst>')
  const meter = async (ruta, fila, celdasXml) => {
    let x = await zip.file(ruta).async('string')
    const re = new RegExp(`<row r="${fila}"[^>]*?(/>|>)`)
    const m = x.match(re)
    if (m) x = m[1] === '/>' ? x.replace(m[0], m[0].slice(0, -2) + '>' + celdasXml + '</row>') : x.replace(m[0], m[0] + celdasXml)
    else x = x.replace('<sheetData>', `<sheetData><row r="${fila}">${celdasXml}</row>`)
    zip.file(ruta, x)
  }
  await meter('xl/worksheets/sheet2.xml', 16, '<c r="A16" t="s"><v>0</v></c>')
  let e = await zip.file('xl/worksheets/sheet2.xml').async('string')
  e = e.replace(/<c r="B7"[^>]*?(\/>|>[\s\S]*?<\/c>)/, '<c r="B7"><v>60</v></c>')
  zip.file('xl/worksheets/sheet2.xml', e)
  await meter('xl/worksheets/sheet3.xml', 6, '<c r="A6"><v>1</v></c><c r="B6" t="s"><v>1</v></c><c r="C6" t="s"><v>0</v></c><c r="E6"><v>1700</v></c><c r="F6"><v>18000</v></c><c r="G6"><v>1000</v></c>')
  await meter('xl/worksheets/sheet3.xml', 7, '<c r="A7"><v>2</v></c><c r="B7" t="s"><v>2</v></c><c r="C7" t="s"><v>0</v></c><c r="E7"><v>1700</v></c><c r="F7"><v>18000</v></c><c r="G7"><v>3000</v></c>')
  const datos = await leerPlantilla(await zip.generateAsync({ type: 'uint8array' }))
  assert.equal(datos.personas.length, 2)
  assert.equal(datos.personas[0].sexo, 'Mujer')
  assert.equal(datos.nombres.base, 'Salario base')
  assert.equal(datos.nombres.complementos[0], 'Antigüedad')
  assert.equal(datos.empresa.inicio, '2026-01-01')
  assert.equal(datos.empresa.plantilla, 60)
  assert.deepEqual(datos.empresa.agrupaciones, ['Grupo 1'])
  const r = calcularRegistro(datos)
  assert.equal(r.umbral.valor, 0.25)
  cerca(r.magnitudes[0].difMedia, 21000 / 19000 - 1)
  assert.equal(r.justificacion.nivel, 'no')
  const out = await generarExcelRegistro(r, datos.empresa)
  const wb2 = new ExcelJS.Workbook()
  await wb2.xlsx.load(out)
  assert.deepEqual(wb2.worksheets.map((w) => w.name), ['REGISTRO', 'BRECHA 28.3', 'CONTROL POR GRUPO', 'Empresa'])
})
