'use strict';
/*
 * Fondo Popular · front estático de producción para GitHub Pages (sin personas).
 *
 * Consume únicamente la API pública mínima de cuatro GET
 * (calendario, competición, acta reducida y estadísticas, bajo
 * `publico/`) y, si el servicio no responde o limita (429/503/red),
 * cae a las instantáneas estáticas JSON de `config.json:instantanea`
 * (scripts/genera-instantanea-publica.mjs, cada 30 min) con un aviso
 * claro de antigüedad. Desconocido nunca se muestra como cero.
 *
 * Sin framework, sin cookies y sin telemetría. Favoritos e intereses
 * solo en localStorage. Todo texto entra por textContent, así que
 * un nombre de equipo hostil se pinta como texto, nunca como HTML.
 */

/* ---------- Constantes y helpers puros (probados en Node) ---------- */

const FEDERACIONES = { 'castilla-leon': 'Castilla y León', extremadura: 'Extremadura' };
const CALIDADES = {
  correct: 'Correcta', administrative: 'Administrativa', review: 'A revisar',
  partial: 'Parcial', unavailable: 'No disponible',
};
const INT_POSITIVO = /^[1-9][0-9]{0,14}$/;
const MAX_GUARDADOS = 500;

function esEnteroPositivo(v) { return Number.isInteger(v) && v > 0 && v <= 999999999999999; }
function fechaValida(s) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s || '')) return false;
  const f = Date.parse(s);
  return Number.isFinite(f) && new Date(f).toISOString().slice(0, 10) === s;
}
function diaMadrid(ahora = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ahora);
}
function formatoFecha(fecha) {
  if (!fechaValida(fecha)) return 'Sin fecha';
  return new Date(fecha + 'T12:00:00Z').toLocaleDateString('es-ES',
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });
}
function edadTexto(sello, ahoraMs = Date.now()) {
  const t = Date.parse(sello || '');
  if (!Number.isFinite(t)) return 'antigüedad desconocida';
  const min = Math.floor((ahoraMs - t) / 60000);
  if (min < 0) return 'antigüedad desconocida';
  if (min < 60) return 'hace ' + min + ' min';
  const horas = Math.floor(min / 60);
  if (horas < 48) return 'hace ' + horas + (horas === 1 ? ' h' : ' h');
  return 'del ' + new Date(t).toLocaleDateString('es-ES',
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
}

/** Ruta del fragmento -> intención. El estado vive en la URL (federación, fecha, pestaña). */
function parseRuta(hash) {
  const bruto = String(hash || '').replace(/^#/, '');
  const [camino, query] = bruto.split('?');
  const params = new URLSearchParams(query || '');
  const partes = camino.split('/').filter(Boolean);
  if (partes.length === 0 || (partes.length === 1 && partes[0] === 'hoy')) {
    return { tipo: 'hoy', fecha: diaMadrid(), pagina: 1, fed: params.get('fed') || null };
  }
  if (partes[0] === 'hoy' && partes.length === 3 && fechaValida(partes[1]) && /^[1-9][0-9]?$/.test(partes[2])) {
    const pagina = Number(partes[2]);
    if (pagina >= 1 && pagina <= 50) {
      const fed = params.get('fed');
      return { tipo: 'hoy', fecha: partes[1], pagina, fed: fed && FEDERACIONES[fed] ? fed : null };
    }
  }
  if (partes[0] === 'competicion' && partes.length === 2 && INT_POSITIVO.test(partes[1])) {
    const tabRaw = params.get('tab');
    const tab = ['tabla', 'jornada', 'estadisticas'].includes(tabRaw) ? tabRaw : 'tabla';
    const jRaw = params.get('jornada');
    const jornada = jRaw && /^[1-9][0-9]{0,2}$/.test(jRaw) ? Number(jRaw) : null;
    return { tipo: 'competicion', grupoId: Number(partes[1]), tab, jornada };
  }
  if (partes[0] === 'acta' && partes.length === 2 && INT_POSITIVO.test(partes[1])) {
    return { tipo: 'acta', partidoId: Number(partes[1]) };
  }
  if (partes.length === 1 && partes[0] === 'guardados') return { tipo: 'guardados' };
  return { tipo: 'noValida' };
}
function rutaPara(r) {
  if (r.tipo === 'hoy') return '#hoy/' + r.fecha + '/' + (r.pagina || 1) + (r.fed ? '?fed=' + r.fed : '');
  if (r.tipo === 'competicion') {
    let s = '#competicion/' + r.grupoId;
    const q = [];
    if (r.tab && r.tab !== 'tabla') q.push('tab=' + r.tab);
    if (r.tab === 'jornada' && r.jornada) q.push('jornada=' + r.jornada);
    return s + (q.length ? '?' + q.join('&') : '');
  }
  if (r.tipo === 'acta') return '#acta/' + r.partidoId;
  if (r.tipo === 'guardados') return '#guardados';
  return '#hoy';
}

/** Filas de estadísticas con su denominador; null jamás se convierte en cero. */
function filasEstadisticas(resumen) {
  if (!resumen || typeof resumen !== 'object') return [];
  const n = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  const partidos = n(resumen.partidos), conResultado = n(resumen.con_resultado);
  const pct = (num, den) => (num != null && den ? Math.round((num / den) * 100) + ' %' : 'Sin datos');
  const filas = [
    ['Partidos', partidos != null ? String(partidos) : 'Sin datos', 'en el grupo'],
    ['Con resultado', conResultado != null ? String(conResultado) : 'Sin datos',
      partidos != null && conResultado != null ? 'de ' + partidos + ' partidos' : ''],
    ['Goles', n(resumen.goles) != null ? String(resumen.goles) : 'Sin datos',
      'en los partidos con resultado'],
    ['Victorias del equipo local', n(resumen.local) != null ? String(resumen.local) : 'Sin datos',
      pct(n(resumen.local), conResultado) + ' de los partidos con resultado'],
    ['Empates', n(resumen.empate) != null ? String(resumen.empate) : 'Sin datos',
      pct(n(resumen.empate), conResultado) + ' de los partidos con resultado'],
    ['Victorias del equipo visitante', n(resumen.visitante) != null ? String(resumen.visitante) : 'Sin datos',
      pct(n(resumen.visitante), conResultado) + ' de los partidos con resultado'],
    ['Partidos con un equipo a cero', n(resumen.con_cero) != null ? String(resumen.con_cero) : 'Sin datos',
      'de ' + (conResultado != null ? conResultado : 'los partidos con resultado')],
    ['Actas', n(resumen.actas) != null ? String(resumen.actas) : 'Sin datos',
      'de ' + (partidos != null ? partidos : 'los partidos')],
    ['Actas correctas', n(resumen.actas_correctas) != null ? String(resumen.actas_correctas) : 'Sin datos',
      pct(n(resumen.actas_correctas), n(resumen.actas)) + ' de las actas'],
  ];
  return filas;
}
function etiquetaTramo(orden) {
  if (!Number.isInteger(orden)) return 'Sin datos';
  if (orden >= 0 && orden <= 5) return (orden * 15 + 1) + '-' + (orden * 15 + 15);
  if (orden === 6) return '76-90+';
  if (orden === 99) return 'Sin minuto';
  return 'Sin datos';
}

/* ---------- Guardados locales (sin cuentas, sin personas) ---------- */

const CLAVE_GUARDADOS = 'fp:guardados:v1';
function claveEquipo(e) { return [e.federacion || '', e.grupo_id || '', e.equipo || ''].join('|'); }
function claveCompeticion(c) { return [c.federacion || '', c.grupo_id || ''].join('|'); }
function clavePartido(p) { return String(p.partido_id || ''); }
const CLAVES = { equipo: claveEquipo, competicion: claveCompeticion, partido: clavePartido };

function textoCorto(v, max = 200) {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t && t.length <= max ? t : null;
}
function validaGuardados(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('formato');
  const vacio = () => ({ equipos: [], competiciones: [], partidos: [] });
  const salida = vacio();
  const lista = (nombre) => {
    const v = obj[nombre];
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.length > MAX_GUARDADOS) throw new Error('formato');
    return v;
  };
  for (const e of lista('equipos')) {
    const equipo = textoCorto(e && e.equipo), federacion = textoCorto(e && e.federacion, 40);
    const edicion = textoCorto(e && e.edicion), grupo = textoCorto(e && e.grupo);
    const temporada = textoCorto(e && e.temporada, 20);
    if (!equipo || !esEnteroPositivo(e.grupo_id)) throw new Error('formato');
    salida.equipos.push({ equipo, grupo_id: e.grupo_id, federacion, edicion, grupo, temporada });
  }
  for (const c of lista('competiciones')) {
    const edicion = textoCorto(c && c.edicion), grupo = textoCorto(c && c.grupo);
    const federacion = textoCorto(c && c.federacion, 40), temporada = textoCorto(c && c.temporada, 20);
    if (!edicion || !esEnteroPositivo(c.grupo_id)) throw new Error('formato');
    salida.competiciones.push({ grupo_id: c.grupo_id, edicion, grupo, federacion, temporada });
  }
  for (const p of lista('partidos')) {
    const local = textoCorto(p && p.local), visitante = textoCorto(p && p.visitante);
    if (!local || !visitante || !esEnteroPositivo(p.partido_id)) throw new Error('formato');
    salida.partidos.push({
      partido_id: p.partido_id, local, visitante,
      fecha: fechaValida(p.fecha) ? p.fecha : null,
      grupo_id: esEnteroPositivo(p.grupo_id) ? p.grupo_id : null,
      edicion: textoCorto(p.edicion), grupo: textoCorto(p.grupo),
      temporada: textoCorto(p.temporada, 20), federacion: textoCorto(p.federacion, 40),
      jornada: Number.isInteger(p.jornada) && p.jornada > 0 ? p.jornada : null,
    });
  }
  return salida;
}
function fusionaGuardados(base, nuevo) {
  const out = validaGuardados(base);
  const claves = {
    equipos: new Set(out.equipos.map(claveEquipo)),
    competiciones: new Set(out.competiciones.map(claveCompeticion)),
    partidos: new Set(out.partidos.map(clavePartido)),
  };
  const fn = { equipos: claveEquipo, competiciones: claveCompeticion, partidos: clavePartido };
  for (const tipo of ['equipos', 'competiciones', 'partidos']) {
    for (const item of nuevo[tipo] || []) {
      const k = fn[tipo](item);
      if (!claves[tipo].has(k)) { claves[tipo].add(k); out[tipo].push(item); }
    }
  }
  return out;
}

function contextoTexto(d) {
  if (!d) return '';
  return [d.grupo, d.temporada, FEDERACIONES[d.federacion] || null].filter(Boolean).join(' · ');
}
function itemEquipoDePartido(m, nombre) {
  return { equipo: nombre, grupo_id: m.grupo_id, federacion: m.federacion || null,
    edicion: m.edicion || null, grupo: m.grupo || null, temporada: m.temporada || null };
}
function itemCompeticion(d) {
  return { grupo_id: d.grupo_id, edicion: d.edicion || null, grupo: d.grupo || null,
    federacion: d.federacion || null, temporada: d.temporada || null };
}
function itemPartido(m) {
  return { partido_id: m.partido_id, local: m.local || null, visitante: m.visitante || null,
    fecha: m.fecha || null, grupo_id: m.grupo_id || null, edicion: m.edicion || null,
    grupo: m.grupo || null, temporada: m.temporada || null, federacion: m.federacion || null,
    jornada: m.jornada ?? null };
}
function esSobreValido(json) {
  return !!json && typeof json === 'object' && !!json.api && json.api.version === 'v1'
    && !!json.datos && typeof json.datos === 'object';
}
function datosDeCalendario(d) { return !!d && Array.isArray(d.partidos); }
/** Recurso de la quinta lectura: misma clave en la API y en la instantánea. */
function recursoJornada(grupoId, n) { return 'jornada/' + grupoId + '/' + n; }
function minutosDeDesglose(d) {
  return d && Array.isArray(d.eventos) ? d.eventos.length
    : (d && d.desglose_goles_publicado ? 1 : 0);
}

/* ---------- Capa de datos: API pública -> instantánea -> sesión ---------- */

let configPromise = null;
function cargarConfig() {
  if (!configPromise) {
    configPromise = fetch('./config.json', { credentials: 'omit' })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((c) => (c && typeof c.api === 'string' && c.api
        ? { api: c.api.replace(/\/+$/, ''),
            instantanea: typeof c.instantanea === 'string' && c.instantanea ? c.instantanea.replace(/\/+$/, '') : './instantanea',
            muestra: typeof c.muestra === 'string' && c.muestra ? c.muestra : null }
        : null));
  }
  return configPromise;
}
function claveSesion(api, recursoApi) { return 'fp:v1:' + api + ':' + recursoApi; }
function leeSesion(clave) {
  try { const x = JSON.parse(sessionStorage.getItem(clave)); return x && x.datos ? x : null; }
  catch { return null; }
}
function guardaSesion(clave, valor) { try { sessionStorage.setItem(clave, JSON.stringify(valor)); } catch {} }
function borraSesion(clave) { try { sessionStorage.removeItem(clave); } catch {} }

/** recursoApi: `calendario/2026-12-12/1` · `competicion/4931` · `acta/7564118` · `estadisticas/4931`
 *  · `jornada/4931/8` (quinta lectura). Cadena: API en vivo -> instantánea -> sesión -> muestra. */
async function obtieneDatos(cfg, recursoApi, rutaInstantanea, claveMuestra, signal) {
  const esActa = recursoApi && recursoApi.startsWith('acta/');
  let motivo = 'No se pudo consultar el servicio de datos';
  const intentaInstantanea = async () => {
    if (!rutaInstantanea) return null;
    try {
      const r = await fetch(cfg.instantanea + '/' + rutaInstantanea,
        { credentials: 'omit', redirect: 'error', signal });
      if (!r.ok) return null;
      const json = await r.json();
      if (!esSobreValido(json)) return null;
      const sello = json.datosEn || null;
      return { datos: json.datos, aviso: motivo + '. Mostrando la copia estática: datos de ' + edadTexto(sello) + '.', origen: 'instantanea' };
    } catch { return null; }
  };
  const intentaSesion = () => {
    if (!recursoApi) return null;
    const x = leeSesion(claveSesion(cfg.api, recursoApi));
    if (x && Number.isFinite(Date.parse(x.capturada))
      && Date.now() - Date.parse(x.capturada) < 86400000) {
      return { datos: x.datos,
        aviso: motivo + '. Mostrando tu última consulta en este navegador: ' + edadTexto(x.capturada) + '.',
        origen: 'sesion' };
    }
    return null;
  };
  const intentaMuestra = async () => {
    if (!cfg.muestra || !claveMuestra) return null;
    try {
      const r = await fetch(cfg.muestra, { credentials: 'omit', signal });
      if (!r.ok) return null;
      const x = await r.json();
      if (x && x.datos && x.datos[claveMuestra]) {
        return { datos: x.datos[claveMuestra],
          aviso: 'Datos de la muestra local de laboratorio: datos de ' + edadTexto(x.capturada) + ' (sin conexión con el servicio).',
          origen: 'muestra' };
      }
    } catch {}
    return null;
  };
  if (recursoApi) {
    const clave = claveSesion(cfg.api, recursoApi);
    const previa = esActa ? null : leeSesion(clave);
    try {
      const cabeceras = { Accept: 'application/json' };
      if (previa && previa.etag) cabeceras['If-None-Match'] = previa.etag;
      const r = await fetch(cfg.api + '/publico/' + recursoApi, {
        credentials: 'omit', redirect: 'error', headers: cabeceras,
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      });
      if (r.status >= 400 && r.status < 500 && r.status !== 429) {
        borraSesion(clave);
        // Sin rescate de instantánea ni de sesión ante 403/404 (retirada):
        // solo la muestra de laboratorio, que nunca se publica en Pages.
        const m = await intentaMuestra();
        if (m) return m;
        return { datos: null, aviso: 'Recurso no disponible.', origen: 'error', sinRescate: true };
      }
      if (r.status === 304 && previa) {
        return { datos: previa.datos, origen: 'api',
          aviso: 'Servicio de datos · consultado ' + edadTexto(previa.capturada)
            + ' · Actualización de la fuente desconocida' };
      }
      if (!r.ok) {
        const espera = Number(r.headers.get('Retry-After'));
        motivo = (r.status === 429 ? 'Demasiadas consultas' : 'Servicio no disponible')
          + (espera > 0 ? ' · Espera ' + espera + ' s' : '');
        throw new Error('http');
      }
      const json = await r.json();
      if (!esSobreValido(json)) throw new Error('sobre');
      const capturada = new Date().toISOString();
      const cacheControl = r.headers.get('Cache-Control') || '';
      if (!esActa && !/private|no-store/i.test(cacheControl)) {
        guardaSesion(clave, { capturada, etag: r.headers.get('ETag') || null, datos: json.datos });
      }
      return { datos: json.datos, origen: 'api',
        aviso: 'Servicio de datos · consultado ' + edadTexto(capturada) + ' · '
          + (json.datosEn ? 'Datos de ' + edadTexto(json.datosEn) : 'Actualización de la fuente desconocida') };
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (motivo === 'No se pudo consultar el servicio de datos') motivo = 'No se pudo consultar el servicio de datos';
    }
  } else {
    motivo = 'No se pudo consultar el servicio de datos';
  }
  return (await intentaInstantanea()) || intentaSesion() || (await intentaMuestra())
    || { datos: null, aviso: motivo + '.', origen: 'error' };
}

/* ---------- DOM y guardados del navegador ---------- */

const porId = (id) => document.getElementById(id);
const vista = () => porId('vista');
const estado = () => porId('estado');
function nodo(tag, contenido, clase) {
  const e = document.createElement(tag);
  if (contenido != null) e.textContent = contenido;
  if (clase) e.className = clase;
  return e;
}
function enlace(texto, ruta) { const a = nodo('a', texto); a.href = ruta; return a; }
function titulo(texto, meta) {
  document.title = texto + ' · Fondo Popular';
  const h = nodo('h1', texto); h.tabIndex = -1;
  const bloque = nodo('div', null, 'cabecera-vista');
  bloque.append(h);
  if (meta) bloque.append(nodo('p', meta, 'meta'));
  vista().append(bloque);
  return h;
}
function muestra(aviso, esAviso) {
  const e = estado();
  e.textContent = aviso || '';
  e.className = esAviso ? 'aviso' : '';
}
function botonesGuardados() { return document.querySelectorAll('[data-tipo-guardado]'); }

let guardadosMemoria = null;
function leeGuardados() {
  if (guardadosMemoria) return guardadosMemoria;
  try {
    const bruto = JSON.parse(localStorage.getItem(CLAVE_GUARDADOS) || 'null');
    guardadosMemoria = bruto ? validaGuardados(bruto) : { equipos: [], competiciones: [], partidos: [] };
  } catch { guardadosMemoria = { equipos: [], competiciones: [], partidos: [] }; }
  return guardadosMemoria;
}
function guardaGuardados(g) {
  guardadosMemoria = validaGuardados(g);
  localStorage.setItem(CLAVE_GUARDADOS, JSON.stringify(guardadosMemoria));
  actualizaContador();
  return guardadosMemoria;
}
function totalGuardados(g) { const x = g || leeGuardados(); return x.equipos.length + x.competiciones.length + x.partidos.length; }
function actualizaContador() {
  const el = porId('contador-guardados');
  if (el) el.textContent = totalGuardados() ? ' (' + totalGuardados() + ')' : '';
}
function estaGuardado(tipoPlural, tipoSingular, item) {
  return leeGuardados()[tipoPlural].some((x) => CLAVES[tipoSingular](x) === CLAVES[tipoSingular](item));
}
function alternaGuardado(tipoPlural, tipoSingular, item) {
  const g = leeGuardados();
  const clave = CLAVES[tipoSingular](item);
  const i = g[tipoPlural].findIndex((x) => CLAVES[tipoSingular](x) === clave);
  if (i >= 0) g[tipoPlural].splice(i, 1); else g[tipoPlural].push(item);
  guardaGuardados(g);
  for (const b of botonesGuardados()) {
    if (b.dataset.tipoGuardado === tipoSingular && b.dataset.claveGuardado === clave) {
      const on = estaGuardado(tipoPlural, tipoSingular, item);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', (on ? 'Quitar de guardados: ' : 'Guardar en guardados: ') + (b.dataset.etiqueta || ''));
      b.textContent = b.dataset.mini === '1' ? (on ? '★' : '☆') : (on ? '★ Guardado' : '☆ Guardar');
    }
  }
}
function botonGuardar(tipoPlural, tipoSingular, item, etiquetaCorta) {
  const b = nodo('button', null, 'estrella');
  b.type = 'button';
  b.dataset.tipoGuardado = tipoSingular;
  b.dataset.claveGuardado = CLAVES[tipoSingular](item);
  b.dataset.etiqueta = etiquetaCorta || '';
  const on = estaGuardado(tipoPlural, tipoSingular, item);
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', (on ? 'Quitar de guardados: ' : 'Guardar en guardados: ') + (etiquetaCorta || ''));
  b.textContent = on ? '★ Guardado' : '☆ Guardar';
  b.onclick = () => {
    try { alternaGuardado(tipoPlural, tipoSingular, item); }
    catch { muestra('No se pudo guardar en este navegador: el almacenamiento está desactivado.', true); }
  };
  return b;
}
function botonEquipo(m, nombre, conEstrella = true) {
  const envoltura = nodo('span', null, 'nombre-equipo');
  envoltura.append(nodo('span', nombre ?? 'Sin datos'));
  if (conEstrella && nombre && esEnteroPositivo(m.grupo_id)) {
    const b = botonGuardar('equipos', 'equipo', itemEquipoDePartido(m, nombre), nombre);
    b.classList.add('estrella-mini'); b.dataset.mini = '1';
    b.setAttribute('aria-label', 'Guardar equipo ' + nombre);
    b.replaceChildren(nodo('span', b.getAttribute('aria-pressed') === 'true' ? '★' : '☆'));
    envoltura.append(b);
  }
  return envoltura;
}
function filaPartido(m, conGuardarPartido = false, conEstrellasEquipo = true) {
  const fila = nodo('div', null, 'partido');
  const centro = nodo('span', null, 'marcador');
  const tieneActa = esEnteroPositivo(m.partido_id) && m.calidad_acta && m.calidad_acta !== 'unavailable';
  const nucleo = nodo('span', null, 'marcador-nucleo');
  if (Number.isInteger(m.goles_local) && Number.isInteger(m.goles_visitante)) {
    nucleo.append(nodo('b', m.goles_local + '-' + m.goles_visitante));
  } else {
    if (m.hora) nucleo.append(nodo('span', m.hora));
    nucleo.append(nodo('small', 'Sin resultado'));
  }
  if (tieneActa) nucleo.append(nodo('small', 'Acta ›'));
  if (tieneActa) {
    const a = enlace(null, rutaPara({ tipo: 'acta', partidoId: m.partido_id }));
    a.setAttribute('aria-label', 'Ver acta de ' + (m.local || 'Sin datos') + ' contra ' + (m.visitante || 'Sin datos'));
    a.append(nucleo); centro.append(a);
  } else centro.append(nucleo);
  fila.append(botonEquipo(m, m.local, conEstrellasEquipo), centro,
    botonEquipo(m, m.visitante, conEstrellasEquipo));
  if (conGuardarPartido && esEnteroPositivo(m.partido_id) && m.local && m.visitante) {
    const acciones = nodo('div', null, 'acciones-partido');
    acciones.append(botonGuardar('partidos', 'partido', itemPartido(m),
      m.local + ' contra ' + m.visitante));
    const envoltorio = nodo('div', null, 'partido-bloque');
    envoltorio.append(fila, acciones);
    return envoltorio;
  }
  return fila;
}
function listaPartidos(partidos, conGuardarPartido) {
  const bloque = nodo('div');
  let ultimo = undefined, lista = null;
  for (const m of partidos || []) {
    if (m.fecha !== ultimo) {
      ultimo = m.fecha;
      lista = nodo('div');
      bloque.append(nodo('h3', m.fecha ? formatoFecha(m.fecha) : 'Sin fecha'), lista);
    }
    lista.append(filaPartido(m, conGuardarPartido));
  }
  return bloque;
}

/* ---------- Pantalla Hoy / agenda ---------- */

function formularioHoy(ruta) {
  const form = nodo('form', null, 'filtros');
  const etiqFed = nodo('label', 'Federación');
  const sel = nodo('select');
  sel.name = 'fed';
  const opciones = [['', 'Las dos federaciones'], ['castilla-leon', 'Castilla y León'], ['extremadura', 'Extremadura']];
  for (const [v, t] of opciones) {
    const o = nodo('option', t); o.value = v; if (ruta.fed === v) o.selected = true; sel.append(o);
  }
  etiqFed.append(sel);
  const etiqFecha = nodo('label', 'Fecha');
  const entrada = nodo('input'); entrada.type = 'date'; entrada.name = 'fecha';
  entrada.value = ruta.fecha; entrada.max = diaMadrid();
  etiqFecha.append(entrada);
  const boton = nodo('button', 'Ver partidos', 'boton-primario'); boton.type = 'submit';
  form.append(etiqFed, etiqFecha, boton);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const f = entrada.value;
    if (!fechaValida(f)) { muestra('Elige una fecha válida.', true); return; }
    location.hash = rutaPara({ tipo: 'hoy', fecha: f, pagina: 1, fed: sel.value || null });
  };
  return form;
}
function pintaHoy(datos, ruta) {
  const esHoy = ruta.fecha === diaMadrid();
  titulo(esHoy ? 'Partidos de hoy' : 'Partidos del día', formatoFecha(ruta.fecha));
  vista().append(formularioHoy(ruta));
  if (!datosDeCalendario(datos)) {
    vista().append(nodo('p', 'Sin datos de partidos para esta fecha.'));
    return;
  }
  const todos = datos.partidos;
  const visibles = ruta.fed ? todos.filter((m) => m.federacion === ruta.fed) : todos;
  if (!visibles.length) {
    if (ruta.fed && todos.length) {
      vista().append(nodo('p', 'Sin partidos de ' + FEDERACIONES[ruta.fed]
        + ' en esta página. Esta página trae partidos de la otra federación; prueba la página siguiente o quita el filtro.'));
    } else {
      vista().append(nodo('p', 'Sin partidos disponibles para esta fecha.'));
    }
  }
  const grupos = new Map();
  for (const m of visibles) {
    const k = [m.grupo_id, m.jornada].join('/');
    if (!grupos.has(k)) {
      const bloque = nodo('article');
      const cab = nodo('div', null, 'titulo-grupo');
      cab.append(enlace(m.edicion || 'Competición',
        rutaPara({ tipo: 'competicion', grupoId: m.grupo_id })));
      if (Number.isInteger(m.jornada)) {
        cab.append(enlace('Jornada ' + m.jornada,
          rutaPara({ tipo: 'competicion', grupoId: m.grupo_id, tab: 'jornada', jornada: m.jornada })));
      }
      bloque.append(cab, nodo('p', contextoTexto(m), 'meta'));
      grupos.set(k, bloque); vista().append(bloque);
    }
    grupos.get(k).append(filaPartido(m, true));
  }
  const nav = nodo('div', null, 'enlaces');
  if (ruta.pagina > 1) nav.append(enlace('Anterior',
    rutaPara({ tipo: 'hoy', fecha: ruta.fecha, pagina: ruta.pagina - 1, fed: ruta.fed })));
  if (datos.hayMas && ruta.pagina < 50) nav.append(enlace('Siguiente',
    rutaPara({ tipo: 'hoy', fecha: ruta.fecha, pagina: ruta.pagina + 1, fed: ruta.fed })));
  if (nav.children.length) vista().append(nav);
  if (datos.hayMas && ruta.pagina === 50) vista().append(nodo('p', 'Se ha alcanzado el límite de esta vista.'));
  if (ruta.fed) vista().append(nodo('p', 'El filtro de federación se aplica a esta página de resultados.', 'meta'));
}

