import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

// Aviso de autoría al principio de cada archivo de código publicado.
const AVISO = `/*! © ${new Date().getFullYear()} Jesús María Prieto Valbuena · preparadoritsstoledo.es · Todos los derechos reservados. Prohibida su copia, reproducción, distribución o transformación, total o parcial, sin autorización expresa del autor (RDLeg 1/1996, de Propiedad Intelectual). */\n`

function avisoAutoria() {
  return {
    name: 'aviso-autoria',
    apply: 'build',
    // Se escribe sobre los archivos ya generados para que el aviso quede en la primera línea
    writeBundle(opciones, bundle) {
      for (const nombre of Object.keys(bundle)) {
        if (!/\.(js|css)$/.test(nombre)) continue
        const ruta = path.join(opciones.dir, nombre)
        const codigo = fs.readFileSync(ruta, 'utf8')
        if (!codigo.startsWith('/*! ©')) fs.writeFileSync(ruta, AVISO + codigo)
      }
    },
  }
}

// Política de contenido: la misma de public/.htaccess, incluida también en la página
// por si el servidor no envía las cabeceras. Si se añade un servicio externo, hay
// que autorizarlo en los dos sitios.
function politicaContenido() {
  const linea = fs.readFileSync(new URL('./public/.htaccess', import.meta.url), 'utf8').match(/Content-Security-Policy "([^"]+)"/)
  if (!linea) throw new Error('Falta Content-Security-Policy en public/.htaccess')
  const csp = linea[1].replace(/; frame-ancestors [^;]+/, '') // no se admite en <meta>
  return {
    name: 'politica-contenido',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
    ],
  }
}

// https://vitejs.dev/config/
// base: './' permite desplegar en GitHub Pages o cualquier subcarpeta sin reconfigurar.
export default defineConfig({
  plugins: [react(), avisoAutoria(), politicaContenido()],
  base: './',
})
