import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularIndemnizacion, mesesServicio } from '../indemnizacion.js'
import { analizarConvenio } from '../analizadorConvenios.js'

const f = (s) => new Date(s)
const calcular = (relacion, causa, inicio, fin) =>
  calcularIndemnizacion({ relacion, causa, inicio, fin, salario: 3000, unidad: 'mensual' })
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`)

test('meses de servicio: la fracción de mes cuenta como mes completo', () => {
  assert.equal(mesesServicio(f('2024-01-01'), f('2024-12-31')), 12)
  assert.equal(mesesServicio(f('2024-01-01'), f('2025-01-01')), 13)
  assert.equal(mesesServicio(f('2024-01-01'), f('2025-01-15')), 13)
  assert.equal(mesesServicio(f('2024-01-31'), f('2024-02-28')), 1)
  assert.equal(mesesServicio(f('2024-01-15'), f('2024-02-14')), 1)
  assert.equal(mesesServicio(f('2024-01-15'), f('2024-02-15')), 2)
})

test('improcedente: 33 días por año, prorrateados por meses', () => {
  const r = calcular('comun', 'improcedente', '2024-01-01', '2025-01-15')
  cerca(r.diasIndemnizacion, (33 * 13) / 12)
  cerca(r.importe, ((33 * 13) / 12) * ((3000 * 12) / 365))
})

test('improcedente: doble tramo y topes de la DT 11ª ET', () => {
  const r = calcular('comun', 'improcedente', '2010-02-12', '2014-02-11')
  cerca(r.diasIndemnizacion, 90 + 66)
  cerca(calcular('comun', 'improcedente', '2000-02-12', '2025-02-11').diasIndemnizacion, 720)
  cerca(calcular('comun', 'improcedente', '1990-02-12', '2025-02-11').diasIndemnizacion, 990)
  cerca(calcular('comun', 'improcedente', '1975-02-12', '2025-02-11').diasIndemnizacion, 1260)
})

test('alta dirección, artistas y hogar aplican su módulo', () => {
  const alta = calcular('altadireccion', 'voluntadDirectivo', '2024-01-01', '2024-12-31')
  assert.equal(alta.causa.modulo, 7)
  assert.equal(alta.causa.topeMens, 6)
  assert.match(calcular('artistas', 'finContrato', '2024-01-01', '2025-06-30').desglose[0].etiqueta, /^12 /)
  assert.match(calcular('artistas', 'finContrato', '2024-01-01', '2025-07-01').desglose[0].etiqueta, /^20 /)
  const hogar = calcular('hogar', 'causaJustificada', '2024-01-01', '2024-12-31')
  assert.equal(hogar.causa.modulo, 12)
})

test('convenios: una mención no se presenta como vulneración', () => {
  const { sugerencias } = analizarConvenio(
    'Artículo 1. Jubilación forzosa. Los trabajadores se jubilarán obligatoriamente a los 65 años.\nArtículo 2. Lactancia. Se podrá acumular la lactancia.',
    { smiMensual: 1221 }
  )
  for (const [id, s] of Object.entries(sugerencias)) {
    assert.ok(!s.nota.startsWith('⚠️ Revisar'), id)
  }
  assert.equal(sugerencias.jubilacion_forzosa?.estado, 'revisar')
})
