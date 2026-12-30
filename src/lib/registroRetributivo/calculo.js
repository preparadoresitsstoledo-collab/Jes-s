// Registro retributivo adaptado al Real Decreto-ley 39/2026.
// Reproduce el cálculo del libro Excel descargable (hojas REGISTRO, BRECHA 28.3
// y CONTROL POR GRUPO): media y mediana de lo realmente percibido, por sexo, por
// agrupación y por concepto, en cómputo anual y por hora trabajada.

export const CONCEPTOS_POR_DEFECTO = {
  base: 'Salario base',
  complementos: [
    'Antigüedad',
    'Plus de responsabilidad',
    'Plus de turnicidad',
    'Incentivos',
    'Mejora voluntaria',
    'Horas extraordinarias',
    'Complemento 7',
    'Complemento 8',
    'Complemento 9',
    'Complemento 10',
  ],
  extrasalariales: ['Dietas', 'Plus de transporte', 'Extrasalarial 3', 'Extrasalarial 4'],
}

export const MAX_PERSONAS = 1000
export const MAX_AGRUPACIONES = 15

export const TOTAL_EMPRESA = 'TOTAL EMPRESA'

export function aNumero(v) {
  if (v === null || v === undefined || v === '') return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'object' && v !== null && 'result' in v) return aNumero(v.result)
  let s = String(v).trim().replace(/\s|€/g, '')
  // «22.000» o «1.250.000» sin decimales: el punto es separador de miles
  if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  else if (/,\d{1,2}$/.test(s) || (s.includes(',') && !s.includes('.'))) s = s.replace(/\./g, '').replace(',', '.')
  else s = s.replace(/,/g, '')
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}

export function normalizarSexo(v) {
  const s = String(v ?? '').trim().toLowerCase()
  if (['mujer', 'm', 'f', 'femenino', 'mujeres'].includes(s)) return 'Mujer'
  if (['hombre', 'h', 'varón', 'varon', 'masculino', 'hombres'].includes(s)) return 'Hombre'
  return ''
}

/** Lista completa de conceptos del registro (15 de entrada + 4 totales), en el orden del Excel. */
export function listaConceptos(nombres = CONCEPTOS_POR_DEFECTO) {
  return [
    nombres.base,
    ...nombres.complementos,
    ...nombres.extrasalariales,
    'Total complementos salariales',
    'Total salario',
    'Total percepciones extrasalariales',
    'Total retribución',
  ]
}

/** Importes anuales de una persona en el orden de listaConceptos(). */
export function importesPersona(p, nombres = CONCEPTOS_POR_DEFECTO) {
  const base = aNumero(p.base)
  const comp = nombres.complementos.map((_, i) => aNumero((p.complementos || [])[i]))
  const extra = nombres.extrasalariales.map((_, i) => aNumero((p.extrasalariales || [])[i]))
  const totalComp = comp.reduce((a, b) => a + b, 0)
  const totalSalario = base + totalComp
  const totalExtra = extra.reduce((a, b) => a + b, 0)
  return [base, ...comp, ...extra, totalComp, totalSalario, totalExtra, totalSalario + totalExtra]
}

export function media(valores) {
  if (!valores.length) return null
  return valores.reduce((a, b) => a + b, 0) / valores.length
}

