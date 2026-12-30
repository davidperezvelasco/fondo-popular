/*
 * Escribe los documentos de la web desde una sola plantilla: la dirección general, un portal por federación,
 * la página 404 de Pages, el manifiesto, el sitemap y robots.txt. Uso: node genera-html.mjs   (con --comprueba no escribe y falla si algo cambió)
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
const RUTA = new URL(SITIO).pathname;
const archivoImagen = 'og-image.png';
const IMAGEN = SITIO + archivoImagen;
const TEMA = '#11181F';
const MANIFEST = {
  name: 'Fondo Popular',
  short_name: 'Fondo Popular',
  description: 'Consulta horarios, resultados y clasificaciones del fútbol federado de Castilla y León y Extremadura.',
  lang: 'es',
  start_url: './',
  scope: './',
  display: 'standalone',
  theme_color: TEMA,
  background_color: '#F4F6F8',
  icons: [
    { src: './icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: './icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

function compruebaPng(archivo, ancho, alto) {
  const png = readFileSync(join(AQUI, archivo));
  if (png.length < 24 || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
      png.readUInt32BE(16) !== ancho || png.readUInt32BE(20) !== alto) {
    throw new Error(`${archivo} debe ser un PNG de ${ancho} × ${alto}`);
  }
}
compruebaPng(archivoImagen, 1200, 630);
compruebaPng('apple-touch-icon.png', 180, 180);
for (const icono of MANIFEST.icons) {
  if (icono.purpose === 'any') compruebaPng(icono.src, ...icono.sizes.split('x').map(Number));
}

function iconos(raiz) {
  return `<link rel="icon" href="${raiz}favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" sizes="180x180" href="${raiz}apple-touch-icon.png">
  <link rel="mask-icon" href="${raiz}mask-icon.svg" color="#0B7285">`;
}
const ALT = 'Fondo Popular — Resultados y horarios del fútbol federado de Castilla y León y Extremadura';
const sitioWeb = { '@type': 'WebSite', '@id': SITIO + '#website', name: 'Fondo Popular', url: SITIO, inLanguage: 'es-ES' };

function documento({ codigo = '', slug = '', titulo, descripcion, h1, robots = 'index,follow', canonical = '' }) {
  const url = SITIO + (slug ? slug + '/' : '');
  const canonica = canonical || url;
  const raiz = slug ? '../' : './';
  const ld = '\n  ' + JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [sitioWeb, {
      '@type': codigo ? 'CollectionPage' : 'WebPage', name: titulo, url, description: descripcion,
      inLanguage: 'es-ES', isPartOf: { '@id': sitioWeb['@id'] }, image: IMAGEN,
    }],
  }) + '\n  ';
  const sha = createHash('sha256').update(ld, 'utf8').digest('base64');
  return `<!doctype html>
<html lang="es" data-tema="claro"${codigo ? ` data-federacion="${codigo}"` : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; manifest-src 'self'; script-src 'self' 'sha256-${sha}'; style-src 'self'; style-src-attr 'none'; connect-src 'self' ${API}; img-src 'self' ${API} https://tile.openstreetmap.org data:; font-src 'none'; object-src 'none'; worker-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="same-origin">
  <link rel="preconnect" href="${API}" crossorigin>
  <meta name="robots" content="${robots}">
  <link rel="canonical" href="${canonica}">
  <meta name="theme-color" content="${TEMA}">
  <meta name="application-name" content="${MANIFEST.name}">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="${MANIFEST.short_name}">
  <meta name="apple-mobile-web-app-status-bar-style" content="black">
  <link rel="manifest" href="${raiz}site.webmanifest">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="Fondo Popular">
  <meta property="og:title" content="${titulo}">
  <meta property="og:description" content="${descripcion}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${IMAGEN}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${ALT}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${titulo}">
  <meta name="twitter:description" content="${descripcion}">
  <meta name="twitter:image" content="${IMAGEN}">
  <meta name="twitter:image:alt" content="${ALT}">
  <title>${titulo}</title>
  <meta name="description" content="${descripcion}">
  <script type="application/ld+json">${ld}</script>
  ${iconos(raiz)}
  <link rel="stylesheet" href="${raiz}estilo.css?v=__VERSION__">
  <script defer src="${raiz}front.js?v=__VERSION__"></script>
</head>
<body>
  <a class="saltar" href="#contenido">Saltar al contenido</a>
  <div id="app">
    <main id="contenido" tabindex="-1" class="pagina pila">
      <h1>${h1}</h1>
      <p>${descripcion}</p>
      <noscript>
        <p>Activa JavaScript y recarga la página para buscar tu equipo, consultar el calendario y abrir las actas de los partidos.</p>
        <nav aria-label="Portada y federaciones">
          ${aPortales(raiz, codigo)}
        </nav>
      </noscript>
    </main>
  </div>
</body>
</html>
`;
}

const lista = Object.values(PORTALES);
function aPortales(raiz, actual) {
  return '<ul>' + lista.filter((p) => p.codigo !== actual)
    .map((p) => `<li><a href="${raiz}${p.slug}/">Fútbol de ${p.nombre}</a></li>`).join('') + '</ul>';
}
const descripciones = {
  'castilla-leon': 'Elige tu provincia y consulta las competiciones de Castilla y León. Encuentra horarios, resultados, clasificaciones y actas de fútbol base y aficionados.',
  extremadura: 'Sigue la Primera y la Segunda Extremeña, el fútbol base, el femenino y el fútbol sala en Extremadura. Consulta horarios, resultados y clasificaciones.',
};
const salidas = {
  'site.webmanifest': JSON.stringify(MANIFEST, null, 2) + '\n',
  'index.html': documento({
    titulo: 'Fondo Popular — Fútbol federado de Castilla y León y Extremadura',
    descripcion: 'Consulta resultados y horarios del fútbol federado de Castilla y León y Extremadura. El inicio lleva a Castilla y León; Extremadura tiene su propia portada.',
    h1: 'Fondo Popular — Fútbol federado de Castilla y León y Extremadura',
    robots: 'noindex,follow',
    canonical: SITIO + 'castilla-y-leon/',
  }),
};
for (const p of lista) {
  salidas[p.slug + '/index.html'] = documento({
    codigo: p.codigo, slug: p.slug, titulo: `Fútbol de ${p.nombre} · Resultados y horarios — Fondo Popular`,
    descripcion: descripciones[p.codigo] ?? p.entrada, h1: `Resultados y horarios del fútbol de ${p.nombre}`,
  });
}
/* Pages la sirve en cualquier dirección que no exista: por eso lleva rutas completas y ningún programa. */
salidas['404.html'] = `<!doctype html>
<html lang="es" data-tema="claro">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; style-src-attr 'none'; img-src 'self'; base-uri 'none'; form-action 'none'">
  <meta name="referrer" content="same-origin">
  <meta name="theme-color" content="${TEMA}">
  <meta name="robots" content="noindex">
  <title>Página no encontrada — Fondo Popular</title>
  ${iconos(RUTA)}
  <link rel="stylesheet" href="${RUTA}estilo.css?v=__VERSION__">
</head>
<body>
  <main class="pagina pila">
    <h1>Página no encontrada</h1>
    <p>Revisa la dirección o elige tu federación para buscar un equipo, un campo o una competición.</p>
    <nav aria-label="Portada y federaciones">${aPortales(RUTA)}</nav>
  </main>
</body>
</html>
`;
salidas['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${lista.map((p) => `  <url><loc>${SITIO}${p.slug}/</loc></url>`).join('\n')}
</urlset>
`;
salidas['robots.txt'] = `User-agent: *
Allow: ${RUTA}
Sitemap: ${SITIO}sitemap.xml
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
