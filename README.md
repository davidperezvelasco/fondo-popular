# Fondo Popular · front estático para GitHub Pages

Web pública de Fondo Popular: resultados, clasificaciones, jornadas, actas, equipos, búsqueda y
pronósticos de Castilla y León y Extremadura. Sin framework, sin cookies, sin fotos de personas y sin
telemetría. Todo texto entra por `textContent`.

## Portales por federación

Una sola aplicación y tres puertas: la portada general (`/`), `/castilla-y-leon/` y `/extremadura/`.
Cada portal fija la federación en `<html data-federacion>` y filtra portada, buscador, competiciones,
próximos, calendario y guardados. Los HTML, el 404, `site.webmanifest`, el sitemap y `robots.txt` los escribe `genera-html.mjs`:
no se editan a mano (`node genera-html.mjs`; con `--comprueba` sólo verifica que están al día).

## Instalación como aplicación web

La portada y los dos portales comparten un manifiesto. En navegadores compatibles, el icono FP abre la
portada general en una ventana independiente. Las rutas relativas mantienen la instalación dentro de
`/fondo-popular/` en Pages y de `/` en el servidor. Son orígenes independientes. Usa Pages para difusión.
La aplicación necesita conexión. No registra un service worker y la copia `instantanea/` se consulta por red.
La instalación no añade un widget nativo al escritorio.

## Widget insertable

`/widget/` es una página aparte (`widget/widget.html`, `widget.js`, `widget.css`; no carga `front.js`) que
pinta `GET /api/v1/widget` para incrustarla en otra web. Sin cookies, almacenamiento ni analítica y con `noindex`.

```html
<iframe src="https://davidperezvelasco.github.io/fondo-popular/widget/?equipos=20325&amp;cantidad=5"
        title="Próximos partidos" width="100%" height="420" loading="lazy"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        style="border:0;max-width:640px"></iframe>
```

Parámetros: `clubes`, `equipos` (id de inscripción), `grupos`, `competiciones` (ids por comas; 12 en total),
`categorias` (sólo filtra clubes), `rango` (`proximos`, `hoy`, `finde`, `semana`), `cantidad` (1–20) y `tema`
(`claro` u `oscuro`; sin él, el del sistema). `allow-same-origin` es necesario: sin él la API responde 403.
El workflow lo publica y copia `widget.html` como `widget/index.html`. `genera-html.mjs` no lo genera.
**Botón «Insertar widget»:** disponible en las fichas de equipo, club y competición (rango, cantidad, tema, vista previa en iframe y código para copiar). La vista previa usa `frame-src 'self'`; el widget insertado en webs de terceros debe apuntar a Pages (`X-Frame-Options` del servidor exceptúa `/widget/`).

## Buscadores y enlaces compartidos

Las tres páginas tienen URL canónica bajo `/fondo-popular/`, título y descripción propios, datos
estructurados y una imagen compartida para Open Graph y X. Conserva `og-image.png` junto al generador,
que comprueba su formato y tamaño (1200 × 630). La imagen se descarga desde Pages, sin consultar la API.
Las vistas con `#/` comparten la tarjeta del documento que las sirve. El sitemap sólo enumera los tres HTML
indexables. El 404 tiene `noindex` y enlaces independientes de la profundidad de la ruta.

El `robots.txt` del proyecto declara el sitemap, pero la ruta que consultan los rastreadores es
`/robots.txt` en la raíz del dominio. Si se dispone de una propiedad verificada, enviar
<https://davidperezvelasco.github.io/fondo-popular/sitemap.xml> directamente a Search Console.

## Pantallas

- Inicio (`#/`): elección de portal en la raíz; en cada portal, buscador, atajo a los resultados del fin de
  semana, accesos por división y favoritos. Al pie, cifras de lo publicado contadas del catálogo (sin porcentajes).
- Competiciones (`#/competiciones`): filtros por federación, temporada, categoría, provincia y texto.
- Competición (`#/competicion/{id}`): clasificación con forma, último y próximo partido, jornada,
  estadísticas, clasificación estimada y enlace a actas. Sólo se llama «final» si el calendario conocido
  llega a las jornadas previstas; si no, dice «Estimación con las 18 jornadas publicadas de 27».