export function mediana(valores) {
  if (!valores.length) return null
  const v = [...valores].sort((a, b) => a - b)
  const m = Math.floor(v.length / 2)
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

/** Brecha del artículo 2 bis.4 RD 902/2020: (hombres − mujeres) / hombres. */
export function brecha(mujeres, hombres) {
  if (mujeres === null || hombres === null || !hombres) return null
  return (hombres - mujeres) / hombres
}

/** Diferencia del artículo 28.3 ET: el promedio mayor sobre el menor. */
export function diferenciaMayorMenor(a, b) {
  if (a === null || b === null) return null
  const min = Math.min(a, b)
  if (!min) return null
  return Math.max(a, b) / min - 1
}

/** Umbral del artículo 28.3 ET según plantilla: 5 % (≥100), 25 % (50-99), no aplica (<50). */
export function umbral(plantilla) {
  const n = aNumero(plantilla)
  if (plantilla === '' || plantilla === null || plantilla === undefined) return { valor: null, texto: 'Indique la plantilla' }
  if (n >= 100) return { valor: 0.05, texto: '5 % (100 o más personas)' }
  if (n >= 50) return { valor: 0.25, texto: '25 % (de 50 a 99 personas)' }
  return { valor: null, texto: 'No aplica (menos de 50 personas)' }
}

function diasEntre(a, b) {
  const da = new Date(a + 'T00:00:00Z')
  const db = new Date(b + 'T00:00:00Z')
  return Math.round((db - da) / 86400000)
}

export function sumarAnios(fechaISO, anios) {
  if (!fechaISO) return ''
  const d = new Date(fechaISO + 'T00:00:00Z')
  if (Number.isNaN(d.getTime())) return ''
  d.setUTCFullYear(d.getUTCFullYear() + anios)
  return d.toISOString().slice(0, 10)
}

function estadisticas(personas, idx) {
  const res = {}
  for (const sexo of ['Mujer', 'Hombre']) {
    const anual = []
    const hora = []
    for (const p of personas) {
      if (p.sexo !== sexo) continue
      const v = p.importes[idx]
      if (v > 0) {
        anual.push(v)
        if (p.horas > 0) hora.push(v / p.horas)
      }
    }
    res[sexo] = {
      n: anual.length,
      mediaAnual: media(anual),
      medianaAnual: mediana(anual),
      mediaHora: media(hora),
      medianaHora: mediana(hora),
    }
  }
  const M = res.Mujer
  const H = res.Hombre
  return {
    mujeres: M.n,
    hombres: H.n,
    anual: {
      mediaM: M.mediaAnual,
      mediaH: H.mediaAnual,
      brechaMedia: brecha(M.mediaAnual, H.mediaAnual),
      medianaM: M.medianaAnual,
      medianaH: H.medianaAnual,
      brechaMediana: brecha(M.medianaAnual, H.medianaAnual),
    },
    hora: {
      mediaM: M.mediaHora,
      mediaH: H.mediaHora,
      brechaMedia: brecha(M.mediaHora, H.mediaHora),
      medianaM: M.medianaHora,
      medianaH: H.medianaHora,
      brechaMediana: brecha(M.medianaHora, H.medianaHora),
    },
  }
}

/**
 * Calcula el registro completo.
 * @param {{empresa: object, nombres: object, personas: Array}} entrada
 */
export function calcularRegistro({ empresa = {}, nombres = CONCEPTOS_POR_DEFECTO, personas = [] }) {
  const avisos = []
  const conceptos = listaConceptos(nombres)
  const validas = []
  personas.forEach((p, i) => {
    const sexo = normalizarSexo(p.sexo)
    const vacia =
      !p.id && !p.sexo && !p.grupo && !aNumero(p.horas) && importesPersona(p, nombres).every((v) => !v)
    if (vacia) return
    if (!sexo) {
      avisos.push(`Fila ${i + 1}${p.id ? ` (${p.id})` : ''}: falta el sexo (Mujer u Hombre). No se incluye en el cálculo.`)
      return
    }
    validas.push({
      id: p.id || String(i + 1),
      sexo,
      grupo: String(p.grupo || '').trim(),
      horas: aNumero(p.horas),
      importes: importesPersona(p, nombres),
    })
  })
  if (validas.length > MAX_PERSONAS) avisos.push(`Hay ${validas.length} personas; el libro Excel admite ${MAX_PERSONAS}.`)
  const sinHoras = validas.filter((p) => !(p.horas > 0)).length
  if (sinHoras)
    avisos.push(`${sinHoras} ${sinHoras === 1 ? 'persona no tiene' : 'personas no tienen'} horas efectivamente trabajadas: no entran en el cálculo por hora.`)
  const sinGrupo = validas.filter((p) => !p.grupo).length
  if (sinGrupo)
    avisos.push(`${sinGrupo} ${sinGrupo === 1 ? 'persona no tiene' : 'personas no tienen'} agrupación: cuentan en el total de la empresa, pero no en ninguna agrupación.`)

  const grupos = []
  for (const g of empresa.agrupaciones || []) if (g && !grupos.includes(g)) grupos.push(g)
  for (const p of validas) if (p.grupo && !grupos.includes(p.grupo)) grupos.push(p.grupo)
  if (grupos.length > MAX_AGRUPACIONES)
    avisos.push(`Hay ${grupos.length} agrupaciones; el libro Excel admite ${MAX_AGRUPACIONES}.`)

  const bloques = [TOTAL_EMPRESA, ...grupos].map((g) => {
    const subset = g === TOTAL_EMPRESA ? validas : validas.filter((p) => p.grupo === g)
    return {
      agrupacion: g,
      mujeres: subset.filter((p) => p.sexo === 'Mujer').length,
      hombres: subset.filter((p) => p.sexo === 'Hombre').length,
      filas: conceptos.map((concepto, idx) => ({ concepto, ...estadisticas(subset, idx) })),
    }
  })

  const u = umbral(empresa.plantilla)
  const total = bloques[0].filas
  const IDX_SALARIO = conceptos.length - 3
  const IDX_RETRIB = conceptos.length - 1
  const magnitud = (nombre, fila, tipo) => {
    const d = fila[tipo]
    const difMedia = diferenciaMayorMenor(d.mediaM, d.mediaH)
    const difMediana = diferenciaMayorMenor(d.medianaM, d.medianaH)
    const alcanza = (dif) => (u.valor === null ? null : dif === null ? null : dif >= u.valor)
    return { nombre, ...d, difMedia, difMediana, alcanzaMedia: alcanza(difMedia), alcanzaMediana: alcanza(difMediana) }
  }
  const magnitudes = [
    magnitud('Retribución total. Cómputo anual', total[IDX_RETRIB], 'anual'),
    magnitud('Retribución total. Por hora trabajada', total[IDX_RETRIB], 'hora'),
    magnitud('Salario total (base más complementos). Cómputo anual', total[IDX_SALARIO], 'anual'),
    magnitud('Salario total (base más complementos). Por hora trabajada', total[IDX_SALARIO], 'hora'),
  ]
  let justificacion
  if (u.valor === null) justificacion = { nivel: 'na', texto: empresa.plantilla === '' || empresa.plantilla == null ? 'Indique la plantilla de la empresa' : 'No aplica por tamaño de plantilla' }
  else if (magnitudes[0].alcanzaMedia || magnitudes[2].alcanzaMedia) justificacion = { nivel: 'si', texto: 'SÍ, OBLIGATORIA' }
  else if (magnitudes[0].alcanzaMediana) justificacion = { nivel: 'auditoria', texto: 'SÍ, SI LA EMPRESA TIENE AUDITORÍA RETRIBUTIVA' }
  else justificacion = { nivel: 'no', texto: 'NO' }

  const control = bloques.slice(1).map((b) => {
    const f = b.filas[IDX_RETRIB]
    const brechas = [f.anual.brechaMedia, f.anual.brechaMediana, f.hora.brechaMedia, f.hora.brechaMediana]
    let alcanza
    if (u.valor === null) alcanza = 'No aplica'
    else if (brechas.every((x) => x === null)) alcanza = 'Sin comparación'
    else alcanza = Math.max(...brechas.map((x) => Math.abs(x || 0))) >= u.valor ? 'SÍ' : 'NO'
    return { agrupacion: b.agrupacion, mujeres: b.mujeres, hombres: b.hombres, brechas, alcanza }
  })

  let consulta = 'Pendiente de fechas'
  if (empresa.fechaConsulta && empresa.fechaElaboracion)
    consulta = diasEntre(empresa.fechaConsulta, empresa.fechaElaboracion) >= 10 ? 'SÍ' : 'NO'

  return {
    conceptos,
    personas: validas.length,
    mujeres: validas.filter((p) => p.sexo === 'Mujer').length,
    hombres: validas.filter((p) => p.sexo === 'Hombre').length,
    bloques,
    umbral: u,
    magnitudes,
    justificacion,
    control,
    consulta,
    conservarHasta: sumarAnios(empresa.fin, 4),
    avisos,
  }
}

/** Persona vacía con el número de conceptos del registro. */
export function personaVacia(n = 1, nombres = CONCEPTOS_POR_DEFECTO) {
  return {
    id: String(n),
    sexo: '',
    grupo: '',
    horas: '',
    base: '',
    complementos: nombres.complementos.map(() => ''),
    extrasalariales: nombres.extrasalariales.map(() => ''),
  }
}

/** Datos de ejemplo, ficticios, para ver cómo funciona la herramienta. */
export function datosEjemplo() {
  const filas = [
    ['Mujer', 'Limpieza', 1720, 16800, [600, 0, 900, 0, 0, 0]],
    ['Mujer', 'Limpieza', 1720, 16800, [1200, 0, 900, 0, 0, 0]],
    ['Mujer', 'Limpieza', 1100, 10750, [300, 0, 0, 0, 0, 0]],
    ['Hombre', 'Limpieza', 1720, 16800, [600, 0, 900, 0, 1500, 0]],
    ['Mujer', 'Mantenimiento', 1720, 19500, [900, 0, 1200, 0, 0, 0]],
    ['Hombre', 'Mantenimiento', 1720, 19500, [900, 0, 1200, 0, 2400, 800]],
    ['Hombre', 'Mantenimiento', 1760, 19500, [1500, 0, 1200, 0, 2400, 1250]],
    ['Mujer', 'Administración', 1720, 22000, [1800, 1500, 0, 1200, 0, 0]],
    ['Mujer', 'Administración', 1720, 22000, [600, 0, 0, 900, 0, 0]],
    ['Hombre', 'Administración', 1720, 22000, [1200, 1500, 0, 1600, 1800, 0]],
    ['Mujer', 'Dirección', 1720, 38000, [3000, 6000, 0, 4000, 0, 0]],
    ['Hombre', 'Dirección', 1720, 38000, [3000, 6000, 0, 6000, 5000, 0]],
  ]
  return {
    empresa: {
      razonSocial: 'Empresa de ejemplo, S. L.',
      nif: 'B00000000',
      inicio: '2026-01-01',
      fin: '2026-12-31',
      plantilla: 120,
      fechaConsulta: '2027-01-08',
      fechaElaboracion: '2027-01-20',
      agrupaciones: ['Limpieza', 'Mantenimiento', 'Administración', 'Dirección'],
    },
    nombres: structuredClone(CONCEPTOS_POR_DEFECTO),
    personas: filas.map(([sexo, grupo, horas, base, comp], i) => ({
      id: String(i + 1),
      sexo,
      grupo,
      horas,
      base,
      complementos: [...comp, 0, 0, 0, 0],
      extrasalariales: [i % 3 === 0 ? 420 : 0, 660, 0, 0],
    })),
  }
}