/* ---------- Pantalla Competición: tabla, jornada y estadísticas ---------- */

function pestanasCompeticion(grupoId, tab, jornada) {
  const nav = nodo('nav', null, 'pestanas');
  nav.setAttribute('aria-label', 'Secciones de la competición');
  const items = [
    ['tabla', 'Clasificación', { tipo: 'competicion', grupoId, tab: 'tabla' }],
    ['jornada', 'Jornada', { tipo: 'competicion', grupoId, tab: 'jornada', jornada: jornada || undefined }],
    ['estadisticas', 'Estadísticas', { tipo: 'competicion', grupoId, tab: 'estadisticas' }],
  ];
  for (const [clave, texto, r] of items) {
    const a = enlace(texto, rutaPara(r));
    if (clave === tab) a.setAttribute('aria-current', 'page');
    nav.append(a);
  }
  return nav;
}
function celdaValor(v) {
  if (v == null) return nodo('span', 'Sin datos', 'sin-dato');
  return nodo('span', String(v));
}
function pintaTabla(datos, ruta) {
  titulo(datos.edicion || 'Competición', contextoTexto(datos));
  const cab = nodo('div', null, 'acciones-cabecera');
  cab.append(botonGuardar('competiciones', 'competicion', itemCompeticion(datos),
    (datos.edicion || 'Competición') + ' ' + (datos.grupo || '')));
  if (datos.jornada_actual != null) {
    cab.append(enlace('Jornada ' + datos.jornada_actual + ' ›',
      rutaPara({ tipo: 'competicion', grupoId: datos.grupo_id, tab: 'jornada', jornada: datos.jornada_actual })));
  }
  cab.append(pestanasCompeticion(datos.grupo_id, 'tabla'));
  vista().append(cab);
  const meta = [datos.origen ? 'Origen: ' + datos.origen : 'Origen desconocido',
    datos.complete_through_matchday != null
      ? 'Completa hasta J' + datos.complete_through_matchday : 'Cobertura desconocida'].join(' · ');
  vista().append(nodo('h2', 'Clasificación'), nodo('p', meta, 'meta-antes-tabla'));
  if (!Array.isArray(datos.tabla) || !datos.tabla.length) {
    vista().append(nodo('p', 'Clasificación sin datos.'));
    return;
  }
  const envoltura = nodo('div', null, 'tabla-wrap');
  envoltura.tabIndex = 0; envoltura.setAttribute('aria-label', 'Clasificación: desplaza para ver todas las columnas');
  const tabla = nodo('table');
  tabla.createCaption().textContent = 'Clasificación de ' + (datos.grupo || 'la competición');
  const columnas = [
    ['Posición y equipo', null], ['PJ', 'Partidos jugados'], ['G', 'Ganados'],
    ['E', 'Empatados'], ['P', 'Perdidos'], ['GF', 'Goles a favor'], ['GC', 'Goles en contra'],
    ['DG', 'Diferencia de goles'], ['PTS', 'Puntos'], ['Guardar', null],
  ];
  const tr = tabla.createTHead().insertRow();
  for (const [t, tituloAbrev] of columnas) {
    const th = nodo('th', tituloAbrev ? null : t);
    th.scope = 'col';
    if (tituloAbrev) { const ab = nodo('abbr', t); ab.title = tituloAbrev; th.append(ab); }
    tr.append(th);
  }
  const cuerpo = tabla.createTBody();
  for (const x of datos.tabla) {
    const f = cuerpo.insertRow();
    const c0 = f.insertCell();
    const pos = nodo('span', x.posicion != null ? String(x.posicion) : 'Sin datos', 'posicion');
    c0.append(pos, nodo('span', x.equipo ?? 'Sin datos'));
    const dg = (Number.isInteger(x.goles_favor) && Number.isInteger(x.goles_contra))
      ? x.goles_favor - x.goles_contra : null;
    for (const v of [x.jugados, x.ganados, x.empatados, x.perdidos,
      x.goles_favor, x.goles_contra, dg, x.puntos]) {
      f.insertCell().append(celdaValor(v));
    }
    const cg = f.insertCell();
    if (x.equipo && esEnteroPositivo(datos.grupo_id)) {
      cg.append(botonGuardar('equipos', 'equipo', itemEquipoDePartido(datos, x.equipo), x.equipo));
    }
  }
  envoltura.append(tabla);
  vista().append(envoltura);
  vista().append(nodo('p', 'PJ: partidos jugados. GF y GC: goles a favor y en contra. '
    + 'DG: diferencia de goles. PTS: puntos. Cuando un dato no consta se lee «Sin datos».', 'meta'));
}
function pintaJornada(datos, ruta, nJornada) {
  titulo('Jornada ' + nJornada, datos ? contextoTexto(datos) : '');
  vista().append(pestanasCompeticion(ruta.grupoId, 'jornada', nJornada));
  const form = nodo('form', null, 'filtros');
  const etiq = nodo('label', 'Número de jornada');
  const entrada = nodo('input'); entrada.type = 'number'; entrada.min = '1'; entrada.max = '999';
  entrada.name = 'jornada'; entrada.inputMode = 'numeric'; entrada.value = String(nJornada);
  etiq.append(entrada);
  const boton = nodo('button', 'Ver jornada', 'boton-primario'); boton.type = 'submit';
  form.append(etiq, boton);
  if (nJornada > 1) form.append(enlace('Anterior',
    rutaPara({ tipo: 'competicion', grupoId: ruta.grupoId, tab: 'jornada', jornada: nJornada - 1 })));
  form.append(enlace('Siguiente',
    rutaPara({ tipo: 'competicion', grupoId: ruta.grupoId, tab: 'jornada', jornada: nJornada + 1 })));
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const n = Number(entrada.value);
    if (!(n >= 1 && n <= 999)) { muestra('Elige un número de jornada válido.', true); return; }
    location.hash = rutaPara({ tipo: 'competicion', grupoId: ruta.grupoId, tab: 'jornada', jornada: n });
  };
  vista().append(form);
  if (!datos || !Array.isArray(datos.partidos)) {
    vista().append(nodo('p', 'Jornada sin datos disponibles. Si el servicio no responde, '
      + 'se muestra la copia estática cuando la instantánea trae esta jornada.'));
    return;
  }
  if (!datos.partidos.length) vista().append(nodo('p', 'Sin partidos disponibles en esta jornada.'));
  vista().append(listaPartidos(datos.partidos, true));
}
function pintaEstadisticas(datos, ruta) {
  titulo(datos.edicion || 'Competición', contextoTexto(datos));
  vista().append(pestanasCompeticion(datos.grupo_id, 'estadisticas'));
  vista().append(nodo('h2', 'Resumen del grupo'));
  const metaCob = datos.complete_through_matchday != null
    ? 'Cobertura: completa hasta J' + datos.complete_through_matchday : 'Cobertura desconocida';
  vista().append(nodo('p', metaCob, 'meta-antes-tabla'));
  const filas = filasEstadisticas(datos.resumen);
  if (!filas.length) {
    vista().append(nodo('p', 'Estadísticas sin datos en esta copia.'));
  } else {
    const envoltura = nodo('div', null, 'tabla-wrap');
    envoltura.tabIndex = 0; envoltura.setAttribute('aria-label', 'Resumen: desplaza para ver el detalle');
    const tabla = nodo('table');
    tabla.createCaption().textContent = 'Resumen de la competición';
    const tr = tabla.createTHead().insertRow();
    for (const t of ['Concepto', 'Valor', 'Detalle']) {
      const th = nodo('th', t); th.scope = 'col'; tr.append(th);
    }
    const cuerpo = tabla.createTBody();
    for (const [etiqueta, valor, detalle] of filas) {
      const f = cuerpo.insertRow();
      const c0 = f.insertCell(); c0.append(nodo('span', etiqueta));
      f.insertCell().append(valor === 'Sin datos' ? nodo('span', valor, 'sin-dato') : nodo('span', valor));
      f.insertCell().append(nodo('span', detalle || 'Sin datos', detalle ? null : 'sin-dato'));
    }
    envoltura.append(tabla);
    vista().append(envoltura);
  }
  vista().append(nodo('h2', 'Goles por tramo de partido'));
  if (!Array.isArray(datos.tramos) || !datos.tramos.length) {
    vista().append(nodo('p', 'Sin datos de tramos en esta copia.'));
    return;
  }
  const envoltura = nodo('div', null, 'tabla-wrap');
  envoltura.tabIndex = 0; envoltura.setAttribute('aria-label', 'Goles por tramo: desplaza si hace falta');
  const tabla = nodo('table');
  tabla.createCaption().textContent = 'Goles por tramo (minutos)';
  const tr = tabla.createTHead().insertRow();
  for (const [t, a] of [['Tramo (minutos)', 'Minuto inicial y final del tramo'], ['Goles', 'Goles en el tramo']]) {
    const th = nodo('th', t); th.scope = 'col'; th.title = a; tr.append(th);
  }
  const cuerpo = tabla.createTBody();
  for (const tramo of datos.tramos) {
    const f = cuerpo.insertRow();
    f.insertCell().append(celdaValor(etiquetaTramo(tramo.orden)));
    f.insertCell().append(celdaValor(Number.isInteger(tramo.goles) ? tramo.goles : null));
  }
  envoltura.append(tabla);
  vista().append(envoltura);
}