- Partido (`#/partido/{id}`): marcador, predicción 1-X-2, cronología, alineaciones, árbitro y cuerpo técnico.
- Equipo, jugador y club (`#/equipo/{id}`, `#/jugador/{id}`, `#/club/{id}`).
- Árbitro (`#/arbitro/{id}`), Campo (`#/campo/{id}`) y Mapa de campos (`#/campos`, agrupando marcadores por ubicación con Leaflet vendorizado y OpenStreetMap).
- Próximos (`#/proximos`), Calendario (`#/calendario`), Buscar (`#/buscar?q=`), Guardados (`#/guardados`).
  El calendario agrupa por competición y pliega los grupos cuando hay más de 40 partidos.

Los nombres que la fuente escribe enteros en mayúsculas se presentan en tipo título (sin añadir tildes a
personas ni equipos). En móvil las tablas enseñan puesto, equipo, partidos, diferencia y puntos; el resto va
bajo el nombre.

Consume la API de lectura del servidor a través de `facylf-api-gate`:
`/api/v1/publico/{catalogo,predicciones,simulacion,destacados,...}`, `/api/v1/calendario`,
`/api/v1/competiciones/{id}`, `/api/v1/estadisticas/competicion/{id}`, `/api/v1/acta/{id}`,
`/api/v1/ficha/{equipo,jugador,club}/{id}` y `/api/buscar`. El origen y los orígenes CORS se fijan en
el servidor; el front solo lee `config.json`.

## Despliegue

1. Repositorio limpio y público: <https://github.com/davidperezvelasco/fondo-popular>.
2. Copiar a su raíz los HTML (`index.html`, `404.html`, `castilla-y-leon/`, `extremadura/`), `sitemap.xml`,
   `robots.txt`, `favicon.svg`, `og-image.png`, `site.webmanifest`, `icon-192.png`, `icon-512.png`,
   `apple-touch-icon.png`, `mask-icon.svg`, `campos-mapa.json`, `vendor/leaflet/`, `genera-html.mjs`,
   `actualiza-instantanea.mjs`, `estilo.css`, `front.js`, `widget/` y `.github/workflows/`.
   Sin `actualiza-instantanea.mjs` o sin `widget/` el workflow falla y no publica nada.
3. Variable `vars.API_ORIGIN=https://servidor.tail4263a0.ts.net`.
4. Workflow manual `Fondo Popular` (rama `main`) que construye `_site` y despliega en Pages.
   El workflow sustituye `__VERSION__` por el id de la ejecución para evitar caché vieja de CSS/JS.

## Copia de respaldo

`instantanea/` es lo que enseña el front si la API no responde. El workflow la prepara siempre con
`actualiza-instantanea.mjs` antes de subir nada:

- **Sin la variable `RENOVAR_INSTANTANEA`** (estado actual) no lee la API: vuelve a subir la copia más reciente entre
  la del repositorio y la publicada. Así un despliegue del front no hace retroceder los datos.
- **Con `RENOVAR_INSTANTANEA=si`** lee sólo recursos públicos de la API, una petición cada 1,5 s, y valida el lote
  entero: contrato exacto de campos, federaciones publicadas, fechas de generación, tablas completas y ningún retroceso
  respecto a lo publicado. Si algo falla no se sube nada y Pages sigue sirviendo la última copia buena.

Para activarla: crear la variable de repositorio `RENOVAR_INSTANTANEA` con valor `si`. Eso activa también la tarea
programada (10:37, 15:37 y 19:37 UTC). Para probar antes una vez, ejecutar el workflow a mano con la variable puesta. No
necesita secretos. GitHub desactiva las tareas programadas de un repositorio público tras 60 días sin actividad.
Para desactivarla, borrar la variable.

## Pruebas

```powershell
node --test pruebas-node.test.mjs actualiza-instantanea.test.mjs
```

Comprobado también en navegador real contra la API (portada, competición 2939, acta 2273690, equipo
30588, búsqueda, calendario y móvil 390 px).
