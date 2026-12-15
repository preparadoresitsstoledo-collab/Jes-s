import { useMemo, useRef, useState } from 'react'
import {
  calcularRegistro,
  CONCEPTOS_POR_DEFECTO,
  datosEjemplo,
  personaVacia,
  MAX_PERSONAS,
} from '../lib/registroRetributivo/calculo.js'
import { textoCopyright, TEXTO_LICENCIA } from '../data/autoria.js'

const PLANTILLA = 'documentos/registro-retributivo-RDL-39-2026.xlsx'
const NOMBRE_PLANTILLA = 'Registro_retributivo_adaptado_RDL_39_2026.xlsx'

const eur = (n) =>
  n === null || n === undefined
    ? '—'
    : n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
const pct = (n) =>
  n === null || n === undefined
    ? '—'
    : (n * 100).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'

const IMPORTANCIA = [
  {
    t: 'Todas las empresas',
    d: 'Toda la plantilla, incluido el personal directivo y los altos cargos. Sin umbral de tamaño (art. 5.1 RD 902/2020).',
  },
  {
    t: 'Lo realmente percibido',
    d: 'Media y mediana por sexo y por agrupación; salario base, cada complemento y cada percepción extrasalarial, por separado (art. 5.2).',
  },
  {
    t: 'Anual y por hora',
    d: 'Con el Real Decreto-ley 39/2026, el cálculo se hace en cómputo anual y por hora de trabajo. El registro y sus datos se conservan cuatro años (art. 5.7).',
  },
  {
    t: 'Justificar la diferencia',
    d: 'Artículo 28.3 del Estatuto: justificación en el registro desde el 25 % con 50 a 99 personas y desde el 5 % con 100 o más.',
  },
  {
    t: 'Consulta previa',
    d: 'La representación legal se consulta al menos diez días antes de elaborar o modificar el registro (art. 5.6).',
  },
  {
    t: 'Infracción propia',
    d: 'El incumplimiento del registro tiene tipo propio, grave, en el artículo 7.15 de la LISOS: de 751 a 7.500 euros.',
  },
]

const FALLOS = [
  'Solo el salario base.',
  'Complementos agrupados en una casilla de «otros».',
  'Sin mediana.',
  'Copia del registro del año anterior.',
  'Sin la consulta previa de diez días.',
]

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const nombreArchivo = (s) =>
  (s || 'empresa')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'empresa'

const EMPRESA_VACIA = {
  razonSocial: '',
  nif: '',
  inicio: '2026-01-01',
  fin: '2026-12-31',
  plantilla: '',
  fechaConsulta: '',
  fechaElaboracion: '',
  agrupaciones: [],
}

function chipSiNo(v, umbralNulo) {
  if (v === null) return <span className="chip chip--gris">{umbralNulo ? 'No aplica' : '—'}</span>
  return v ? <span className="chip chip--rojo">SÍ</span> : <span className="chip chip--verde">NO</span>
}