/* ---------- Pantalla Acta reducida ---------- */

function pintaActa(datos) {
  titulo('Acta del partido', contextoTexto(datos));
  const cab = nodo('div', null, 'acciones-cabecera');
  if (esEnteroPositivo(datos.grupo_id)) {
    cab.append(enlace('Clasificación', rutaPara({ tipo: 'competicion', grupoId: datos.grupo_id })));
  }
  if (esEnteroPositivo(datos.grupo_id) && Number.isInteger(datos.jornada)) {
    cab.append(enlace('Jornada ' + datos.jornada,
      rutaPara({ tipo: 'competicion', grupoId: datos.grupo_id, tab: 'jornada', jornada: datos.jornada })));
  }
  if (datos.local && datos.visitante && esEnteroPositivo(datos.partido_id)) {
    cab.append(botonGuardar('partidos', 'partido', itemPartido(datos),
      datos.local + ' contra ' + datos.visitante));
  }
  vista().append(cab);
  const ficha = nodo('div', null, 'ficha');
  const cuando = [datos.fecha ? formatoFecha(datos.fecha) : null,
    datos.hora || (datos.fecha ? 'Hora sin confirmar' : null)].filter(Boolean).join(' · ');
  if (cuando) ficha.append(nodo('p', cuando, 'meta'));
  ficha.append(filaPartido(datos, false, false));
  if (!(Number.isInteger(datos.goles_local) && Number.isInteger(datos.goles_visitante))) {
    ficha.append(nodo('p', 'Sin resultado. La federación aún no ha publicado el resultado de este partido.'));
  }
  ficha.append(nodo('p', 'Calidad del acta · ' + (CALIDADES[datos.calidad_acta] || 'Desconocida'), 'meta'));
  ficha.append(nodo('h2', 'Goles del acta'));
  const eventos = Array.isArray(datos.eventos) ? datos.eventos : [];
  if (datos.desglose_goles_publicado === false) {
    ficha.append(nodo('p', 'Desglose de goles no publicado. El marcador procede del resultado '
      + 'oficial; el acta no lista los goles de este partido.'));
  } else if (!eventos.length) {
    ficha.append(nodo('p', 'Sin datos en esta acta.'));
  }
  for (const g of eventos) {
    const fila = nodo('div', null, 'gol');
    const minuto = g.minuto == null ? 'Sin minuto'
      : g.minuto + (g.minuto_extra ? '+' + g.minuto_extra : '') + '′';
    const equipo = g.lado_beneficiado === 'local' ? (datos.local || 'Sin datos')
      : g.lado_beneficiado === 'visitante' ? (datos.visitante || 'Sin datos') : 'Equipo desconocido';
    const tipo = { penalti: ' · Penalti', propia_puerta: ' · Propia puerta' }[g.subtipo] || '';
    fila.append(nodo('strong', minuto), nodo('span', equipo + tipo));
    ficha.append(fila);
  }
  vista().append(ficha);
}

