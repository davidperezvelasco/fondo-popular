/*
 * Escribe los documentos de la web desde una sola plantilla: la dirección general, un portal por federación,
 * la página 404 de Pages y el sitemap. Uso: node genera-html.mjs   (con --comprueba no escribe y falla si algo cambió)
 * Los portales (nombre, carpeta) salen de front.js: no se repiten aquí.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const { PORTALES } = createRequire(import.meta.url)('./front.js');
const SITIO = 'https://davidperezvelasco.github.io/fondo-popular/';
const API = 'https://api.example.invalid';

function documento({ codigo = '', slug = '', titulo, descripcion, h1, enlaces }) {
  const url = SITIO + (slug ? slug + '/' : '');
  const raiz = slug ? '../' : './';
  const ld = '\n  ' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Fondo Popular' + (codigo ? ' ' + PORTALES[codigo].nombre : ''),
    url, description: descripcion, inLanguage: 'es-ES' }) + '\n  ';
  const sha = createHash('sha256').update(ld, 'utf8').digest('base64');
  return `<!doctype html>
<html lang="es" data-tema="claro"${codigo ? ` data-federacion="${codigo}"` : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'sha256-${sha}'; style-src 'self'; style-src-attr 'none'; connect-src 'self' ${API}; img-src 'self' ${API} https://tile.openstreetmap.org data:; font-src 'none'; object-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'">
  <!-- La primera consulta no espera a abrir la conexión con el servidor de datos. -->
  <link rel="preconnect" href="${API}" crossorigin>
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${url}">
  <meta name="theme-color" content="#11181F">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="Fondo Popular">
  <meta property="og:title" content="${titulo}">
  <meta property="og:description" content="${descripcion}">
  <meta property="og:url" content="${url}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${titulo}">
  <meta name="twitter:description" content="${descripcion}">
  <meta name="referrer" content="no-referrer">
  <title>${titulo}</title>
  <meta name="description" content="${descripcion}">
  <script type="application/ld+json">${ld}</script>
  <link rel="icon" href="${raiz}favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${raiz}estilo.css?v=__VERSION__">
  <script defer src="${raiz}front.js?v=__VERSION__"></script>
</head>
<body>
  <a class="saltar" href="#contenido">Saltar al contenido</a>
  <div id="app"></div>
  <noscript><h1>${h1}</h1><p>${descripcion}</p>${enlaces}<p>Activa JavaScript para consultar resultados y clasificaciones.</p></noscript>
</body>
</html>
`;
}

const lista = Object.values(PORTALES);
const aPortales = (raiz) => '<ul>' + lista.map((p) => `<li><a href="${raiz}${p.slug}/">Fútbol de ${p.nombre}</a></li>`).join('') + '</ul>';
const salidas = {
  'index.html': documento({
    titulo: 'Fondo Popular — Fútbol federado de Castilla y León y Extremadura',
    descripcion: 'Resultados, clasificaciones, jornadas, actas y pronósticos del fútbol federado de Castilla y León y Extremadura.',
    h1: 'El fútbol federado, cerca de ti', enlaces: aPortales('./'),
  }),
};
for (const p of lista) {
  salidas[p.slug + '/index.html'] = documento({
    codigo: p.codigo, slug: p.slug, titulo: `Fútbol de ${p.nombre} — Fondo Popular ${p.nombre}`,
    descripcion: p.entrada, h1: 'Fútbol de ' + p.nombre, enlaces: '<p><a href="../">Todas las federaciones</a></p>',
  });
}
/* Pages la sirve en cualquier dirección que no exista: por eso lleva rutas completas y ningún programa. */
salidas['404.html'] = `<!doctype html>
<html lang="es" data-tema="claro">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="robots" content="noindex">
  <title>Página no encontrada — Fondo Popular</title>
  <link rel="icon" href="/fondo-popular/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/fondo-popular/estilo.css?v=__VERSION__">
</head>
<body>
  <main class="pagina pila">
    <h1>Página no encontrada</h1>
    <p>La dirección no existe o el enlace está roto. Entra por tu federación:</p>
    ${aPortales('/fondo-popular/')}
  </main>
</body>
</html>
`;
salidas['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...lista.map((p) => p.slug + '/')]
    .map((r) => `<url><loc>${SITIO}${r}</loc><changefreq>daily</changefreq></url>`).join('')}</urlset>
`;

const comprueba = process.argv.includes('--comprueba');
let distintos = 0;
for (const [nombre, texto] of Object.entries(salidas)) {
  const ruta = join(AQUI, nombre);
  if (existsSync(ruta) && readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n') === texto) continue;
  distintos += 1;
  console.log((comprueba ? 'no está al día: ' : 'escrito: ') + nombre);
  if (!comprueba) { mkdirSync(dirname(ruta), { recursive: true }); writeFileSync(ruta, texto, 'utf8'); }
}
if (comprueba && distintos) process.exit(1);
