# Fondo Popular · front estático para GitHub Pages (producción)

Front sin personas para Castilla y León y Extremadura. Consume únicamente
la API pública mínima de cuatro GET (`calendario`, `competicion`, `acta`
reducida y `estadisticas`, bajo `/api/v1/publico/`) y, si el servicio no
responde o limita (429/503/red), cae a las instantáneas estáticas JSON de
30 min con un aviso claro de antigüedad («datos de hace N min»).
Desconocido nunca se muestra como cero.

Pantallas (fragmentos tras `#`): Hoy/agenda con selector de federación y
fecha, Competición con pestañas Clasificación/Jornada/Estadísticas, Acta
reducida y Guardados. Sin cuentas: favoritos e intereses (equipos,
competiciones y partidos) en `localStorage`, con exportar/importar JSON
y borrado total. Sin cookies, sin telemetría y sin framework.

## Archivos publicables

| Archivo | Para qué |
|---|---|
| `index.html` | Carcasa, CSP estricta por meta y navegación |
| `estilo.css` | Tokens, móvil primero (360 px) y escritorio |
| `front.js` | Datos (API → instantánea → sesión), pantallas y guardados |
| `config.json` | Base de la API e instantáneas (no lleva claves) |
| `instantanea/` | Copia estática opcional (`calendario/AAAA-MM-DD.json`, `competicion/{grupo}.json`, `estadisticas/{grupo}.json`, `acta/{partido}.json`, `jornada/{grupo}/{n}.json`) |

En producción, `config.json` lo genera el workflow con `vars.API_ORIGIN`
y **sin** muestra de laboratorio. La copia de desarrollo de esta carpeta
sí trae `"muestra": "muestra.json"` para trabajar sin servidor: la
muestra solo se usa cuando la API no responde, y nunca llega a Pages.

## Desarrollo local sin red

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Abrir [Hoy](http://127.0.0.1:8000/) (por defecto, muestra de Soria del
12/12/2026) o la [competición de ejemplo](http://127.0.0.1:8000/#competicion/4931).
La jornada se resuelve por instantánea o muestra: la API pública de
cuatro lecturas no incluye una ruta de jornada.

## Pruebas

```powershell
node --test pruebas-node.test.mjs   # helpers puros y seguridad estática, sin red
node prueba-pages.cjs               # Playwright + axe, sin red, con capturas en pantallas/
```

La segunda sirve una carpeta temporal de producción simulada (config sin
muestra e instantáneas de prueba), intercepta la API pública y verifica
las cuatro pantallas, la caída a instantánea con aviso, el 404 sin
rescate, los guardados (persistencia, exportar/importar/borrar), un
nombre de equipo hostil y axe sin infracciones graves a 360 y 1280 px.
Requiere el Playwright del proyecto (`pnpm install --prefer-offline` en
la raíz del repo); si no está, falla con el motivo exacto y quedan las
pruebas Node.

## Despliegue en un repositorio limpio (aislado de este repo privado)

1. Crear un repositorio **nuevo y limpio** (sin historia de este repo).
2. Copiar a su raíz solo `index.html`, `estilo.css`, `front.js`,
   `.github/workflows/pages.yml` y, si se quiere respaldo sin servidor,
   la carpeta `instantanea/` generada por
   `scripts/genera-instantanea-publica.mjs` (ya escaneada contra datos
   prohibidos). No copiar `muestra.json`, `local.cjs`, `prueba*.cjs`,
   `pantallas/` ni ningún dato local.
3. En GitHub: Settings → Pages → Source: **GitHub Actions**; crear la
   variable `vars.API_ORIGIN` con el origen exacto de la API
   (`https://api.<dominio>`, sin ruta). El workflow lo valida, lo mete en
   la CSP de `index.html` y en `config.json`, y publica solo `_site`.
4. Ejecutar el workflow a mano (`workflow_dispatch`, rama `main`).
   Ningún push a este repo privado publica nada aquí.

La apertura real exige además las decisiones de David (dominio, túnel de
Cloudflare, proxy exclusivo, prueba de carga E2): ver
[`API-PUBLICA-LISTA-2026-12-13.md`](../../docs/plataforma-web/API-PUBLICA-LISTA-2026-12-13.md)
y el informe [`FRONT-PAGES-LISTO-2026-12-13.md`](../../docs/plataforma-web/FRONT-PAGES-LISTO-2026-12-13.md).

Material de laboratorio que no se publica: `muestra.json`, `muestra.py`,
`local.cjs` (adaptador antiguo a la v1 privada), `comprobar-parches.cjs`,
`prueba.cjs` (del prototipo anterior) y `pantallas/`.
