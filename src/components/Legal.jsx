import { useEffect } from 'react'
import { marca, preparador } from '../data/sitio.js'
import { titular, FECHA_LEGAL } from '../data/legal.js'
import { TEXTO_LICENCIA } from '../data/autoria.js'

export default function Legal() {
  useEffect(() => window.scrollTo(0, 0), [])
  const correo = <a href={`mailto:${marca.email}`}>{marca.email}</a>

  return (
    <div className="analizador">
      <header className="analizador__hero">
        <div className="contenedor">
          <a className="analizador__volver" href="#inicio">← Volver a la web</a>
          <h1>Aviso legal, privacidad y cookies</h1>
        </div>
      </header>

      <main className="contenedor legal">
        <h2>Aviso legal</h2>
        <p>
          Titular de la web: {preparador.nombre}.
          {titular.nif && <> NIF: {titular.nif}.</>}
          {titular.domicilio && <> Domicilio: {titular.domicilio}.</>} Correo electrónico: {correo}.
        </p>
        <p>
          Esta web informa sobre la preparación de la oposición a la Inspección de Trabajo y Seguridad Social y ofrece
          herramientas gratuitas. Se publica a título personal: no es una web oficial de la Inspección ni expresa su
          criterio.
        </p>
        <p>
          Las herramientas son orientativas y pueden contener errores. Comprueba los resultados con la normativa vigente
          y la documentación del caso antes de utilizarlos.
        </p>
        <p>{TEXTO_LICENCIA}</p>

        <h2>Política de privacidad</h2>
        <h3>Responsable</h3>
        <p>{preparador.nombre}. Contacto: {correo}.</p>
        <h3>Formulario de contacto</h3>
        <ul>
          <li><strong>Datos:</strong> nombre, correo electrónico y el mensaje que escribas.</li>
          <li><strong>Finalidad:</strong> responder a tu consulta o a tu solicitud de plaza.</li>
          <li>
            <strong>Base jurídica:</strong> la aplicación, a petición tuya, de medidas previas a un contrato (art.
            6.1.b del Reglamento General de Protección de Datos).
          </li>
          <li>
            <strong>Destinatarios:</strong> el mensaje llega por correo a través de FormSubmit (formsubmit.co), un
            servicio externo que puede tratar los datos fuera de la Unión Europea. Si lo prefieres, escribe directamente
            a {correo}.
          </li>
          <li>
            <strong>Conservación:</strong> el tiempo necesario para atender tu solicitud y, después, durante los plazos
            de prescripción de las posibles responsabilidades.
          </li>
        </ul>
        <h3>Archivos y datos que introduces en las herramientas</h3>
        <p>
          Se procesan en tu navegador y no se envían al titular de la web. Para leer documentos escaneados, el navegador
          descarga el programa de reconocimiento de texto desde cdn.jsdelivr.net; el documento no se envía.
        </p>
        <h3>Contador de visitas</h3>
        <p>
          La portada consulta un contador externo (abacus.jasoncameron.dev), que recibe, como cualquier servidor, tu
          dirección IP.
        </p>
        <h3>Tus derechos</h3>
        <p>
          Puedes pedir el acceso, la rectificación, la supresión, la limitación o la portabilidad de tus datos, u
          oponerte a su uso, escribiendo a {correo}. También puedes reclamar ante la{' '}
          <a href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">
            Agencia Española de Protección de Datos
          </a>
          .
        </p>

        <h2>Cookies y almacenamiento</h2>
        <p>
          Esta web no instala cookies propias, ni publicitarias ni de análisis. Las herramientas de transporte guardan en
          tu navegador solo sus ajustes, necesarios para que funcionen.
        </p>
        <p>
          El vídeo de YouTube y las publicaciones de X no se cargan hasta que pulsas para verlos. A partir de entonces,
          esos servicios pueden usar sus propias cookies.
        </p>
        <p>Última actualización: {FECHA_LEGAL}.</p>
      </main>
    </div>
  )
}
