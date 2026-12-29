'use strict';
/*
 * Widget insertable de Fondo Popular: pinta `GET /api/v1/widget` dentro de una página propia.
 * Sin cookies, sin almacenamiento y sin analítica. Todo texto entra por textContent.
 *
 *   <iframe src="https://…/fondo-popular/widget/?equipos=ID&rango=proximos&cantidad=5"
 *           title="Próximos partidos" width="100%" height="420" loading="lazy"
 *           sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe>
 *
 * Parámetros: los de la API (clubes, equipos, grupos, competiciones, categorias, rango, cantidad) y, sólo
 * de esta página, `tema` (claro | oscuro; sin él, el del sistema). `allow-same-origin` hace falta: sin él
 * el navegador envía `Origin: null` y la API responde 403.
 */
(function () {
  const PARAMETROS_API = ['clubes', 'equipos', 'grupos', 'competiciones', 'categorias', 'rango', 'cantidad'];
  const TITULOS = { proximos: 'Próximos partidos', hoy: 'Partidos de hoy', finde: 'Fin de semana', semana: 'Esta semana' };
  const CATEGORIAS = {
    aficionados: 'Aficionados', juvenil: 'Juvenil', cadete: 'Cadete', infantil: 'Infantil',
    alevin: 'Alevín', benjamin: 'Benjamín', prebenjamin: 'Prebenjamín', veteranos: 'Veteranos',
  };
  const SIGLAS = ['cf', 'cd', 'cdf', 'ud', 'uds', 'ad', 'sd', 'fc', 'ed', 'emf', 'cp', 'ce', 'ue', 'ef', 'ucd', 'udc', 'rsd', 'scd', 'fs', 'sad'];
  const CONECTORES = ['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'al'];

  /* La consulta para la API: sólo parámetros del contrato, con las comas sin codificar. */
  function consultaApi(busqueda) {
    const p = new URLSearchParams(busqueda);
    const partes = [];
    for (const nombre of PARAMETROS_API) {
      for (const valor of p.getAll(nombre)) partes.push(nombre + '=' + encodeURIComponent(valor).replace(/%2C/gi, ','));
    }
    return partes.join('&');
  }

  /* Los nombres escritos en mayúsculas se presentan en tipo título palabra a palabra, también cuando
   * llevan un sufijo de categoría ya capitalizado: «C.P. LOSAREÑO "A" (Benjamín)» → «C.P. Losareño "A" (Benjamín)». */
  function nombreLegible(texto) {
    const s = String(texto == null ? '' : texto).trim();
    if (!s) return '';
    const letras = s.replace(/[^\p{L}]/gu, '');
    if (!letras) return s;
    const todoMayus = letras === letras.toUpperCase();
    let palabras = 0;
    return s.split(/(\s+|\/|-|,|\(|\))/).map((p) => {
      if (!p || /^(\s+|\/|-|,|\(|\))$/.test(p)) return p;
      const limpia = p.replace(/[^\p{L}\p{N}]/gu, '');
      if (!limpia) return p;
      const mayus = p === p.toUpperCase() && p !== p.toLowerCase();
      if (!todoMayus && !mayus) { palabras += 1; return p; }
      const inicio = palabras === 0;
      palabras += 1;
      const bajo = p.toLowerCase();
      const clave = limpia.toLowerCase();
      if (SIGLAS.includes(clave) || /^(\p{L}\.){2,}/u.test(bajo)) return p.toUpperCase();
      if (clave.length === 1 && !inicio) return p.toUpperCase();
      if (!inicio && CONECTORES.includes(clave)) return bajo;
      return bajo.replace(/\p{L}/u, (l) => l.toUpperCase());
    }).join('');
  }

  function fechaLarga(fecha) {
    const d = new Date(fecha + 'T12:00:00Z');
    if (Number.isNaN(d.getTime())) return String(fecha);
    return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  }

  function momento(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  }

  /* Lo que se dice de un partido además de su hora. Desconocido, sin publicar y pendiente no son lo mismo. */
  function textosDePartido(p) {
    const textos = [];
    if (p.estado === 'aplazado') textos.push('Aplazado');
    else if (p.estado === 'cancelado') textos.push('Cancelado');
    else if (p.estado === 'administrativo') textos.push('Resolución administrativa');
    if (p.motivo_sin_marcador === 'categoria_sin_resultados') textos.push('La federación no publica resultados de esta categoría');
    else if (p.motivo_sin_marcador === 'suspendida_covid') textos.push('No disputado: suspendido por la COVID-19');
    else if (p.estado === 'pendiente_resultado') textos.push('Pendiente de resultado');
    else if (p.motivo_sin_marcador === 'sin_publicar') textos.push('Resultado sin publicar');
    else if (p.estado === 'desconocido') textos.push('Estado sin publicar');
    if (p.marcador_en_revision) textos.push('En revisión');
    return textos;
  }

  /* Los avisos de cobertura, sin repetir. `hayPartidos` evita decir dos veces que no hay ninguno. */
  function notasDeCobertura(cobertura, hayPartidos) {
    const notas = [];
    let noDisponibles = 0;
    let parcial = false;
    for (const c of cobertura || []) {
      const nombre = c.etiqueta ? nombreLegible(c.etiqueta) : 'Una selección';
      if (c.estado === 'no_disponible') noDisponibles += 1;
      else if (c.estado === 'parcial') parcial = true;
      else if (c.estado === 'sin_equipo_esta_temporada') notas.push(nombre + ': sin equipo esta temporada.');
      else if (c.estado === 'por_revisar') notas.push(nombre + ': hay varios equipos posibles esta temporada; hay que elegirlo de nuevo.');
      else if (c.estado === 'sin_partidos_en_rango' && hayPartidos) {
        notas.push(nombre + ': sin partidos en estos días.' + (c.proximo ? ' Siguiente: ' + fechaLarga(c.proximo) + '.' : ''));
      }
    }
    if (parcial) notas.push('Puede faltar algún partido.');
    // Si no hay nada más que enseñar, ya lo dice el texto de vacío.
    if (noDisponibles && noDisponibles < (cobertura || []).length) notas.push(noDisponibles === 1 ? 'Una selección no está disponible.' : noDisponibles + ' selecciones no están disponibles.');
    return notas;
  }

  function textoVacio(respuesta) {
    const cobertura = respuesta.cobertura || [];
    if (cobertura.length && cobertura.every((c) => c.estado === 'no_disponible')) return 'Lo que sigue este widget no está disponible.';
    const proximo = (respuesta.cobertura || []).map((c) => c.proximo).filter(Boolean).sort()[0];
    return 'Sin partidos en estos días.' + (proximo ? ' Siguiente: ' + fechaLarga(proximo) + '.' : '');
  }

  function enlaceSeguro(url) {
    return typeof url === 'string' && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url) ? url : null;
  }

  const utiles = { consultaApi, nombreLegible, fechaLarga, textosDePartido, notasDeCobertura, textoVacio, enlaceSeguro };
  if (typeof module !== 'undefined' && module.exports) module.exports = utiles;
  if (typeof document === 'undefined') return;

  const base = new URL('.', document.currentScript.src);
  const nodo = (id) => document.getElementById(id);
  const tema = new URLSearchParams(location.search).get('tema');
  if (tema === 'claro' || tema === 'oscuro') document.documentElement.dataset.tema = tema;

  function h(etiqueta, atributos, ...hijos) {
    const e = document.createElement(etiqueta);
    for (const [k, v] of Object.entries(atributos || {})) e.setAttribute(k, v);
    for (const hijo of hijos) if (hijo !== null && hijo !== undefined) e.append(typeof hijo === 'string' ? document.createTextNode(hijo) : hijo);
    return e;
  }

  function fila(p) {
    const marcador = p.goles_local !== null && p.goles_visitante !== null;
    const contexto = [CATEGORIAS[p.categoria], nombreLegible(p.edicion), nombreLegible(p.grupo),
      p.jornada ? 'jornada ' + p.jornada : null].filter(Boolean).join(' · ');
    const equipo = (nombre, goles) => h('span', { class: 'equipo' },
      h('span', {}, nombreLegible(nombre)), marcador ? h('span', { class: 'goles' }, String(goles)) : null);
    const detalle = h('span', {},
      equipo(p.local, p.goles_local), equipo(p.visitante, p.goles_visitante),
      h('span', { class: 'contexto' }, contexto),
      ...textosDePartido(p).map((t) => h('span', { class: 'marca' }, t)));
    const hora = h('span', { class: p.hora ? 'hora' : 'hora sin' }, p.hora || 'Hora por confirmar');
    const url = enlaceSeguro(p.enlaces && p.enlaces.partido);
    const atributos = url ? { class: 'partido', href: url, target: '_blank', rel: 'noopener noreferrer' } : { class: 'partido' };
    return h('li', {}, h(url ? 'a' : 'span', atributos, hora, detalle));
  }

  function pinta(r) {
    nodo('titulo').textContent = TITULOS[r.filtros.rango] || TITULOS.proximos;
    document.title = nodo('titulo').textContent + ' — Fondo Popular';
    const seguidos = (r.cobertura || []).map((c) => c.etiqueta && nombreLegible(c.etiqueta)).filter(Boolean);
    nodo('seguidos').textContent = seguidos.join(' · ');
    const lista = nodo('lista');
    lista.replaceChildren();
    let dia = null;
    let ul = null;
    for (const p of r.datos) {
      if (p.fecha !== dia) {
        dia = p.fecha;
        ul = h('ul', {});
        lista.append(h('h2', {}, fechaLarga(dia)), ul);
      }
      ul.append(fila(p));
    }
    const aviso = nodo('aviso');
    aviso.textContent = r.datos.length ? '' : textoVacio(r);
    aviso.hidden = r.datos.length > 0;
    const notas = notasDeCobertura(r.cobertura, r.datos.length > 0);
    if (r.paginacion && r.paginacion.hayMas) notas.push('Hay más partidos en estos días.');
    if (r.datos.some((p) => p.hora)) notas.push('Hora peninsular.');
    nodo('notas').replaceChildren(...notas.map((t) => h('p', {}, t)));
    nodo('pie-datos').textContent = r.datos_en ? 'Datos del ' + momento(r.datos_en) : '';
  }

  let api = null;
  let reloj = null;
  let pintado = false;
  let cargando = false;
  let siguiente = 0;

  async function direccionApi() {
    if (api !== null) return api;
    const r = await fetch(new URL('../config.json', base), { credentials: 'omit', signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('config');
    api = String((await r.json()).api || '').replace(/\/+$/, '');
    return api;
  }

  function programa(segundos) {
    clearTimeout(reloj);
    siguiente = Date.now() + segundos * 1000;
    // Repartidos: muchos widgets abiertos a la vez no deben preguntar en el mismo segundo.
    reloj = setTimeout(() => {
      if (document.visibilityState === 'visible') carga(true);
    }, segundos * 1000 + Math.random() * 60000);
  }

  function fallo(mensaje, reintentable) {
    const aviso = nodo('aviso');
    // Con partidos ya pintados se conservan y se dice que no se han podido actualizar.
    aviso.textContent = pintado ? 'No se ha podido actualizar. ' + mensaje : mensaje;
    aviso.hidden = false;
    nodo('actualizar').hidden = !reintentable;
    nodo('actualizar').textContent = 'Reintentar';
  }

  async function carga(recarga) {
    if (cargando) return;
    cargando = true;
    const boton = nodo('actualizar');
    boton.disabled = true;
    const anuncio = nodo('anuncio');
    if (recarga) anuncio.textContent = '';
    try {
      const consulta = consultaApi(location.search);
      const r = await fetch((await direccionApi()) + '/widget' + (consulta ? '?' + consulta : ''), {
        credentials: 'omit', headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) {
        if (r.status === 400) {
          fallo('La configuración del widget no es válida.', false);
        } else {
          const espera = Number(r.headers.get('Retry-After'));
          fallo('No se han podido cargar los partidos.', true);
          programa(Number.isFinite(espera) && espera > 0 ? Math.max(30, espera) : 300);
        }
        if (recarga) anuncio.textContent = nodo('aviso').textContent;
        return;
      }
      const datos = await r.json();
      pinta(datos);
      pintado = true;
      boton.hidden = false;
      boton.textContent = 'Actualizar';
      if (recarga) anuncio.textContent = 'Partidos actualizados.';
      programa(Math.max(900, Number(datos.refresco_s) || 7200));
    } catch {
      fallo('No se han podido cargar los partidos.', true);
      if (recarga) anuncio.textContent = nodo('aviso').textContent;
      programa(300);
    } finally {
      cargando = false;
      boton.disabled = false;
    }
  }

  nodo('actualizar').addEventListener('click', () => carga(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && siguiente && Date.now() >= siguiente) carga(true);
  });
  carga(false);
})();