export default function RegistroRetributivo() {
  const [empresa, setEmpresa] = useState(EMPRESA_VACIA)
  const [nombres, setNombres] = useState(() => structuredClone(CONCEPTOS_POR_DEFECTO))
  const [personas, setPersonas] = useState(() => [personaVacia(1), personaVacia(2), personaVacia(3)])
  const [archivo, setArchivo] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  const [agrupacionVista, setAgrupacionVista] = useState(0)
  const [verTodosConceptos, setVerTodosConceptos] = useState(false)
  const inputRef = useRef(null)

  const resultado = useMemo(() => calcularRegistro({ empresa, nombres, personas }), [empresa, nombres, personas])
  const hayDatos = resultado.personas > 0

  const setE = (k, v) => setEmpresa((e) => ({ ...e, [k]: v }))
  const setP = (i, k, v, j) =>
    setPersonas((ps) =>
      ps.map((p, n) => {
        if (n !== i) return p
        if (j === undefined) return { ...p, [k]: v }
        const arr = [...p[k]]
        arr[j] = v
        return { ...p, [k]: arr }
      }),
    )

  function cargar(datos, nombreArchivo = '') {
    setEmpresa({ ...EMPRESA_VACIA, ...datos.empresa })
    setNombres(datos.nombres)
    setPersonas(datos.personas.length ? datos.personas : [personaVacia(1)])
    setArchivo(nombreArchivo)
    setAgrupacionVista(0)
    setError('')
  }

  async function subir(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setCargando(true)
    setError('')
    try {
      const { leerPlantilla } = await import('../lib/registroRetributivo/excel.js')
      const datos = await leerPlantilla(await f.arrayBuffer())
      if (!datos.personas.length)
        throw new Error('La hoja DATOS no tiene ninguna persona con «id» en la columna A.')
      cargar(datos, f.name)
    } catch (err) {
      setError(err.message || 'No se ha podido leer el archivo.')
    } finally {
      setCargando(false)
    }
  }

  async function exportar() {
    const { generarExcelRegistro } = await import('../lib/registroRetributivo/excel.js')
    const buf = await generarExcelRegistro(resultado, empresa)
    descargar(
      new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      `registro-retributivo_${nombreArchivo(empresa.razonSocial)}.xlsx`,
    )
  }

  function vaciar() {
    cargar({ empresa: EMPRESA_VACIA, nombres: structuredClone(CONCEPTOS_POR_DEFECTO), personas: [personaVacia(1)] })
  }

  const bloque = resultado.bloques[agrupacionVista] || resultado.bloques[0]
  const filasVista = verTodosConceptos ? bloque.filas : bloque.filas.filter((f) => f.mujeres + f.hombres > 0)
  const just = resultado.justificacion
  const claseJust = { si: 'aviso--alerta', auditoria: 'aviso--alerta', no: 'aviso--info', na: 'aviso--info' }[just.nivel]

  return (
    <div className="analizador registro">
      <header className="analizador__hero no-impresion">
        <div className="contenedor">
          <a className="analizador__volver" href="#herramientas">← Volver a la web</a>
          <h1>Registro retributivo adaptado al Real Decreto-ley 39/2026</h1>
          <p className="analizador__lema">
            «La pregunta ya no es si pago igual. Es si puedo explicar mi nómina.» Calcula la media y la mediana de lo
            realmente percibido, por sexo, por agrupación y por concepto, en cómputo anual y por hora trabajada, con su
            brecha y el control del artículo 28.3 del Estatuto de los Trabajadores.
          </p>
          <p className="analizador__aviso-legal">
            ⚖️ Herramienta orientativa, no oficial. La disposición adicional primera del RDL 39/2026 encarga a los
            Ministerios de Trabajo y Economía Social y de Igualdad actualizar las herramientas de registro retributivo:
            cuando se publiquen, contraste este cálculo con ellas. Los datos se procesan solo en tu navegador; no se
            envían a ningún servidor.
          </p>
        </div>
      </header>

      <div className="contenedor">
        {/* ── Descarga ── */}
        <section className="registro__descarga no-impresion" aria-labelledby="registro-descarga">
          <div>
            <span className="etiqueta-seccion">Descarga gratuita</span>
            <h2 id="registro-descarga">Plantilla Excel del registro retributivo</h2>
            <p>
              Libro con seis hojas: Instrucciones, Empresa, DATOS, REGISTRO, BRECHA 28.3 y CONTROL POR GRUPO. Se
              calcula solo con fórmulas. Capacidad: 1.000 personas, 15 agrupaciones, 10 complementos salariales y 4
              percepciones extrasalariales. Rellénala en tu ordenador o súbela aquí para ver el resultado en la web.
            </p>
          </div>
          <a className="btn btn--primario registro__btn-descarga" href={PLANTILLA} download={NOMBRE_PLANTILLA}>
            ⬇ Descargar plantilla Excel (.xlsx)
          </a>
        </section>

        {/* ── Importancia ── */}
        <section className="registro__importancia no-impresion" aria-labelledby="registro-importancia">
          <h2 id="registro-importancia">Por qué importa el registro retributivo</h2>
          <p className="registro__intro">
            El registro es la primera puerta para comprobar la igualdad retributiva entre mujeres y hombres. Desde el
            Real Decreto-ley 39/2026 ya no basta con medir: lo que no se justifica se corrige, hay que contarlo a la
            plantilla, a cada persona que lo pida y a la Administración, y cada obligación tiene su infracción.
          </p>
          <div className="registro__tarjetas">
            {IMPORTANCIA.map((x) => (
              <article key={x.t} className="registro__tarjeta">
                <h3>{x.t}</h3>
                <p>{x.d}</p>
              </article>
            ))}
          </div>
          <div className="registro__columnas">
            <div className="registro__recuadro">
              <h3>Lo que mira la Inspección</h3>
              <p>
                <strong>¿Existe? ¿Está completo? ¿Y qué dice?</strong> Los fallos más frecuentes:
              </p>
              <ul>
                {FALLOS.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <p className="registro__nota">
                La justificación no sirve para descartar indicios de discriminación (art. 12.2 RD 902/2020). Y la
                Inspección no depende del registro: puede pedir las nóminas una a una.
              </p>
            </div>
            <div className="registro__recuadro registro__recuadro--oscuro">
              <h3>STC 145/1991, de 1 de julio</h3>
              <p>
                Limpiadoras de hospital que cobraban menos que los peones con el mismo convenio. «Es el trabajo mismo, y
                no su denominación, el factor esencial para la comparación.» También discriminan los tratamientos
                formalmente neutros que perjudican a un sexo por su impacto.
              </p>
              <p className="registro__frase">«La discriminación no estaba en el hospital. Estaba en el convenio.»</p>
            </div>
          </div>
        </section>

        {/* ── Calculadora ── */}
        <h2 className="registro__titulo-calc no-impresion">Calcula el registro en la web</h2>
        <div className="analizador__grid registro__grid">
          <section className="analizador__panel no-impresion">
            <h2>1. Datos</h2>
            <div className="analizador__subir">
              <button type="button" className="btn btn--secundario" onClick={() => inputRef.current?.click()}>
                📂 Subir plantilla rellenada
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={subir}
                aria-label="Subir plantilla Excel rellenada"
              />
              <button type="button" className="btn--texto" onClick={() => cargar(datosEjemplo(), '')}>
                Cargar ejemplo
              </button>
              <button type="button" className="btn--texto" onClick={vaciar}>
                Vaciar
              </button>
            </div>
            {archivo && <p className="analizador__archivo">{archivo}</p>}
            {cargando && <p className="analizador__ocr-progreso">Leyendo el Excel…</p>}
            {error && <p className="aviso aviso--alerta">{error}</p>}
            <p className="campo__ayuda">
              También puedes escribir los datos directamente en las tablas de abajo. El ejemplo usa datos ficticios.
            </p>

            <h2>2. Empresa</h2>
            <div className="campo-fila">
              <div className="campo">
                <label htmlFor="rr-razon">Razón social</label>
                <input id="rr-razon" value={empresa.razonSocial} onChange={(e) => setE('razonSocial', e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="rr-nif">NIF</label>
                <input id="rr-nif" value={empresa.nif} onChange={(e) => setE('nif', e.target.value)} />
              </div>
            </div>
            <div className="campo-fila">
              <div className="campo">
                <label htmlFor="rr-ini">Periodo de referencia. Inicio</label>
                <input id="rr-ini" type="date" value={empresa.inicio} onChange={(e) => setE('inicio', e.target.value)} />
              </div>
              <div className="campo">
                <label htmlFor="rr-fin">Periodo de referencia. Fin</label>
                <input id="rr-fin" type="date" value={empresa.fin} onChange={(e) => setE('fin', e.target.value)} />
              </div>
            </div>
            <div className="campo">
              <label htmlFor="rr-plantilla">Número de personas trabajadoras de la empresa</label>
              <input
                id="rr-plantilla"
                type="number"
                min="0"
                value={empresa.plantilla}
                onChange={(e) => setE('plantilla', e.target.value === '' ? '' : Number(e.target.value))}
              />
              <p className="campo__ayuda">Umbral del art. 28.3 ET: {resultado.umbral.texto}.</p>
            </div>
            <div className="campo-fila">
              <div className="campo">
                <label htmlFor="rr-consulta">Consulta previa a la representación legal</label>
                <input
                  id="rr-consulta"
                  type="date"
                  value={empresa.fechaConsulta}
                  onChange={(e) => setE('fechaConsulta', e.target.value)}
                />
              </div>
              <div className="campo">
                <label htmlFor="rr-elab">Elaboración del registro</label>
                <input
                  id="rr-elab"
                  type="date"
                  value={empresa.fechaElaboracion}
                  onChange={(e) => setE('fechaElaboracion', e.target.value)}
                />
              </div>
            </div>
            <p className="campo__ayuda">
              ¿Consulta con diez días de antelación? <strong>{resultado.consulta}</strong>
              {resultado.conservarHasta && (
                <>
                  {' '}
                  · Conservar hasta: <strong>{resultado.conservarHasta.split('-').reverse().join('/')}</strong>
                </>
              )}
            </p>
          </section>

          <section className="analizador__informe" id="informe-generado">
            <div className="analizador__informe-acciones">
              <h2>3. Resultado</h2>
              {hayDatos && (
                <div className="no-impresion">
                  <button type="button" className="btn btn--primario" onClick={exportar}>
                    ⬇ Descargar resultado (Excel)
                  </button>
                  <button type="button" className="btn btn--secundario" onClick={() => window.print()}>
                    Imprimir / PDF
                  </button>
                </div>
              )}
            </div>
            {!hayDatos ? (
              <p className="documento__vacio">
                Sube la plantilla rellenada, carga el ejemplo o escribe los datos de la plantilla en la tabla de abajo.
              </p>
            ) : (
              <>
                <p className="registro__resumen-personas">
                  {resultado.personas} personas · {resultado.mujeres} mujeres · {resultado.hombres} hombres
                  {empresa.razonSocial && <> · {empresa.razonSocial}</>}
                </p>
                <p className={`aviso ${claseJust}`} role="status">
                  ¿Hay que incluir justificación en el registro (art. 28.3 ET)? <strong>{just.texto}</strong>
                </p>
                <div className="registro__tabla-scroll">
                  <table className="calc__tabla calc__tabla--tramos registro__tabla">
                    <thead>
                      <tr>
                        <th>Magnitud (total empresa)</th>
                        <th>Media M</th>
                        <th>Media H</th>
                        <th>Brecha media</th>
                        <th>Mediana M</th>
                        <th>Mediana H</th>
                        <th>Brecha mediana</th>
                        <th>¿Umbral media?</th>
                        <th>¿Umbral mediana?</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resultado.magnitudes.map((m) => (
                        <tr key={m.nombre}>
                          <td>{m.nombre}</td>
                          <td>{eur(m.mediaM)}</td>
                          <td>{eur(m.mediaH)}</td>
                          <td>{pct(m.brechaMedia)}</td>
                          <td>{eur(m.medianaM)}</td>
                          <td>{eur(m.medianaH)}</td>
                          <td>{pct(m.brechaMediana)}</td>
                          <td>{chipSiNo(m.alcanzaMedia, resultado.umbral.valor === null)}</td>
                          <td>{chipSiNo(m.alcanzaMediana, resultado.umbral.valor === null)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="campo__ayuda">
                  Brecha = (hombres − mujeres) / hombres (art. 2 bis.4 RD 902/2020); positiva si cobran más los hombres.
                  El umbral compara el promedio mayor con el menor, sea cual sea el sexo favorecido.
                </p>

                {resultado.control.length > 0 && (
                  <>
                    <h3 className="registro__subtitulo">Control por agrupación (retribución total)</h3>
                    <div className="registro__tabla-scroll">
                      <table className="calc__tabla calc__tabla--tramos registro__tabla">
                        <thead>
                          <tr>
                            <th>Agrupación</th>
                            <th>M</th>
                            <th>H</th>
                            <th>Media anual</th>
                            <th>Mediana anual</th>
                            <th>Media por hora</th>
                            <th>Mediana por hora</th>
                            <th>¿Alcanza el umbral?</th>
                          </tr>
                        </thead>
                        <tbody>
                          {resultado.control.map((g) => (
                            <tr key={g.agrupacion}>
                              <td>{g.agrupacion}</td>
                              <td>{g.mujeres}</td>
                              <td>{g.hombres}</td>
                              {g.brechas.map((b, i) => (
                                <td key={i}>{pct(b)}</td>
                              ))}
                              <td>
                                <span
                                  className={`chip ${g.alcanza === 'SÍ' ? 'chip--rojo' : g.alcanza === 'NO' ? 'chip--verde' : 'chip--gris'}`}
                                >
                                  {g.alcanza}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}

                <h3 className="registro__subtitulo">Registro por concepto</h3>
                <div className="registro__filtros no-impresion">
                  <label>
                    Agrupación{' '}
                    <select value={agrupacionVista} onChange={(e) => setAgrupacionVista(Number(e.target.value))}>
                      {resultado.bloques.map((b, i) => (
                        <option key={b.agrupacion} value={i}>
                          {b.agrupacion} ({b.mujeres} M · {b.hombres} H)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={verTodosConceptos}
                      onChange={(e) => setVerTodosConceptos(e.target.checked)}
                    />{' '}
                    Ver también los conceptos que nadie percibe
                  </label>
                </div>
                <div className="registro__tabla-scroll">
                  <table className="calc__tabla calc__tabla--tramos registro__tabla">
                    <thead>
                      <tr>
                        <th rowSpan="2">Concepto</th>
                        <th rowSpan="2">M</th>
                        <th rowSpan="2">H</th>
                        <th colSpan="4">Cómputo anual</th>
                        <th colSpan="4">Por hora trabajada</th>
                      </tr>
                      <tr>
                        <th>Media M / H</th>
                        <th>Brecha</th>
                        <th>Mediana M / H</th>
                        <th>Brecha</th>
                        <th>Media M / H</th>
                        <th>Brecha</th>
                        <th>Mediana M / H</th>
                        <th>Brecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasVista.map((f) => (
                        <tr key={f.concepto} className={f.concepto.startsWith('Total') ? 'calc__tabla-total' : ''}>
                          <td>{f.concepto}</td>
                          <td>{f.mujeres}</td>
                          <td>{f.hombres}</td>
                          <td>
                            {eur(f.anual.mediaM)} / {eur(f.anual.mediaH)}
                          </td>
                          <td>{pct(f.anual.brechaMedia)}</td>
                          <td>
                            {eur(f.anual.medianaM)} / {eur(f.anual.medianaH)}
                          </td>
                          <td>{pct(f.anual.brechaMediana)}</td>
                          <td>
                            {eur(f.hora.mediaM)} / {eur(f.hora.mediaH)}
                          </td>
                          <td>{pct(f.hora.brechaMedia)}</td>
                          <td>
                            {eur(f.hora.medianaM)} / {eur(f.hora.medianaH)}
                          </td>
                          <td>{pct(f.hora.brechaMediana)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {resultado.avisos.length > 0 && (
              <ul className="analizador__avisos">
                {resultado.avisos.map((a) => (
                  <li key={a} className="aviso aviso--info">
                    {a}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* ── Tabla de personas ── */}
        <section className="analizador__panel registro__personas no-impresion" aria-labelledby="rr-personas">
          <h2 id="rr-personas">Datos por persona trabajadora (importes anuales realmente percibidos)</h2>
          <p className="campo__ayuda">
            Una fila por persona. Las horas son las efectivamente trabajadas en el periodo, incluidas las extraordinarias.
            Puedes cambiar el nombre de cada concepto en la cabecera.
          </p>
          <div className="registro__tabla-scroll">
            <table className="registro__editable">
              <thead>
                <tr>
                  <th>id</th>
                  <th>Sexo</th>
                  <th>Agrupación</th>
                  <th>Horas</th>
                  <th>
                    <input
                      aria-label="Nombre del concepto base"
                      value={nombres.base}
                      onChange={(e) => setNombres((n) => ({ ...n, base: e.target.value }))}
                    />
                  </th>
                  {nombres.complementos.map((c, j) => (
                    <th key={'c' + j}>
                      <input
                        aria-label={`Nombre del complemento ${j + 1}`}
                        value={c}
                        onChange={(e) =>
                          setNombres((n) => ({
                            ...n,
                            complementos: n.complementos.map((x, k) => (k === j ? e.target.value : x)),
                          }))
                        }
                      />
                    </th>
                  ))}
                  {nombres.extrasalariales.map((c, j) => (
                    <th key={'e' + j} className="registro__extra">
                      <input
                        aria-label={`Nombre de la percepción extrasalarial ${j + 1}`}
                        value={c}
                        onChange={(e) =>
                          setNombres((n) => ({
                            ...n,
                            extrasalariales: n.extrasalariales.map((x, k) => (k === j ? e.target.value : x)),
                          }))
                        }
                      />
                    </th>
                  ))}
                  <th>
                    <span className="visualmente-oculto">Quitar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {personas.map((p, i) => (
                  <tr key={i}>
                    <td>
                      <input aria-label={`id fila ${i + 1}`} value={p.id} onChange={(e) => setP(i, 'id', e.target.value)} />
                    </td>
                    <td>
                      <select aria-label={`Sexo fila ${i + 1}`} value={p.sexo} onChange={(e) => setP(i, 'sexo', e.target.value)}>
                        <option value="">—</option>
                        <option>Mujer</option>
                        <option>Hombre</option>
                      </select>
                    </td>
                    <td>
                      <input
                        aria-label={`Agrupación fila ${i + 1}`}
                        list="rr-grupos"
                        value={p.grupo}
                        onChange={(e) => setP(i, 'grupo', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`Horas fila ${i + 1}`}
                        inputMode="decimal"
                        value={p.horas}
                        onChange={(e) => setP(i, 'horas', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        aria-label={`${nombres.base} fila ${i + 1}`}
                        inputMode="decimal"
                        value={p.base}
                        onChange={(e) => setP(i, 'base', e.target.value)}
                      />
                    </td>
                    {nombres.complementos.map((c, j) => (
                      <td key={'c' + j}>
                        <input
                          aria-label={`${c} fila ${i + 1}`}
                          inputMode="decimal"
                          value={p.complementos[j] ?? ''}
                          onChange={(e) => setP(i, 'complementos', e.target.value, j)}
                        />
                      </td>
                    ))}
                    {nombres.extrasalariales.map((c, j) => (
                      <td key={'e' + j} className="registro__extra">
                        <input
                          aria-label={`${c} fila ${i + 1}`}
                          inputMode="decimal"
                          value={p.extrasalariales[j] ?? ''}
                          onChange={(e) => setP(i, 'extrasalariales', e.target.value, j)}
                        />
                      </td>
                    ))}
                    <td>
                      <button
                        type="button"
                        className="btn--texto"
                        aria-label={`Quitar fila ${i + 1}`}
                        onClick={() => setPersonas((ps) => (ps.length > 1 ? ps.filter((_, n) => n !== i) : [personaVacia(1)]))}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="rr-grupos">
              {resultado.bloques.slice(1).map((b) => (
                <option key={b.agrupacion} value={b.agrupacion} />
              ))}
            </datalist>
          </div>
          <div className="analizador__acciones">
            <button
              type="button"
              className="btn btn--secundario"
              disabled={personas.length >= MAX_PERSONAS}
              onClick={() => setPersonas((ps) => [...ps, personaVacia(ps.length + 1, nombres)])}
            >
              + Añadir persona
            </button>
          </div>
        </section>

        <p className="documento__cierre">
          Normas que aplica: artículo 28, apartados 2 y 3, del Estatuto de los Trabajadores, en la redacción del Real
          Decreto-ley 39/2026; artículos 2 bis.4, 5.2, 5.6, 5.7, 6 y 12.2 del Real Decreto 902/2020. Las empresas con
          auditoría retributiva deben reflejar además las medias de los puestos de igual valor (art. 6): pueden usar esos
          puestos como agrupación. {textoCopyright()} {TEXTO_LICENCIA}
        </p>
      </div>
    </div>
  )
}
