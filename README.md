# Fondo Popular · front estático para GitHub Pages

Web pública de Fondo Popular: resultados, clasificaciones, jornadas, actas, equipos, búsqueda y
pronósticos de Castilla y León y Extremadura. Sin framework, sin cookies, sin fotos de personas y sin
telemetría. Todo texto entra por `textContent`.

## Portales por federación

Una sola aplicación y tres puertas: la portada general (`/`), `/castilla-y-leon/` y `/extremadura/`.
Cada portal fija la federación en `<html data-federacion>` y filtra portada, buscador, competiciones,
próximos, calendario y guardados. Los HTML, el 404 y el sitemap los escribe `genera-html.mjs`:
no se editan a mano (`node genera-html.mjs`; con `--comprueba` sólo verifica que están al día).

## Pantallas

- Inicio (`#/`): elección de portal en la raíz; en cada portal, buscador, accesos por división y favoritos.
- Competiciones (`#/competiciones`): filtros por federación, temporada, categoría, provincia y texto.
- Competición (`#/competicion/{id}`): clasificación con forma, último y próximo partido, jornada,
  estadísticas, clasificación final estimada y enlace a actas.
- Partido (`#/partido/{id}`): marcador, predicción 1-X-2, cronología, alineaciones, árbitro y cuerpo técnico.
- Equipo, jugador y club (`#/equipo/{id}`, `#/jugador/{id}`, `#/club/{id}`).
- Próximos (`#/proximos`), Calendario (`#/calendario`), Buscar (`#/buscar?q=`), Guardados (`#/guardados`).

Consume la API de lectura del servidor a través de `facylf-api-gate`:
`/api/v1/publico/{catalogo,predicciones,simulacion,destacados,...}`, `/api/v1/calendario`,
`/api/v1/competiciones/{id}`, `/api/v1/estadisticas/competicion/{id}`, `/api/v1/acta/{id}`,
`/api/v1/ficha/{equipo,jugador,club}/{id}` y `/api/buscar`. El origen y los orígenes CORS se fijan en
el servidor; el front solo lee `config.json`.

## Despliegue

1. Repositorio limpio y público: <https://github.com/davidperezvelasco/fondo-popular>.
2. Copiar a su raíz los HTML (`index.html`, `404.html`, `castilla-y-leon/`, `extremadura/`), `sitemap.xml`,
   `genera-html.mjs`, `estilo.css`, `front.js` y `.github/workflows/`.
3. Variable `vars.API_ORIGIN=https://servidor.tail4263a0.ts.net`.
4. Workflow manual `Fondo Popular` (rama `main`) que construye `_site` y despliega en Pages.
   El workflow sustituye `__VERSION__` por el id de la ejecución para evitar caché vieja de CSS/JS.

## Pruebas

```powershell
node --test pruebas-node.test.mjs
```

Comprobado también en navegador real contra la API (portada, competición 2939, acta 2273690, equipo
30588, búsqueda, calendario y móvil 390 px).