/* ---------- Pantalla Guardados ---------- */

function filaGuardado(tituloTexto, detalle, rutaEnlace, textoEnlace, alQuitar) {
  const fila = nodo('div', null, 'guardado-fila');
  const principal = nodo('div', null, 'guardado-texto');
  principal.append(nodo('strong', tituloTexto));
  if (detalle) principal.append(nodo('span', detalle, 'meta'));
  fila.append(principal);
  if (rutaEnlace) fila.append(enlace(textoEnlace || 'Ver', rutaEnlace));
  const quitar = nodo('button', 'Quitar', 'boton-quitar'); quitar.type = 'button';
  quitar.setAttribute('aria-label', 'Quitar ' + tituloTexto + ' de guardados');
  quitar.onclick = alQuitar;
  fila.append(quitar);
  return fila;
}
function pintaGuardados() {
  titulo('Guardados', 'Sin cuenta: se guarda solo en este navegador. '
    + 'Si cambias de navegador o de dominio, empieza de nuevo.');
  const g = leeGuardados();
  try { JSON.stringify(g); localStorage.getItem(CLAVE_GUARDADOS); }
  catch { muestra('El almacenamiento de este navegador está desactivado: no se puede guardar.', true); }
  const seccion = (tit, plural, singular, pintarItem) => {
    vista().append(nodo('h2', tit + ' (' + g[plural].length + ')'));
    if (!g[plural].length) { vista().append(nodo('p', 'Nada guardado aquí todavía.')); return; }
    const lista = nodo('div', null, 'guardados-lista');
    for (const item of g[plural]) lista.append(pintarItem(item));
    vista().append(lista);
  };
  const quitar = (plural, singular, item) => () => {
    try {
      const actual = leeGuardados();
      const clave = CLAVES[singular](item);
      actual[plural] = actual[plural].filter((x) => CLAVES[singular](x) !== clave);
      guardaGuardados(actual);
      cargar();
    } catch { muestra('No se pudo actualizar el almacenamiento de este navegador.', true); }
  };
  seccion('Equipos', 'equipos', 'equipo', (e) => filaGuardado(e.equipo,
    [e.edicion, e.grupo, e.temporada, FEDERACIONES[e.federacion]].filter(Boolean).join(' · '),
    rutaPara({ tipo: 'competicion', grupoId: e.grupo_id }), 'Ver competición', quitar('equipos', 'equipo', e)));
  seccion('Competiciones', 'competiciones', 'competicion', (c) => filaGuardado(c.edicion,
    [c.grupo, c.temporada, FEDERACIONES[c.federacion]].filter(Boolean).join(' · '),
    rutaPara({ tipo: 'competicion', grupoId: c.grupo_id }), 'Ver', quitar('competiciones', 'competicion', c)));
  seccion('Partidos', 'partidos', 'partido', (p) => filaGuardado(p.local + ' contra ' + p.visitante,
    [p.fecha ? formatoFecha(p.fecha) : null,
      p.jornada ? 'Jornada ' + p.jornada : null,
      p.edicion, p.grupo, FEDERACIONES[p.federacion]].filter(Boolean).join(' · '),
    rutaPara({ tipo: 'acta', partidoId: p.partido_id }), 'Ver acta', quitar('partidos', 'partido', p)));
  const herramientas = nodo('div', null, 'herramientas');
  const exportar = nodo('button', 'Exportar guardados (JSON)', 'boton-primario'); exportar.type = 'button';
  exportar.onclick = () => {
    const texto = JSON.stringify({ version: 1, ...leeGuardados() }, null, 2);
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    const a = nodo('a', 'Descargar guardados'); a.href = url; a.download = 'guardados-fondo-popular.json';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const etiqImporte = nodo('label', 'Importar guardados (JSON)');
  const entrada = nodo('input'); entrada.type = 'file'; entrada.accept = 'application/json,.json';
  entrada.onchange = async () => {
    const archivo = entrada.files && entrada.files[0];
    if (!archivo) return;
    try {
      const texto = await archivo.text();
      const importado = validaGuardados(JSON.parse(texto));
      const fusion = fusionaGuardados(leeGuardados(), importado);
      guardaGuardados(fusion);
      muestra('Guardados importados. Total ahora: ' + totalGuardados(fusion) + '.');
      cargar();
    } catch { muestra('No se pudo importar: el archivo no tiene el formato de guardados.', true); }
  };
  etiqImporte.append(entrada);
  const borrar = nodo('button', 'Borrar todo lo guardado', 'boton-peligro'); borrar.type = 'button';
  borrar.onclick = () => {
    if (borrar.dataset.armado === '1') {
      try {
        localStorage.removeItem(CLAVE_GUARDADOS);
        guardadosMemoria = { equipos: [], competiciones: [], partidos: [] };
        actualizaContador();
      } catch {}
      cargar();
    } else {
      borrar.dataset.armado = '1';
      borrar.textContent = 'Pulsa otra vez para borrar todo';
    }
  };
  herramientas.append(exportar, etiqImporte, borrar);
  vista().append(nodo('h2', 'Transferir y borrar'), herramientas);
  vista().append(nodo('p', 'Exportar crea un archivo JSON con tus equipos, competiciones y partidos '
    + 'guardados. Importar lo combina con lo que ya tienes en este navegador, sin duplicados.', 'meta'));
}

/* ---------- Router ---------- */

let controlador = null;
function marcaUltimoGrupo(grupoId) {
  if (!esEnteroPositivo(grupoId)) return;
  try { sessionStorage.setItem('fp:ultimoGrupo', String(grupoId)); } catch {}
  const a = porId('enlace-competicion-inferior');
  if (a) a.href = rutaPara({ tipo: 'competicion', grupoId });
}
function actualizaNavInferior(ruta) {
  try {
    const ultimo = sessionStorage.getItem('fp:ultimoGrupo');
    const a = porId('enlace-competicion-inferior');
    if (a && INT_POSITIVO.test(ultimo || '')) a.href = rutaPara({ tipo: 'competicion', grupoId: Number(ultimo) });
  } catch {}
  for (const a of document.querySelectorAll('[data-nav]')) {
    const cual = a.dataset.nav;
    const activa = (cual === 'hoy' && ruta.tipo === 'hoy')
      || (cual === 'competicion' && ruta.tipo === 'competicion')
      || (cual === 'guardados' && ruta.tipo === 'guardados');
    if (activa) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
}
function pintaVacio(tituloTexto, texto) {
  titulo(tituloTexto, texto);
  const reintentar = nodo('button', 'Volver a intentarlo', 'boton-primario');
  reintentar.type = 'button'; reintentar.onclick = () => cargar();
  vista().append(reintentar);
}
async function cargar() {
  controlador?.abort();
  const peticion = controlador = new AbortController();
  const signal = peticion.signal;
  vista().replaceChildren();
  vista().setAttribute('aria-busy', 'true');
  muestra('Cargando resultados…');
  const ruta = parseRuta(location.hash);
  actualizaNavInferior(ruta);
  const cfg = await cargarConfig();
  if (signal.aborted) return;
  try {
    if (!cfg) throw new Error('config');
    if (ruta.tipo === 'noValida') {
      muestra('Enlace no válido.', true);
      pintaVacio('Sin datos disponibles', 'Este enlace no es válido. Vuelve a Hoy para consultar los partidos.');
    } else if (ruta.tipo === 'guardados') {
      muestra('Guardados en este navegador: ' + totalGuardados() + '.');
      pintaGuardados();
    } else if (ruta.tipo === 'hoy') {
      const clave = 'calendario/' + ruta.fecha + '/' + ruta.pagina;
      const inst = ruta.pagina === 1 ? 'calendario/' + ruta.fecha + '.json' : null;
      const r = await obtieneDatos(cfg, clave, inst, 'hoy/' + ruta.fecha + '/' + ruta.pagina, signal);
      if (signal.aborted) return;
      muestra(r.aviso, r.origen !== 'api');
      if (r.datos && datosDeCalendario(r.datos)) pintaHoy(r.datos, ruta);
      else pintaVacio('Sin datos disponibles', 'No se ha podido cargar la agenda de esta fecha.');
    } else if (ruta.tipo === 'acta') {
      const r = await obtieneDatos(cfg, 'acta/' + ruta.partidoId,
        'acta/' + ruta.partidoId + '.json', 'acta/' + ruta.partidoId, signal);
      if (signal.aborted) return;
      muestra(r.aviso, r.origen !== 'api');
      if (r.datos && r.datos.partido_id != null) { marcaUltimoGrupo(r.datos.grupo_id); pintaActa(r.datos); }
      else pintaVacio('Sin datos disponibles', 'No hay acta reducida disponible para este partido.');
    } else if (ruta.tipo === 'competicion') {
      if (ruta.tab === 'jornada') {
        let n = ruta.jornada;
        let cabDatos = null;
        if (!n) {
          const rc = await obtieneDatos(cfg, 'competicion/' + ruta.grupoId,
            'competicion/' + ruta.grupoId + '.json', 'grupo/' + ruta.grupoId, signal);
          if (signal.aborted) return;
          cabDatos = rc.datos;
          n = (rc.datos && rc.datos.jornada_actual) || 1;
          if (rc.datos) muestra(rc.aviso, rc.origen !== 'api');
        }
        const rj = await obtieneDatos(cfg, recursoJornada(ruta.grupoId, n),
          recursoJornada(ruta.grupoId, n) + '.json', recursoJornada(ruta.grupoId, n), signal);
        if (signal.aborted) return;
        if (rj.datos) muestra(rj.aviso, rj.origen !== 'api');
        else if (!n || cabDatos) { /* se pinta el estado sin datos de jornada */ }
        if (rj.datos && Array.isArray(rj.datos.partidos)) marcaUltimoGrupo(rj.datos.grupo_id || ruta.grupoId);
        pintaJornada(rj.datos || cabDatos, ruta, n);
      } else if (ruta.tab === 'estadisticas') {
        const r = await obtieneDatos(cfg, 'estadisticas/' + ruta.grupoId,
          'estadisticas/' + ruta.grupoId + '.json', null, signal);
        if (signal.aborted) return;
        muestra(r.aviso, r.origen !== 'api');
        if (r.datos && r.datos.grupo_id != null) { marcaUltimoGrupo(r.datos.grupo_id); pintaEstadisticas(r.datos, ruta); }
        else pintaVacio('Sin datos disponibles', 'No se han podido cargar las estadísticas de esta competición.');
      } else {
        const r = await obtieneDatos(cfg, 'competicion/' + ruta.grupoId,
          'competicion/' + ruta.grupoId + '.json', 'grupo/' + ruta.grupoId, signal);
        if (signal.aborted) return;
        muestra(r.aviso, r.origen !== 'api');
        if (r.datos && r.datos.grupo_id != null) { marcaUltimoGrupo(r.datos.grupo_id); pintaTabla(r.datos, ruta); }
        else pintaVacio('Sin datos disponibles', 'No se ha podido cargar esta competición.');
      }
    }
  } catch {
    if (signal.aborted) return;
    vista().replaceChildren();
    muestra('Enlace no válido.', true);
    pintaVacio('Sin datos disponibles', 'Vuelve a Hoy para consultar los partidos.');
  }
  vista().removeAttribute('aria-busy');
  vista().querySelector('h1')?.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

/* ---------- Arranque (solo en navegador) ---------- */

if (typeof document !== 'undefined') {
  const densidad = porId('densidad');
  if (densidad) {
    densidad.onclick = (e) => e.currentTarget.setAttribute('aria-pressed',
      String(document.body.classList.toggle('compacto')));
  }
  const recargar = porId('recargar');
  if (recargar) recargar.onclick = () => cargar();
  addEventListener('hashchange', cargar);
  actualizaContador();
  cargar();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    FEDERACIONES, parseRuta, rutaPara, edadTexto, filasEstadisticas, etiquetaTramo,
    validaGuardados, fusionaGuardados, claveEquipo, claveCompeticion, clavePartido,
    contextoTexto, itemEquipoDePartido, itemCompeticion, itemPartido,
    esSobreValido, datosDeCalendario, minutosDeDesglose, recursoJornada, CLAVE_GUARDADOS, MAX_GUARDADOS,
  };
}




