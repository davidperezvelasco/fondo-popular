'use strict';
/*
 * Fondo Popular · web estatica para GitHub Pages.
 * Consume la API de lectura del servidor propio a traves de facylf-api-gate.
 * Sin framework, sin cookies, sin telemetria. Todo texto entra por textContent.
 */

const FED = {
  'castilla-leon': 'Castilla y León',
  'extremadura': 'Extremadura',
};
const CATEGORIAS = {
  aficionados: 'Aficionados',
  juvenil: 'Juvenil',
  cadete: 'Cadete',
  infantil: 'Infantil',
  alevin: 'Alevín',
  benjamin: 'Benjamín',
  prebenjamin: 'Prebenjamín',
  femenina: 'Femenino',
  veteranos: 'Veteranos',
};

/* ---------- utilidades puras ---------- */

function normaliza(v) {
  return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
const PROVINCIAS_NOMBRES = {
  avila: 'Ávila', burgos: 'Burgos', leon: 'León', palencia: 'Palencia', salamanca: 'Salamanca',
  segovia: 'Segovia', soria: 'Soria', valladolid: 'Valladolid', zamora: 'Zamora',
  badajoz: 'Badajoz', caceres: 'Cáceres',
};
function normalizaFiltro(v) {
  return normaliza(v)
    .replace(/(\d+)\s*[ªº]/g, '$1')
    .replace(/\b(primera|primero)\b/g, '1')
    .replace(/\b(segunda|segundo)\b/g, '2')
    .replace(/\b(tercera|tercero)\b/g, '3')
    .replace(/\b(cuarta|cuarto)\b/g, '4')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
function provinciasDe(g) {
  if (Array.isArray(g.provincias) && g.provincias.length) return g.provincias;
  const texto = ' ' + normaliza([g.provincia || '', g.grupo || '', g.edicion || ''].join(' ')).replace(/[^a-z]+/g, ' ') + ' ';
  const salida = [];
  for (const [clave, nombre] of Object.entries(PROVINCIAS_NOMBRES)) {
    if (texto.includes(' ' + clave + ' ')) salida.push(nombre);
  }
  if (!salida.length && g.provincia) salida.push(g.provincia);
  return salida;
}
function categoriaDe(g) {
  if (g.categoria && g.categoria !== 'desconocida') return g.categoria;
  const t = normaliza([g.edicion || '', g.grupo || ''].join(' '));
  if (t.includes('femenin')) return 'femenina';
  for (const [k, v] of [['prebenjamin', 'prebenjamin'], ['benjamin', 'benjamin'], ['alevin', 'alevin'],
    ['infantil', 'infantil'], ['cadete', 'cadete'], ['juvenil', 'juvenil'], ['veterano', 'veteranos'], ['aficionad', 'aficionados']]) {
    if (t.includes(k)) return v;
  }
  return 'otros';
}
function ambitoDe(g) {
  if (g.ambito && !['desconocido', 'otros', 'otras'].includes(g.ambito)) return g.ambito;
  const t = normaliza([g.edicion || '', g.grupo || ''].join(' '));
  if (t.includes('copa')) return 'copa';
  if (t.includes('tercera federacion') || t.includes('tercera division') || t.includes('segunda federacion')
      || t.includes('primera federacion') || t.includes('liga nacional') || t.includes('division de honor') || t.includes('division honor')
      || t.includes('nacional')) return 'nacional';
  if (t.includes('regional') || t.includes('autonom')) return 'regional';
  if (t.includes('provincial')) return 'provincial';
  return 'otros';
}
function divisionDe(g) {
  if (g.division && !['desconocida', 'otras'].includes(g.division)) return g.division;
  const t = normaliza(g.edicion || '');
  if (t.includes('tercera federacion')) return 'tercera-federacion';
  if (t.includes('segunda federacion')) return 'segunda-federacion';
  if (t.includes('primera federacion')) return 'primera-federacion';
  if (t.includes('division de honor') || t.includes('division honor')) return 'division-honor';
  if (t.includes('liga nacional')) return 'liga-nacional';
  const m = /\b(primera|segunda|tercera|cuarta)\b/.exec(t);
  return m ? m[1] : 'otras';
}
function modalidadDe(g) {
  if (g.modalidad && g.modalidad !== 'desconocida') return g.modalidad;
  const t = normaliza(g.edicion || '');
  if (t.includes('futbol sala') || t.includes(' f s ')) return 'sala';
  if (t.includes('futbol 8')) return 'futbol8';
  if (t.includes('futbol 7')) return 'futbol7';
  return 'desconocida';
}
const ETIQUETAS_AMBITO = { nacional: 'Nacional', regional: 'Regional', provincial: 'Provincial', copa: 'Copa', ascenso: 'Ascenso', otros: 'Otras', local: 'Local' };
const ETIQUETAS_DIVISION = {
  'tercera-federacion': 'Tercera Federación', 'segunda-federacion': 'Segunda Federación',
  'primera-federacion': 'Primera Federación', 'division-honor': 'División de Honor',
  'liga-nacional': 'Liga Nacional', primera: 'Primera División', segunda: 'Segunda División',
  tercera: 'Tercera División', cuarta: 'Cuarta División', autonomica: 'Autonómica', otras: 'Otras',
};
const ETIQUETAS_MODALIDAD = { sala: 'Fútbol Sala', futbol8: 'Fútbol 8', futbol7: 'Fútbol 7', futbol11: 'Fútbol 11', desconocida: 'Sin modalidad' };
function nombreBonito(texto) {
  const s = String(texto ?? '').trim();
  if (!s) return '';
  const letras = s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (!letras || letras !== letras.toUpperCase()) return s;
  const conectores = ['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'para', 'por', 'con', 'sin', 'o', 'u'];
  const capitaliza = (p) => (/^([a-záéíóúüñ]\.){2,}$/.test(p) ? p.toUpperCase()
    : p.replace(/^([^a-záéíóúüñ]*)([a-záéíóúüñ])/, (m, pre, letra) => pre + letra.toUpperCase()));
  const partes = s.toLowerCase().split(/(\s+|\/)/);
  let palabras = 0;
  return partes.map((p) => {
    if (!p || /^\s+$/.test(p) || p === '/') return p;
    const esConector = palabras > 0 && conectores.includes(p);
    palabras += 1;
    return esConector ? p : capitaliza(p);
  }).join('');
}
function etiquetaDivision(v) { return ETIQUETAS_DIVISION[v] || (v ? v[0].toUpperCase() + v.slice(1) : 'Sin división'); }
function etiquetaAmbito(v) { return ETIQUETAS_AMBITO[v] || (v ? v[0].toUpperCase() + v.slice(1) : 'Sin ámbito'); }
function resultadoForma(resultado) {
  return resultado === 'ganado' ? 'V' : resultado === 'empatado' ? 'E' : resultado === 'perdido' ? 'D' : null;
}
function ultimaParte(texto, separador = ',') {
  return String(texto || '').split(separador).map((x) => x.trim()).filter(Boolean).slice(-1)[0] || '';
}
function esEnteroPositivo(v) {
  return Number.isInteger(v) && v > 0 && v <= 999999999999999;
}
function parseId(texto) {
  if (!/^[1-9][0-9]{0,14}$/.test(String(texto || ''))) return null;
  const n = Number(texto);
  return esEnteroPositivo(n) ? n : null;
}
function horaValida(hora) {
  const texto = String(hora ?? '').trim();
  return /^00:00(?::00)?$/.test(texto) ? '' : texto;
}
function numeroFinito(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
/*
 * Matriz de marcadores a una rejilla de porcentajes (o null si no se puede leer).
 * La API publica la matriz en tanto por uno (0..1, anidada); se acepta tambien
 * en porcentaje, plana cuadrada o como objeto {"local-visitante": p}, para que
 * un cambio de forma en el servidor no rompa la pagina ni pinte 0,1 en vez de 12.
 */
function normalizaMatriz(matriz) {
  let filas = null;
  if (Array.isArray(matriz) && matriz.length && Array.isArray(matriz[0])) {
    filas = matriz.map((fila) => (Array.isArray(fila) ? fila.map((v) => numeroFinito(v)) : []));
  } else if (Array.isArray(matriz) && matriz.length && matriz.every((v) => numeroFinito(v) !== null || v === null)) {
    const lado = Math.sqrt(matriz.length);
    if (!Number.isInteger(lado)) return null;
    filas = Array.from({ length: lado }, (_, i) => matriz.slice(i * lado, (i + 1) * lado).map((v) => numeroFinito(v)));
  } else if (matriz && typeof matriz === 'object') {
    const entradas = Object.entries(matriz)
      .map(([clave, v]) => { const m = /^(\d+)-(\d+)$/.exec(clave); return m ? { i: Number(m[1]), j: Number(m[2]), v: numeroFinito(v) } : null; })
      .filter(Boolean);
    if (!entradas.length) return null;
    const maxI = Math.max(...entradas.map((e) => e.i));
    const maxJ = Math.max(...entradas.map((e) => e.j));
    filas = Array.from({ length: maxI + 1 }, () => Array.from({ length: maxJ + 1 }, () => null));
    for (const e of entradas) filas[e.i][e.j] = e.v;
  }
  if (!filas || !filas.length) return null;
  const valores = filas.flatMap((f) => f).filter((v) => v !== null);
  if (!valores.length) return null;
  const maximo = Math.max(...valores);
  if (!Number.isFinite(maximo) || maximo < 0) return null;
  const factor = maximo <= 1.5 ? 100 : 1;
  return filas.map((f) => f.map((v) => (v === null ? null : v * factor)));
}

function diaMadrid(ahora = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ahora);
}
function sumaDias(iso, dias) {
  const d = new Date(iso + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
function fechaCorta(iso) {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(iso || ''))) return 'Sin fecha';
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace('.', '');
}
/* La API a veces manda la fecha como ISO completa (2026-12-19T12:00:00.000Z);
 * para comparar y para fechaCorta/fechaLarga basta la parte de día. */
function fechaIsoCorta(v) {
  const t = String(v || '');
  return /^\d{4}-\d\d-\d\d/.test(t) ? t.slice(0, 10) : '';
}
function fechaLarga(iso) {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(iso || ''))) return 'Sin fecha';
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function parseHash(hash) {
  const fuente = hash === undefined ? (typeof location !== 'undefined' ? location.hash : '') : hash;
  const bruto = String(fuente || '').replace(/^#\/?/, '');
  const [camino, query] = bruto.split('?');
  const partes = camino.split('/').filter(Boolean);
  let params;
  try { params = new URLSearchParams(query || ''); } catch { params = new URLSearchParams(''); }
  const base = { params };
  if (partes.length === 0) return { ...base, tipo: 'inicio' };
  if (partes[0] === 'competiciones') return { ...base, tipo: 'competiciones' };
  if (partes[0] === 'proximos') return { ...base, tipo: 'proximos' };
  if (partes[0] === 'calendario') return { ...base, tipo: 'calendario' };
  if (partes[0] === 'buscar') return { ...base, tipo: 'buscar' };
  if (partes[0] === 'guardados') return { ...base, tipo: 'guardados' };
  if (partes.length === 2 && partes[0] === 'competicion') {
    const id = parseId(partes[1]);
    if (!id) return { ...base, tipo: 'noValida' };
    const tabRaw = params.get('tab');
    const tab = ['clasificacion', 'jornada', 'estadisticas', 'final'].includes(tabRaw) ? tabRaw : 'clasificacion';
    const jRaw = params.get('jornada');
    const jornada = jRaw && /^[1-9][0-9]{0,2}$/.test(jRaw) ? Number(jRaw) : null;
    const forma = params.get('forma') === '10' ? 10 : 5;
    return { ...base, tipo: 'competicion', id, tab, jornada, forma };
  }
  if (partes.length === 2 && (partes[0] === 'partido' || partes[0] === 'acta')) {
    const id = parseId(partes[1]);
    return id ? { ...base, tipo: 'partido', id } : { ...base, tipo: 'noValida' };
  }
  if (partes.length === 2 && ['equipo', 'jugador', 'club'].includes(partes[0])) {
    const id = parseId(partes[1]);
    return id ? { ...base, tipo: partes[0], id } : { ...base, tipo: 'noValida' };
  }
  return { ...base, tipo: 'noValida' };
}
function qs(objeto) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(objeto || {})) {
    if (v !== null && v !== undefined && String(v).trim() !== '') p.set(k, String(v));
  }
  const s = p.toString();
  return s ? '?' + s : '';
}
function normalizaTerna(a, b, c) {
  const vals = [a, b, c].map(Number);
  const suma = vals.reduce((total, v) => total + (Number.isFinite(v) ? v : 0), 0);
  const factor = Number.isFinite(suma) && suma > 0 && suma <= 1.5 ? 100 : 1;
  return vals.map((v) => v * factor);
}

function pct(valor, decimales = 0) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const n = Number(valor);
  if (!Number.isFinite(n)) return '—';
  return (decimales ? n.toFixed(decimales).replace('.', ',') : String(Math.round(n))) + ' %';
}
function iniciales(nombre) {
  const partes = String(nombre || '').replace(/["'()]/g, ' ').split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}
function claseColorDe(nombre) {
  let h = 0;
  for (const c of String(nombre || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 'escudo-color-' + (h % 8);
}
function etiquetaCalidad(calidad) {
  const mapa = {
    correct: 'Correcta', administrative: 'Administrativa', review: 'A revisar',
    partial: 'Parcial', unavailable: 'No disponible',
  };
  return mapa[calidad] || (calidad ? String(calidad) : 'Sin acta');
}
function textoCategoria(c) {
  return CATEGORIAS[c] || (c ? c[0].toUpperCase() + c.slice(1) : '');
}
function resultadoCorto(lado) {
  return { local: '1', empate: 'X', visitante: '2' }[lado] || lado;
}
/* Agrupa grupos del catálogo por competición (edición + federación + temporada)
 * para no repetir decenas de tarjetas casi iguales: un epígrafe por competición
 * y una fila compacta por grupo. */
function agruparCompeticiones(grupos) {
  const mapa = new Map();
  for (const g of grupos || []) {
    const clave = [g.federacion || '', g.temporada || '', g.edicion || ''].join('|');
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave, edicion: g.edicion || 'Competición', federacion: g.federacion || '',
        federacion_nombre: g.federacion_nombre || FED[g.federacion] || '',
        temporada: g.temporada || '', categoria: categoriaDe(g), modalidad: modalidadDe(g), grupos: [],
      });
    }
    mapa.get(clave).grupos.push(g);
  }
  const salida = [...mapa.values()];
  for (const s of salida) {
    s.grupos.sort((a, b) => String(a.grupo || '').localeCompare(String(b.grupo || ''), 'es', { numeric: true }));
  }
  salida.sort((a, b) => String(a.federacion_nombre).localeCompare(String(b.federacion_nombre), 'es')
    || String(a.edicion).localeCompare(String(b.edicion), 'es', { numeric: true }));
  return salida;
}
function esJugado(m) {
  return m && m.goles_local !== null && m.goles_local !== undefined
    && m.goles_visitante !== null && m.goles_visitante !== undefined;
}
/* Destacados de la portada para una temporada: últimos resultados jugados y
 * próximos partidos sin jugar, ordenados por fecha. Sin temporada en el dato,
 * el partido se descarta si se pide otra temporada concreta. */
function destacadosPorTemporada(dest, temp, hoy) {
  const deTemp = (m) => !temp || !m.temporada || m.temporada === temp;
  const ultimos = (dest && Array.isArray(dest.ultimos) ? dest.ultimos : [])
    .filter((m) => deTemp(m) && esJugado(m) && (!hoy || !m.fecha || m.fecha <= hoy))
    .slice().sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || ''))
      || (Number(b.partido_id) || 0) - (Number(a.partido_id) || 0));
  const proximos = (dest && Array.isArray(dest.proximos) ? dest.proximos : [])
    .filter((m) => deTemp(m) && !esJugado(m) && (!hoy || !m.fecha || m.fecha >= hoy))
    .slice().sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || ''))
      || String(a.hora || '').localeCompare(String(b.hora || '')));
  return { ultimos, proximos };
}
/* Búsqueda nominal separada por tipo y con filtro de contexto (federación,
 * temporada o equipo) para desempatar homónimos sin pedir campos nuevos:
 * usa titulo/subtitulo y, si el servidor los manda, federacion/temporada/equipo. */
const TIPOS_BUSQUEDA = ['equipo', 'club', 'jugador', 'competicion'];
function filtraResultadosBusqueda(filas, tipo, filtro) {
  const tipoVal = TIPOS_BUSQUEDA.includes(tipo) ? tipo : '';
  const tokens = filtro ? normalizaFiltro(filtro).split(/\s+/).filter(Boolean) : [];
  return (filas || []).filter((r) => {
    if (tipoVal && r.tipo !== tipoVal) return false;
    if (!tokens.length) return true;
    const texto = normalizaFiltro([
      r.titulo, r.subtitulo, r.tipo, r.federacion, r.federacion_nombre, r.temporada, r.equipo, r.club, r.grupo,
    ].filter(Boolean).join(' '));
    return tokens.every((t) => texto.includes(t));
  });
}

/* ---------- DOM seguro ---------- */

function reparteAnchos(a, b, c) {
  const vals = [a, b, c].map((x) => Math.max(0, Number(x) || 0));
  const sum = vals[0] + vals[1] + vals[2];
  if (sum <= 0) return [33, 33, 34];
  const exactos = vals.map((v) => (v / sum) * 100);
  const pisos = exactos.map((x) => Math.floor(x));
  let resto = 100 - (pisos[0] + pisos[1] + pisos[2]);
  const orden = [0, 1, 2].sort((i, j) => (exactos[j] - pisos[j]) - (exactos[i] - pisos[i]));
  for (let k = 0; k < resto; k += 1) pisos[orden[k]] += 1;
  return pisos;
}
function claseAlturaBarra(goles, maxT) {
  const ratio = maxT > 0 ? Math.max(0, Math.min(1, (Number(goles) || 0) / maxT)) : 0;
  return 'u-bh-' + Math.round(ratio * 20);
}
function claseCalorMatriz(alpha) {
  const norm = Math.max(0, Math.min(1, ((Number(alpha) || 0) - 0.015) / (0.8 - 0.015)));
  return 'matriz-c-' + Math.round(norm * 15);
}

function ponAtributos(el, attrs) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = String(v);
    else if (k === 'onclick' || k === 'onchange' || k === 'onsubmit' || k === 'oninput') el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else if (k === 'disabled') el.disabled = Boolean(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
}
function h(tag, attrs, ...hijos) {
  const el = document.createElement(tag);
  ponAtributos(el, attrs);
  const mete = (x) => {
    if (x === null || x === undefined || x === false) return;
    if (Array.isArray(x)) { x.forEach(mete); return; }
    if (typeof x === 'object' && x.nodeType === 1) { el.appendChild(x); return; }
    el.appendChild(document.createTextNode(String(x)));
  };
  hijos.forEach(mete);
  return el;
}
function vacia(el) { while (el.firstChild) el.removeChild(el.firstChild); }
function enlace(ruta, attrs, ...hijos) {
  return h('a', { href: '#' + ruta, ...(attrs || {}) }, ...hijos);
}
function escudo(nombre, clase = '', info = null) {
  const caja = h('span', { class: 'escudo ' + clase, 'aria-hidden': 'true' });
  const conLetras = () => {
    caja.className = 'escudo ' + clase;
    caja.classList.add(claseColorDe(nombre));
    caja.textContent = iniciales(nombre);
  };
  if (info && info.tiene_escudo && info.club_id) {
    caja.className = 'escudo con-escudo ' + clase;
    const img = h('img', {
      src: (ORIGIN || '') + '/api/escudo/club/' + info.club_id,
      alt: '', loading: 'lazy', decoding: 'async', crossorigin: 'anonymous',
    });
    img.addEventListener('error', () => { img.remove(); conLetras(); });
    caja.appendChild(img);
  } else {
    conLetras();
  }
  return caja;
}
function chipForma(item) {
  const res = typeof item === 'string' ? item : item.r;
  const title = typeof item === 'string'
    ? (res === 'V' ? 'Victoria' : res === 'E' ? 'Empate' : 'Derrota')
    : (item.title || (res === 'V' ? 'Victoria' : res === 'E' ? 'Empate' : 'Derrota'));
  return h('span', { class: 'forma-badge forma-' + res, title }, res);
}
function aviso(texto, tipo = '') {
  return h('div', { class: 'aviso ' + (tipo ? 'aviso-' + tipo : ''), role: tipo === 'error' ? 'alert' : 'status' }, texto);
}
function ponTitulo(titulo, descripcion) {
  if (typeof document === 'undefined' || !titulo) return;
  document.title = titulo;
  const meta = (selector, texto) => {
    const el = document.querySelector(selector);
    if (el && texto) el.setAttribute('content', texto);
  };
  meta('meta[name="description"]', descripcion);
  meta('meta[property="og:title"]', titulo);
  meta('meta[property="og:description"]', descripcion);
  meta('meta[name="twitter:title"]', titulo);
  meta('meta[name="twitter:description"]', descripcion);
}
function avisoFiltrosDescartados(lista, limpiar) {
  if (!lista.length) return null;
  const caja = h('div', { class: 'aviso', role: 'status' },
    'Se ha ignorado ' + lista.join(' · ') + ' porque no existe con la selección actual. ');
  if (limpiar) caja.appendChild(enlace(limpiar, { class: 'boton-fantasma' }, 'Quitar filtros no válidos'));
  return caja;
}
function cargando(texto = 'Cargando…') {
  return h('div', { class: 'loading', role: 'status' }, texto);
}

/* ---------- configuración y API ---------- */

let CONFIG = null;
let API = '';
let ORIGIN = '';
let promesaConfig = null;
const memoria = new Map();
const TTL_DEFECTO = 60_000;

async function obtenerConfig() {
  if (CONFIG) return CONFIG;
  if (!promesaConfig) {
    promesaConfig = fetch('./config.json', { credentials: 'omit' })
      .then((r) => { if (!r.ok) throw new Error('config'); return r.json(); })
      .then((c) => {
        CONFIG = c;
        API = String(c.api || '').replace(/\/+$/, '');
        ORIGIN = API.replace(/\/api\/v1$/, '');
        return c;
      });
  }
  return promesaConfig;
}
async function pide(url) {
  let r;
  for (let intento = 0; intento < 2; intento += 1) {
    r = await fetch(url, { credentials: 'omit', headers: { Accept: 'application/json' } });
    if (r.status !== 503 || intento === 1) break;
    await new Promise((res) => setTimeout(res, 400));
  }
  let objeto = null;
  try { objeto = await r.json(); } catch { /* puede no ser JSON */ }
  if (!r.ok || (objeto && objeto.error)) {
    const detalle = objeto && objeto.error && (objeto.error.detalles || objeto.error.mensaje);
    const err = new Error(typeof detalle === 'string' ? detalle : (r.status === 503 ? 'servicio no disponible' : 'error ' + r.status));
    err.status = r.status;
    throw err;
  }
  return objeto;
}
let MODO_INSTANTANEA = null;
function recursoInstantanea(recurso) {
  const fijos = {
    '/publico/catalogo': 'catalogo.json',
    '/publico/destacados': 'destacados.json',
    '/publico/predicciones': 'predicciones.json',
    '/publico/simulacion': 'simulacion.json',
  };
  if (fijos[recurso]) return fijos[recurso];
  let m = /^\/publico\/competicion\/([1-9][0-9]{0,14})$/.exec(recurso);
  if (m) return 'competicion/' + m[1] + '.json';
  m = /^\/publico\/jornada\/([1-9][0-9]{0,14})\/([1-9][0-9]{0,2})$/.exec(recurso);
  if (m) return 'jornada/' + m[1] + '/' + m[2] + '.json';
  m = /^(?:\/publico\/estadisticas|\/estadisticas\/competicion)\/([1-9][0-9]{0,14})$/.exec(recurso);
  if (m) return 'estadisticas/' + m[1] + '.json';
  m = /^\/publico\/calendario\/(\d{4}-\d\d-\d\d)(?:\/[1-9][0-9]{0,2})?$/.exec(recurso);
  if (m) return 'calendario/' + m[1] + '.json';
  m = /^(?:\/publico\/acta|\/acta)\/([1-9][0-9]{0,14})$/.exec(recurso);
  if (m) return 'acta/' + m[1] + '.json';
  return null;
}
async function leeInstantanea(recurso) {
  const rel = recursoInstantanea(recurso);
  if (!rel || !CONFIG || !CONFIG.instantanea) return null;
  try {
    const base = String(CONFIG.instantanea).replace(/\/+$/, '');
    const r = await fetch(base + '/' + rel, { credentials: 'omit' });
    if (!r.ok) return null;
    const objeto = await r.json();
    MODO_INSTANTANEA = objeto.datosEn || true;
    return objeto && objeto.datos !== undefined ? objeto.datos : objeto;
  } catch { return null; }
}
async function apiGet(recurso, ttl = TTL_DEFECTO) {
  await obtenerConfig();
  const clave = 'a:' + recurso;
  const ahora = Date.now();
  const guardado = memoria.get(clave);
  if (guardado && ahora - guardado.t < ttl) return guardado.v;
  let datos;
  try {
    const objeto = await pide(API + recurso);
    datos = objeto && objeto.datos !== undefined ? objeto.datos : objeto;
  } catch (e) {
    if (e && e.status && e.status < 500) throw e;
    const copia = await leeInstantanea(recurso);
    if (copia === null) throw e;
    datos = copia;
  }
  memoria.set(clave, { t: ahora, v: datos });
  return datos;
}
async function apiRaiz(ruta, ttl = TTL_DEFECTO) {
  await obtenerConfig();
  const clave = 'r:' + ruta;
  const ahora = Date.now();
  const guardado = memoria.get(clave);
  if (guardado && ahora - guardado.t < ttl) return guardado.v;
  const v = await pide(ORIGIN + ruta);
  memoria.set(clave, { t: ahora, v });
  return v;
}
async function cargaCatalogo() {
  return apiGet('/publico/catalogo', 300_000);
}
async function cargaDestacados() {
  return apiGet('/publico/destacados', 120_000);
}
async function cargaPredicciones() {
  const d = await apiGet('/publico/predicciones', 300_000);
  const mapa = new Map();
  for (const p of d.partidos || []) {
    const [p1, px, p2] = normalizaTerna(p.p_local, p.p_empate, p.p_visitante);
    mapa.set(Number(p.partido_id), {
      p1, px, p2,
      marcador: p.marcador_probable, prob: p.prob_marcador, generado: p.generado_en,
    });
  }
  return mapa;
}
async function cargaPrediccion(partidoId) {
  try {
    return await apiGet('/publico/prediccion/' + partidoId, 300_000);
  } catch (e) {
    if (e && e.status === 404) return null;
    throw e;
  }
}
async function cargaEquipos(grupoId) {
  try {
    const d = await apiGet('/publico/equipos/' + grupoId, 300_000);
    const porNombre = new Map();
    const porId = new Map();
    for (const e of d.equipos || []) {
      porNombre.set(normaliza(e.nombre), e);
      porId.set(Number(e.equipo_id), e);
    }
    return { porNombre, porId, oficial: d.oficial || {} };
  } catch {
    return { porNombre: new Map(), porId: new Map(), oficial: {} };
  }
}
async function cargaGrupoPersona(personaId) {
  try {
    const d = await apiGet('/publico/persona/' + personaId + '/grupo', 300_000);
    return Array.isArray(d.personas) ? d.personas : [];
  } catch {
    return [];
  }
}
async function cargaSimulacion() {
  const d = await apiGet('/publico/simulacion', 300_000);
  const mapa = new Map();
  for (const f of d.filas || []) {
    if (!mapa.has(f.grupo_id)) mapa.set(f.grupo_id, []);
    mapa.get(f.grupo_id).push(f);
  }
  return mapa;
}

/* ---------- guardados locales ---------- */

function leeGuardados() {
  try {
    const g = JSON.parse(localStorage.getItem('fp:guardados:v2') || 'null');
    if (!g || typeof g !== 'object') return { competiciones: [], equipos: [] };
    return {
      competiciones: Array.isArray(g.competiciones) ? g.competiciones.slice(0, 300) : [],
      equipos: Array.isArray(g.equipos) ? g.equipos.slice(0, 300) : [],
    };
  } catch { return { competiciones: [], equipos: [] }; }
}
function guardaGuardados(g) {
  try { localStorage.setItem('fp:guardados:v2', JSON.stringify(g)); return true; } catch { return false; }
}
function toggleGuardado(tipo, item) {
  const g = leeGuardados();
  const lista = g[tipo];
  const clave = tipo === 'competiciones' ? String(item.grupo_id) : String(item.equipo_id);
  const i = lista.findIndex((x) => String(tipo === 'competiciones' ? x.grupo_id : x.equipo_id) === clave);
  if (i >= 0) lista.splice(i, 1); else lista.push(item);
  guardaGuardados(g);
  return i < 0;
}
function estaGuardado(tipo, id) {
  const g = leeGuardados();
  const clave = String(id);
  return g[tipo].some((x) => String(tipo === 'competiciones' ? x.grupo_id : x.equipo_id) === clave);
}

/* ---------- componentes ---------- */

function marca() {
  return enlace('/', { class: 'marca', 'aria-label': 'Fondo Popular, inicio' },
    h('span', { class: 'marca-icono', 'aria-hidden': 'true' }, 'FP'),
    h('span', { class: 'marca-texto' },
      h('span', { class: 'marca-nombre' }, 'Fondo Popular'),
      h('span', { class: 'marca-lema' }, 'fútbol federado, temporada a temporada')));
}
function aplicaTema() {
  let tema = 'claro';
  try { tema = localStorage.getItem('fp:tema') === 'oscuro' ? 'oscuro' : 'claro'; } catch { /* sin almacenamiento */ }
  document.documentElement.dataset.tema = tema;
}
function cambiaTema() {
  const actual = document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro';
  const nuevo = actual === 'oscuro' ? 'claro' : 'oscuro';
  document.documentElement.dataset.tema = nuevo;
  try { localStorage.setItem('fp:tema', nuevo); } catch { /* sin almacenamiento */ }
}
function crearCabecera(activo, qInicial = '') {
  const enlaces = [
    ['/', 'inicio', 'Inicio'],
    ['/competiciones', 'competiciones', 'Competiciones'],
    ['/proximos', 'proximos', 'Próximos'],
    ['/calendario', 'calendario', 'Calendario'],
    ['/guardados', 'guardados', 'Guardados'],
  ];
  const nav = h('nav', { class: 'nav-principal', 'aria-label': 'Principal' },
    enlaces.map(([ruta, clave, texto]) => enlace(ruta, { class: activo === clave ? 'activo' : '' }, texto)));
  const input = h('input', {
    type: 'search', class: 'buscador-input', placeholder: 'Buscar competición, grupo, equipo o jugador…',
    'aria-label': 'Buscar en la plataforma', value: qInicial, name: 'q',
  });
  const form = h('form', {
    class: 'buscador', role: 'search',
    onsubmit: (ev) => {
      ev.preventDefault();
      const q = input.value.trim();
      if (q.length >= 2) navega('/buscar' + qs({ q }));
    },
  }, input);
  const botonTema = h('button', {
    type: 'button', class: 'boton-tema', 'aria-label': 'Cambiar tema claro u oscuro', title: 'Cambiar tema',
    onclick: cambiaTema,
  }, '◐');
  return h('header', { class: 'cabecera' },
    h('div', { class: 'cabecera-fila' }, marca(), nav, form, botonTema),
    crearSubnav(activo));
}
function crearSubnav(activo) {
  const items = [
    ['/competiciones' + qs({ fed: 'castilla-leon' }), '', 'Castilla y León'],
    ['/competiciones' + qs({ fed: 'extremadura' }), '', 'Extremadura'],
  ];
  return h('nav', { class: 'nav-secundaria', 'aria-label': 'Secciones' },
    items.map(([ruta, clave, texto]) => enlace(ruta, { class: activo === clave ? 'activo' : '' }, texto)));
}
function crearPie() {
  return h('footer', { class: 'pie' },
    h('div', { class: 'pie-interno' },
      h('span', { class: 'pie-marca' }, 'Fondo Popular'),
      h('span', null, 'Resultados y actas publicados por las federaciones. Web no oficial.')));
}
function migas(...items) {
  const out = [];
  items.forEach((it, i) => {
    if (i) out.push(h('span', { 'aria-hidden': 'true' }, '›'));
    out.push(it);
  });
  return h('nav', { class: 'migas', 'aria-label': 'Ruta' }, out);
}
function prediccionMini(pred) {
  if (!pred) return null;
  const p1 = Math.max(0, Math.min(100, Number(pred.p1) || 0));
  const px = Math.max(0, Math.min(100, Number(pred.px) || 0));
  const p2 = Math.max(0, Math.min(100, Number(pred.p2) || 0));
  const [w1, wx, w2] = reparteAnchos(p1, px, p2);
  const txt = 'Pronóstico 1 X 2: local ' + pct(pred.p1) + ', empate ' + pct(pred.px) + ', visitante ' + pct(pred.p2);
  return h('div', { class: 'pred-mini', 'aria-label': txt, title: txt },
    h('div', { class: 'pred-mini-barra', 'aria-hidden': 'true' },
      h('span', { class: 'pm-1 u-w-' + w1 }),
      h('span', { class: 'pm-x u-w-' + wx }),
      h('span', { class: 'pm-2 u-w-' + w2 })),
    h('div', { class: 'pred-mini-labels', 'aria-hidden': 'true' },
      h('span', { class: 'pm-l1' }, h('b', null, '1'), ' ', pct(pred.p1)),
      h('span', { class: 'pm-lx' }, h('b', null, 'X'), ' ', pct(pred.px)),
      h('span', { class: 'pm-l2' }, h('b', null, '2'), ' ', pct(pred.p2))));
}

function etiquetaTerritorioPartido(m) {
  const titulo = normaliza([m.edicion || '', m.ambito || ''].join(' '));
  const esNacional = /nacional|primera federacion|segunda federacion|tercera federacion|division honor|division de honor/.test(titulo);
  if (esNacional) return nombreBonito(m.edicion || 'Ámbito nacional');
  return m.federacion_nombre || FED[m.federacion] || '';
}
function tarjetaResumenPartido(m, pred) {
  const conRes = m.goles_local !== null && m.goles_visitante !== null && m.goles_local !== undefined && m.goles_visitante !== undefined;
  const meta = [fechaCorta(m.fecha), m.jornada ? 'Jornada ' + m.jornada : null, etiquetaTerritorioPartido(m)].filter(Boolean).join(' · ');
  const contenido = [
    h('span', { class: 'partido-mini-meta' }, meta),
    h('span', { class: 'partido-mini-linea' }, h('span', null, m.local), h('span', { class: 'marcador' }, conRes ? m.goles_local + ' - ' + m.goles_visitante : (horaValida(m.hora) || 'Hora sin confirmar'))),
    h('span', { class: 'partido-mini-linea' }, h('span', null, m.visitante), conRes ? null : h('span', { class: 'muted' }, '')),
    prediccionMini(pred),
  ];
  if (conRes && m.partido_id) {
    return enlace('/partido/' + m.partido_id, { class: 'partido-mini' }, contenido);
  }
  const destino = m.grupo_id ? '/competicion/' + m.grupo_id + qs({ tab: 'jornada', jornada: m.jornada || '' }) : '/competiciones';
  return enlace(destino, { class: 'partido-mini' }, contenido);
}
function tarjetaCompeticion(g) {
  const cat = textoCategoria(g.categoria);
  const partes = [g.temporada, g.federacion_nombre || FED[g.federacion], cat, g.ambito].filter(Boolean);
  const con = Number(g.partidos_con_resultado || 0);
  const tot = Number(g.partidos_conocidos || 0);
  const cobertura = tot ? con + ' de ' + tot + ' partidos con resultado' : 'Sin resultados publicados';
  return enlace('/competicion/' + g.grupo_id, { class: 'tarjeta tarjeta-comp' },
    h('span', { class: 'etiqueta' }, g.temporada + ' · ' + (g.federacion_nombre || FED[g.federacion] || '')),
    h('span', { class: 'edicion' }, nombreBonito(g.edicion) || 'Competición'),
    h('span', { class: 'contexto' }, [nombreBonito(g.grupo), cat, etiquetaAmbito(ambitoDe(g))].filter(Boolean).join(' · ')),
    h('span', { class: 'cobertura' }, cobertura + (g.complete_through_matchday ? ' · cobertura hasta J' + g.complete_through_matchday : '')));
}
function escudoEquipoGrande(nombre, clase = '') {
  return escudo(nombre, 'escudo-grande ' + clase);
}
function escudoFederacion(codigo, nombre) {
  const caja = h('span', { class: 'escudo escudo-federacion', 'aria-hidden': 'true' });
  const conLetras = () => {
    caja.className = 'escudo escudo-federacion';
    caja.classList.add(claseColorDe(nombre || codigo));
    caja.textContent = iniciales(nombre || codigo || '');
  };
  if (codigo) {
    const img = h('img', {
      src: (ORIGIN || '') + '/api/escudo/federacion/' + encodeURIComponent(codigo),
      alt: '', loading: 'lazy', decoding: 'async', crossorigin: 'anonymous',
    });
    img.addEventListener('error', () => { img.remove(); conLetras(); });
    caja.appendChild(img);
  } else conLetras();
  return caja;
}
/* Fila compacta de un grupo dentro de su competición agrupada. */
function filaCompeticion(g) {
  const con = Number(g.partidos_con_resultado || 0);
  const tot = Number(g.partidos_conocidos || 0);
  const cobertura = tot ? con + ' de ' + tot + ' con resultado' : 'Sin resultados publicados';
  const contexto = [provinciasDe(g).join(', '), etiquetaDivision(g.division), ETIQUETAS_MODALIDAD[modalidadDe(g)]]
    .filter(Boolean).join(' · ');
  return enlace('/competicion/' + g.grupo_id, { class: 'fila-comp' },
    h('span', { class: 'fila-comp-nombre' },
      h('strong', null, nombreBonito(g.grupo || g.edicion) || 'Grupo'),
      contexto ? h('span', { class: 'sub' }, contexto) : null),
    h('span', { class: 'fila-comp-cob' }, cobertura
      + (g.complete_through_matchday ? ' · cobertura hasta J' + g.complete_through_matchday : '')));
}
function seccionesCompeticiones(grupos) {
  const secciones = agruparCompeticiones(grupos).map((s) => h('section', { class: 'tarjeta grupo-comp' },
    h('div', { class: 'grupo-comp-cab' },
      h('div', null,
        h('h3', null, nombreBonito(s.edicion)),
        h('p', { class: 'sub' }, [s.federacion_nombre, textoCategoria(s.categoria), s.temporada,
          s.grupos.length + (s.grupos.length === 1 ? ' grupo' : ' grupos')].filter(Boolean).join(' · '))),
      s.grupos.length === 1 && s.grupos[0] ? enlace('/competicion/' + s.grupos[0].grupo_id, { class: 'enlace-ver' }, 'Abrir')
        : (s.grupos.length ? enlace('/competiciones' + qs({ temp: s.temporada, fed: s.federacion, comp: s.edicion }), { class: 'enlace-ver' }, 'Ver ' + s.grupos.length + ' grupos') : null)),
    h('div', null, s.grupos.map(filaCompeticion))));
  return h('div', { class: 'pila u-gap-12' }, secciones);
}

/* ---------- vistas ---------- */

async function vistaInicio(cont, token, ruta) {
  cont.appendChild(cargando('Cargando portada…'));
  const [cat, dest, preds] = await Promise.all([
    cargaCatalogo(),
    cargaDestacados().catch(() => null),
    cargaPredicciones().catch(() => new Map()),
  ]);
  if (token !== tokenRender) return;
  const guardados = leeGuardados();
  const hayFav = guardados.equipos.length > 0 || guardados.competiciones.length > 0;
  let favoritosEquipos = [];
  let favoritosCompeticiones = [];
  if (hayFav) {
    const eqs = await Promise.all(guardados.equipos.slice(0, 6).map(async (g) => {
      try { return { guardado: g, ficha: await apiGet('/ficha/equipo/' + g.equipo_id, 120_000) }; } catch { return null; }
    }));
    const comps = await Promise.all(guardados.competiciones.slice(0, 6).map(async (g) => {
      try { return { guardado: g, comp: await apiGet('/publico/competicion/' + g.grupo_id, 120_000) }; } catch { return null; }
    }));
    favoritosEquipos = eqs.filter(Boolean);
    favoritosCompeticiones = comps.filter(Boolean);
  }
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo('Fondo Popular — Fútbol federado de Castilla y León y Extremadura');

  const params = (ruta && ruta.params) || new URLSearchParams();
  const temporadas = Array.isArray(cat.temporadas) && cat.temporadas.length ? cat.temporadas : ['2026-27'];
  const tempPedida = params.get('temp') || '';
  const temp = temporadas.includes(tempPedida) ? tempPedida : (temporadas.includes('2026-27') ? '2026-27' : temporadas[0]);
  const gruposTemp = (cat.grupos || []).filter((g) => g.temporada === temp);
  const contar = (lista, fn) => {
    const mapa = new Map();
    for (const g of lista) for (const v of fn(g)) {
      if (v === null || v === undefined || v === '') continue;
      mapa.set(v, (mapa.get(v) || 0) + 1);
    }
    return [...mapa.entries()];
  };
  const fedPedida = params.get('fed') || '';
  const catPedida = params.get('cat') || '';
  const provPedida = params.get('prov') || '';
  const opcionesFed = contar(gruposTemp, (g) => [g.federacion]);
  const fed = opcionesFed.some(([v]) => v === fedPedida) ? fedPedida : '';
  const trasFed = gruposTemp.filter((g) => !fed || g.federacion === fed);
  const opcionesCat = contar(trasFed, (g) => [categoriaDe(g)]);
  const catVal = opcionesCat.some(([v]) => v === catPedida) ? catPedida : '';
  const trasCat = trasFed.filter((g) => !catVal || categoriaDe(g) === catVal);
  const modPedida = params.get('mod') || '';
  const opcionesMod = contar(trasCat, (g) => [modalidadDe(g)]);
  const modVal = opcionesMod.some(([v]) => v === modPedida) ? modPedida : '';
  const trasMod = trasCat.filter((g) => !modVal || modalidadDe(g) === modVal);
  const opcionesProv = contar(trasMod, (g) => provinciasDe(g));
  const prov = opcionesProv.some(([v]) => v === provPedida) ? provPedida : '';
  const gruposExplorador = trasMod.filter((g) => !prov || provinciasDe(g).includes(prov));
  const descartadosInicio = [];
  if (fedPedida && !fed) descartadosInicio.push('la federación «' + fedPedida + '»');
  if (catPedida && !catVal) descartadosInicio.push('la categoría «' + catPedida + '»');
  if (modPedida && !modVal) descartadosInicio.push('la modalidad «' + modPedida + '»');
  if (provPedida && !prov) descartadosInicio.push('la provincia «' + provPedida + '»');
  const avisoDescartadosInicio = avisoFiltrosDescartados(descartadosInicio, '/' + qs({ temp }));
  const ordenCats = ['aficionados', 'juvenil', 'cadete', 'infantil', 'alevin', 'benjamin', 'prebenjamin', 'femenina', 'veteranos', 'otros'];
  const ordenarOps = (ops, etiqueta, orden) => ops.slice().sort((a, b) => {
    if (orden) {
      const ia = orden.indexOf(a[0]); const ib = orden.indexOf(b[0]);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    }
    return String(etiqueta(a[0])).localeCompare(String(etiqueta(b[0])), 'es', { numeric: true });
  });
  const urlExplorador = (cambios) => {
    const s = { temp, fed, cat: catVal, mod: modVal, prov, ...cambios };
    return '/?' + qs(s).replace(/^\?/, '');
  };
  const bloqueOpciones = (campo, titulo, ayuda, activo, opciones, etiqueta, etiquetaTodas, cambioUrl) => h('div', { class: 'explorador-paso' },
    h('div', { class: 'explorador-paso-cab' }, h('span', { class: 'paso-num' }, String(bloqueOpciones.n = (bloqueOpciones.n || 0) + 1)), h('div', null, h('h3', null, titulo), ayuda ? h('p', { class: 'sub' }, ayuda) : null)),
    h('div', { class: 'pastillas' },
      enlace(cambioUrl({ [campo]: '' }), { class: 'pastilla' + (!activo ? ' activa' : '') }, etiquetaTodas),
      opciones.map(([valor, n]) => enlace(cambioUrl({ [campo]: valor }),
        { class: 'pastilla' + (activo === valor ? ' activa' : ''), 'aria-pressed': activo === valor ? 'true' : 'false' }, etiqueta(valor) + ' (' + n + ')'))));
  bloqueOpciones.n = 0;
  const bloqueFed = bloqueOpciones('fed', 'Federación', '¿Dónde se juega?', fed, ordenarOps(opcionesFed, (v) => FED[v] || v),
    (v) => FED[v] || v, 'Todas las federaciones', (cambios) => urlExplorador({ fed: cambios.fed || '', cat: '', mod: '', prov: '', ...cambios }));
  const bloqueCat = bloqueOpciones('cat', 'Categoría', '¿Qué fútbol buscas?', catVal, ordenarOps(opcionesCat, textoCategoria, ordenCats),
    textoCategoria, 'Todas las categorías', (cambios) => urlExplorador({ ...cambios, mod: '', prov: '' }));
  const bloqueMod = opcionesMod.length > 1 ? bloqueOpciones('mod', 'Modalidad', '¿Fútbol 11, sala, fútbol 8 o fútbol 7?', modVal,
    ordenarOps(opcionesMod, (v) => ETIQUETAS_MODALIDAD[v] || v, ['futbol11', 'sala', 'futbol8', 'futbol7', 'desconocida']),
    (v) => ETIQUETAS_MODALIDAD[v] || v, 'Todas las modalidades', (cambios) => urlExplorador({ ...cambios, prov: '' })) : null;
  const bloqueProv = opcionesProv.length
    ? bloqueOpciones('prov', 'Provincia', 'Filtra por provincia cuando la competición la tenga.', prov, ordenarOps(opcionesProv, (v) => v),
      (v) => v, 'Todas las provincias', (cambios) => urlExplorador(cambios))
    : h('div', { class: 'explorador-paso' },
      h('div', { class: 'explorador-paso-cab' },
        h('span', { class: 'paso-num' }, String(bloqueOpciones.n + 1)),
        h('div', null, h('h3', null, 'Provincia'),
          h('p', { class: 'sub' }, 'No hay provincia asignada en los datos para esta selección.'))));
  const pieExplorador = h('div', { class: 'explorador-pie' },
    h('span', { class: 'sub' }, gruposExplorador.length + ' competiciones' + (fed ? ' en ' + (FED[fed] || fed) : '') + (catVal ? ' · ' + textoCategoria(catVal) : '') + (prov ? ' · ' + prov : '')),
    h('div', { class: 'pastillas' },
      enlace('/competiciones' + qs({ temp, fed, cat: catVal, mod: modVal, prov }), { class: 'boton' }, 'Ver ' + gruposExplorador.length + ' competiciones'),
      enlace('/buscar', { class: 'boton-secundario' }, 'Buscar equipo o jugador')));
  const resultadosExplorador = gruposExplorador.length
    ? h('div', { class: 'explorador-resultados' }, seccionesCompeticiones(gruposExplorador.slice(0, 12)))
    : aviso('No hay competiciones con esa combinación. Prueba a ampliar la federación, la categoría o la provincia.', 'info');
  const explorador = h('section', { class: 'tarjeta tarjeta-pad explorador', 'aria-labelledby': 'tit-explorador' },
    h('div', { class: 'fila-titulo' },
      h('div', null, h('h2', { id: 'tit-explorador' }, 'Encuentra tu competición'),
        h('p', { class: 'sub u-mt-4' }, 'Elige federación, categoría y provincia. Las opciones se adaptan a lo que existe en cada una.')),
      h('div', { class: 'pastillas explorador-controles' },
        h('label', { class: 'explorador-temporada' }, 'Temporada ',
          h('select', { 'aria-label': 'Temporada', onchange: (ev) => navega('/' + qs({ temp: ev.target.value, fed, cat: catVal, mod: modVal, prov })) },
            temporadas.map((t) => h('option', { value: t, selected: t === temp }, t)))),
        enlace('/competiciones' + qs({ temp, fed, cat: catVal, mod: modVal, prov }), { class: 'boton' }, 'Ver competiciones'))),
    bloqueFed, bloqueCat, bloqueMod, bloqueProv, avisoDescartadosInicio, pieExplorador, resultadosExplorador);

  /* Un solo buscador en toda la web: el de la cabecera. En la portada el hueco
   * del buscador héroe lo ocupan la temporada y los accesos a federaciones. */
  const selectorTemporadaHero = h('label', { class: 'hero-temporada' }, 'Temporada ',
    h('select', {
      'aria-label': 'Temporada de la portada',
      onchange: (ev) => navega('/' + qs({ temp: ev.target.value })),
    }, temporadas.map((t) => h('option', { value: t, selected: t === temp }, t))));
  const feds = (Array.isArray(cat.federaciones) && cat.federaciones.length
    ? cat.federaciones
    : Object.entries(FED).map(([codigo, nombre]) => ({ codigo, nombre })));
  const accesosFederaciones = h('section', { class: 'fed-accesos', 'aria-label': 'Federaciones' },
    feds.map((f) => {
      const codigo = f.codigo || f.federacion || '';
      const nombre = f.nombre || FED[codigo] || codigo;
      const deFed = gruposTemp.filter((g) => g.federacion === codigo);
      const nPartidos = deFed.reduce((n, g) => n + Number(g.partidos_conocidos || 0), 0);
      return enlace('/competiciones' + qs({ temp, fed: codigo }), { class: 'tarjeta fed-acceso' },
        escudoFederacion(codigo, nombre),
        h('span', { class: 'fed-acceso-texto' },
          h('strong', null, nombre),
          h('span', { class: 'sub' }, deFed.length.toLocaleString('es-ES') + ' competiciones · '
            + nPartidos.toLocaleString('es-ES') + ' partidos en ' + temp)),
        h('span', { class: 'enlace-ver' }, 'Ver ' + temp + ' ›'));
    }));
  const porTemporada = destacadosPorTemporada(dest, temp, diaMadrid());
  const ultimosPortada = porTemporada.ultimos.slice(0, 6);
  const proximosPortada = porTemporada.proximos.slice(0, 6);
  const semanaPortada = (ultimosPortada.length || proximosPortada.length)
    ? h('section', { class: 'esta-semana' },
      h('div', { class: 'tarjeta bloque-lista' },
        h('div', { class: 'fila-titulo u-pad-cab' },
          h('h2', { class: 'u-h2-sm' }, 'Últimos resultados'),
          enlace('/calendario', { class: 'enlace-ver' }, 'Ver calendario')),
        ultimosPortada.length ? ultimosPortada.map((m) => tarjetaResumenPartido(m, preds.get(Number(m.partido_id))))
          : h('p', { class: 'muted u-pad-vacio' }, 'Sin resultados recientes en esta temporada.')),
      h('div', { class: 'tarjeta bloque-lista' },
        h('div', { class: 'fila-titulo u-pad-cab' },
          h('h2', { class: 'u-h2-sm' }, 'Próxima jornada'),
          enlace('/proximos', { class: 'enlace-ver' }, 'Ver próximos')),
        proximosPortada.length ? proximosPortada.map((m) => tarjetaResumenPartido(m, preds.get(Number(m.partido_id))))
          : h('p', { class: 'muted u-pad-vacio' }, 'Sin próximos partidos publicados en esta temporada.')))
    : null;
  const todosGrupos = Array.isArray(cat.grupos) ? cat.grupos : [];
  const totalPartidos = todosGrupos.reduce((n, g) => n + Number(g.partidos_conocidos || 0), 0);
  const totalCompeticiones = todosGrupos.length;
  const totalFederaciones = Array.isArray(cat.federaciones) && cat.federaciones.length ? cat.federaciones.length : 2;
  const rangoTemporadas = temporadas.length > 1 ? temporadas[temporadas.length - 1] + ' \u2013 ' + temporadas[0] : (temporadas[0] || '\u2014');
  const hero = h('section', { class: 'hero hero-landing' },
    h('div', { class: 'hero-izq' },
      h('span', { class: 'etiqueta' }, 'F\u00fatbol federado \u00b7 Castilla y Le\u00f3n y Extremadura'),
      h('h1', null, 'Todo tu f\u00fatbol, ', h('span', { class: 'hero-acento' }, 'temporada a temporada')),
      h('p', { class: 'hero-desc' }, 'Resultados, clasificaciones, jornadas, actas y pron\u00f3sticos de Tercera Federaci\u00f3n al f\u00fatbol base. Busca tu equipo o competici\u00f3n y s\u00edguelo en un segundo.'),
      selectorTemporadaHero,
      h('div', { class: 'pastillas hero-pastillas' },
        enlace('/competiciones' + qs({ temp, div: 'tercera-federacion' }), { class: 'pastilla' }, 'Tercera Federaci\u00f3n'),
        enlace('/competiciones' + qs({ temp, ambito: 'regional' }), { class: 'pastilla' }, 'Regionales'),
        enlace('/competiciones' + qs({ temp, ambito: 'provincial' }), { class: 'pastilla' }, 'Provinciales'),
        enlace('/competiciones' + qs({ temp, cat: 'aficionados' }), { class: 'pastilla' }, 'Aficionados'))),
    h('aside', { class: 'hero-panel hero-panel-landing' },
      h('span', { class: 'etiqueta' }, 'Archivo completo'),
      h('h2', null, 'Todas las temporadas, competiciones y categor\u00edas'),
      h('div', { class: 'hero-datos' },
        h('div', { class: 'hero-dato' }, h('strong', null, temporadas.length), h('span', null, 'temporadas')),
        h('div', { class: 'hero-dato' }, h('strong', null, totalCompeticiones.toLocaleString('es-ES')), h('span', null, 'competiciones')),
        h('div', { class: 'hero-dato' }, h('strong', null, totalFederaciones), h('span', null, 'federaciones')),
        h('div', { class: 'hero-dato' }, h('strong', null, totalPartidos.toLocaleString('es-ES')), h('span', null, 'partidos publicados'))),
      h('p', { class: 'sub u-sub-hero' }, 'Temporadas disponibles: ' + rangoTemporadas),
      enlace('/competiciones', { class: 'boton hero-boton' }, 'Explorar competiciones')));

  let seguimiento = null;
  if (hayFav) {
    const tarjetas = [];
    for (const { guardado, ficha } of favoritosEquipos) {
      const e = (ficha && ficha.equipo) || {};
      tarjetas.push(h('article', { class: 'tarjeta tarjeta-seguimiento' },
        h('div', { class: 'seguimiento-cabecera' }, escudo(e.nombre_en_fuente || guardado.equipo || '', 'escudo-grande', ficha && ficha.escudo),
          h('div', { class: 'seguimiento-titulo' }, enlace('/equipo/' + (e.equipo_id || guardado.equipo_id), { class: 'seguimiento-nombre' }, e.nombre_en_fuente || guardado.equipo || 'Equipo'),
            h('span', { class: 'sub' }, [e.edicion, e.grupo].filter(Boolean).join(' · '))))));
    }
    for (const { guardado, comp } of favoritosCompeticiones) {
      tarjetas.push(h('article', { class: 'tarjeta tarjeta-seguimiento' },
        h('div', { class: 'seguimiento-cabecera' }, escudo((comp && comp.edicion) || 'C', 'escudo-grande'),
          h('div', { class: 'seguimiento-titulo' }, enlace('/competicion/' + (comp.grupo_id || guardado.grupo_id), { class: 'seguimiento-nombre' }, ((comp && comp.edicion) || guardado.edicion || 'Competición') + ' · ' + ((comp && comp.grupo) || guardado.grupo || '')),
            h('span', { class: 'sub' }, [comp && comp.temporada, comp && (comp.federacion_nombre || FED[comp.federacion])].filter(Boolean).join(' · '))))));
    }
    seguimiento = h('section', { class: 'tarjeta tarjeta-pad' },
      h('div', { class: 'fila-titulo' }, h('div', null, h('h2', null, 'Tu seguimiento'), h('p', { class: 'sub u-mt-4' }, 'Tus equipos y competiciones guardados')), enlace('/guardados', { class: 'boton-secundario' }, 'Gestionar guardados')),
      tarjetas.length ? h('div', { class: 'rejilla-tarjetas u-mt-12' }, tarjetas) : null);
  }

  cont.appendChild(h('div', { class: 'pila' }, hero, accesosFederaciones, semanaPortada, explorador, seguimiento));
}

async function vistaCompeticiones(cont, token, ruta) {
  cont.appendChild(cargando('Cargando competiciones…'));
  const cat = await cargaCatalogo();
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo('Competiciones — Fondo Popular');
  const params = ruta.params;
  const temporadas = Array.isArray(cat.temporadas) && cat.temporadas.length ? cat.temporadas : ['2026-27'];
  const tempPedida = params.get('temp') || '2026-27';
  const temp = temporadas.includes(tempPedida) ? tempPedida : temporadas[0];
  const fedPedida = params.get('fed') || '';
  const catPedida = params.get('cat') || '';
  const ambitoPedido = params.get('ambito') || '';
  const provPedida = params.get('prov') || '';
  const divPedida = params.get('div') || '';
  const compPedida = params.get('comp') || '';
  const grupoPedido = params.get('grupo') || '';
  const modPedida = params.get('mod') || '';
  const q = params.get('q') || '';

  const trae = groupsUniq(cat, temp, fedPedida, catPedida, ambitoPedido, provPedida, divPedida, compPedida, modPedida);
  const { fed, categoria, ambito, provincia, division, competicion, modalidad, trasComp } = trae;
  const descartadosComp = [];
  if (fedPedida && !fed) descartadosComp.push('la federación «' + fedPedida + '»');
  if (catPedida && !categoria) descartadosComp.push('la categoría «' + catPedida + '»');
  if (modPedida && !modalidad) descartadosComp.push('la modalidad «' + modPedida + '»');
  if (ambitoPedido && !ambito) descartadosComp.push('el ámbito «' + ambitoPedido + '»');
  if (provPedida && !provincia) descartadosComp.push('la provincia «' + provPedida + '»');
  if (divPedida && !division) descartadosComp.push('la división «' + divPedida + '»');
  if (compPedida && !competicion) descartadosComp.push('la competición «' + compPedida + '»');
  const avisoDescartadosComp = avisoFiltrosDescartados(descartadosComp, '/competiciones' + qs({ temp }));

  const contarGrupos = (lista) => {
    const mapa = new Map();
    for (const g of lista) mapa.set(g.grupo || '', (mapa.get(g.grupo || '') || 0) + 1);
    return [...mapa.entries()].filter(([v]) => v);
  };
  const opcionesGrupo = contarGrupos(trasComp);
  const grupo = opcionesGrupo.some(([v]) => v === grupoPedido) ? grupoPedido : '';
  const trasGrupo = grupo ? trasComp.filter((g) => (g.grupo || '') === grupo) : trasComp;

  const qNorm = normalizaFiltro(q);
  const tokensQ = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const resultados = trasGrupo.filter((g) => {
    if (!tokensQ.length) return true;
    const textoBase = normalizaFiltro([
      g.edicion, g.grupo, g.federacion_nombre, g.federacion, categoriaDe(g),
      ambitoDe(g), divisionDe(g), modalidadDe(g), (provinciasDe(g) || []).join(' '),
    ].filter(Boolean).join(' '));
    const alias = textoBase.replace(/\btercera division\b/g, 'tercera federacion').replace(/\btercera federacion\b/g, 'tercera division');
    const texto = textoBase + ' ' + alias;
    return tokensQ.every((t) => texto.includes(t));
  });

  function contar(lista, fn) {
    const mapa = new Map();
    for (const g of lista) {
      for (const valor of fn(g)) {
        if (valor === null || valor === undefined || valor === '') continue;
        mapa.set(valor, (mapa.get(valor) || 0) + 1);
      }
    }
    return [...mapa.entries()];
  }
  function opcionesSelect(opciones, etiqueta, orden) {
    return opciones
      .slice()
      .sort((a, b) => {
        if (orden) {
          const ia = orden.indexOf(a[0]);
          const ib = orden.indexOf(b[0]);
          if (ia !== -1 || ib !== -1) return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        }
        return String(a[0]).localeCompare(String(b[0]), 'es', { numeric: true });
      })
      .map(([valor, n]) => ({ valor: String(valor), etiqueta: etiqueta(valor) + ' (' + n + ')' }));
  }
  function traeDatos(gruposTemp) {
    const opcionesFed = contar(gruposTemp, (g) => [g.federacion]);
    const fedVal = opcionesFed.some(([v]) => v === fedPedida) ? fedPedida : '';
    const trasFed = gruposTemp.filter((g) => !fedVal || g.federacion === fedVal);
    const opcionesCat = contar(trasFed, (g) => [categoriaDe(g)]);
    const catVal = opcionesCat.some(([v]) => v === catPedida) ? catPedida : '';
    const trasCat = trasFed.filter((g) => !catVal || categoriaDe(g) === catVal);
    const opcionesAmb = contar(trasCat, (g) => [ambitoDe(g)]);
    const ambVal = opcionesAmb.some(([v]) => v === ambitoPedido) ? ambitoPedido : '';
    const trasAmb = trasCat.filter((g) => !ambVal || ambitoDe(g) === ambVal);
    const opcionesProv = contar(trasAmb, (g) => provinciasDe(g));
    const provVal = opcionesProv.some(([v]) => v === provPedida) ? provPedida : '';
    const trasProv = trasAmb.filter((g) => !provVal || provinciasDe(g).includes(provVal));
    const opcionesDiv = contar(trasProv, (g) => [divisionDe(g)]);
    const divVal = opcionesDiv.some(([v]) => v === divPedida) ? divPedida : '';
    const trasDiv = trasProv.filter((g) => !divVal || divisionDe(g) === divVal);
    const opcionesComp = contar(trasDiv, (g) => [g.edicion]);
    const compVal = opcionesComp.some(([v]) => v === compPedida) ? compPedida : '';
    const trasCompVal = trasDiv.filter((g) => !compVal || g.edicion === compVal);
    return {
      opcionesFed, fed: fedVal, trasFed,
      opcionesCat, categoria: catVal, trasCat,
      opcionesAmb, ambito: ambVal, trasAmb,
      opcionesProv, provincia: provVal, trasProv,
      opcionesDiv, division: divVal, trasDiv,
      opcionesComp, competicion: compVal, trasComp: trasCompVal,
    };
  }
  function groupsUniq(catalogo, temporada, fedPed, catPed, ambPed, provPed, divPed, compPed, modPed) {
    const gruposTemp = (catalogo.grupos || []).filter((g) => g.temporada === temporada);
    const opcionesFed = contar(gruposTemp, (g) => [g.federacion]);
    const fedVal = opcionesFed.some(([v]) => v === fedPed) ? fedPed : '';
    const trasFed = gruposTemp.filter((g) => !fedVal || g.federacion === fedVal);
    const opcionesCat = contar(trasFed, (g) => [categoriaDe(g)]);
    const catVal = opcionesCat.some(([v]) => v === catPed) ? catPed : '';
    const trasCat = trasFed.filter((g) => !catVal || categoriaDe(g) === catVal);
    const opcionesMod = contar(trasCat, (g) => [modalidadDe(g)]);
    const modVal = opcionesMod.some(([v]) => v === modPed) ? modPed : '';
    const trasMod = trasCat.filter((g) => !modVal || modalidadDe(g) === modVal);
    const opcionesAmb = contar(trasMod, (g) => [ambitoDe(g)]);
    const ambVal = opcionesAmb.some(([v]) => v === ambPed) ? ambPed : '';
    const trasAmb = trasMod.filter((g) => !ambVal || ambitoDe(g) === ambVal);
    const opcionesProv = contar(trasAmb, (g) => provinciasDe(g));
    const provVal = opcionesProv.some(([v]) => v === provPed) ? provPed : '';
    const trasProv = trasAmb.filter((g) => !provVal || provinciasDe(g).includes(provVal));
    const opcionesDiv = contar(trasProv, (g) => [divisionDe(g)]);
    const divVal = opcionesDiv.some(([v]) => v === divPed) ? divPed : '';
    const trasDiv = trasProv.filter((g) => !divVal || divisionDe(g) === divVal);
    const opcionesComp = contar(trasDiv, (g) => [g.edicion]);
    const compVal = opcionesComp.some(([v]) => v === compPed) ? compPed : '';
    const trasCompVal = trasDiv.filter((g) => !compVal || g.edicion === compVal);
    return {
      gruposTemp, opcionesFed, fed: fedVal, trasFed,
      opcionesCat, categoria: catVal, trasCat,
      opcionesMod, modalidad: modVal, trasMod,
      opcionesAmb, ambito: ambVal, trasAmb,
      opcionesProv, provincia: provVal, trasProv,
      opcionesDiv, division: divVal, trasDiv,
      opcionesComp, competicion: compVal, trasComp: trasCompVal,
    };
  }

  const estado = { temp, fed, cat: categoria, mod: modalidad, ambito, prov: provincia, div: division, comp: competicion, grupo, q };
  const ir = (cambios) => {
    const s = { ...estado, ...cambios };
    navega('/competiciones' + qs({
      temp: s.temp, fed: s.fed, cat: s.cat, mod: s.mod, ambito: s.ambito, prov: s.prov,
      div: s.div, comp: s.comp, grupo: s.grupo, q: s.q,
    }));
  };

  const ordenCats = ['aficionados', 'juvenil', 'cadete', 'infantil', 'alevin', 'benjamin', 'prebenjamin', 'femenina', 'veteranos', 'otros'];
  const selecciona = (nombre, valor, opciones, etiquetaVacia, onchange) => {
    const sel = h('select', {
      name: nombre, 'aria-label': etiquetaVacia.replace(/^(Todas|Todos)\s+(las|los|la|el)?\s*/i, '') || etiquetaVacia,
      onchange: (ev) => onchange(ev.target.value),
    },
    h('option', { value: '' }, etiquetaVacia),
    opciones.map((o) => h('option', { value: o.valor, selected: o.valor === valor }, o.etiqueta)));
    return sel;
  };

  const selFed = selecciona('fed', fed,
    opcionesSelect(trae.opcionesFed, (v) => FED[v] || v), 'Todas las federaciones',
    (v) => ir({ fed: v, cat: '', mod: '', ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selTemp = h('select', {
    name: 'temp', 'aria-label': 'Temporada',
    onchange: (ev) => ir({ temp: ev.target.value, cat: '', mod: '', ambito: '', prov: '', div: '', comp: '', grupo: '' }),
  }, temporadas.map((t) => h('option', { value: t, selected: t === temp }, t)));
  const selCat = selecciona('cat', categoria,
    opcionesSelect(trae.opcionesCat, (v) => textoCategoria(v), ordenCats),
    'Todas las categorías', (v) => ir({ cat: v, ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selMod = selecciona('mod', modalidad,
    opcionesSelect(trae.opcionesMod, (v) => ETIQUETAS_MODALIDAD[v] || v, ['futbol11', 'sala', 'futbol8', 'futbol7', 'desconocida']),
    'Todas las modalidades', (v) => ir({ mod: v, ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selAmb = selecciona('ambito', ambito,
    opcionesSelect(trae.opcionesAmb, (v) => etiquetaAmbito(v), ['nacional', 'regional', 'provincial', 'copa', 'ascenso', 'otros']),
    'Todos los ámbitos', (v) => ir({ ambito: v, prov: '', div: '', comp: '', grupo: '' }));
  const selProv = trae.opcionesProv.length ? selecciona('prov', provincia,
    opcionesSelect(trae.opcionesProv, (v) => v), 'Todas las provincias',
    (v) => ir({ prov: v, div: '', comp: '', grupo: '' })) : null;
  const selDiv = trae.opcionesDiv.length ? selecciona('div', division,
    opcionesSelect(trae.opcionesDiv, (v) => etiquetaDivision(v),
      ['primera-federacion', 'segunda-federacion', 'tercera-federacion', 'division-honor', 'liga-nacional', 'autonomica', 'preferente', 'primera', 'segunda', 'tercera', 'cuarta', 'otras']),
    'Todas las divisiones', (v) => ir({ div: v, comp: '', grupo: '' })) : null;
  const selComp = trae.opcionesComp.length ? selecciona('comp', competicion,
    opcionesSelect(trae.opcionesComp, (v) => v), 'Todas las competiciones',
    (v) => ir({ comp: v, grupo: '' })) : null;
  const selGrupo = opcionesGrupo.length > 1 ? selecciona('grupo', grupo,
    opcionesSelect(opcionesGrupo, (v) => v), 'Todos los grupos',
    (v) => ir({ grupo: v })) : null;

  const inputQ = h('input', {
    type: 'search', name: 'q', value: q,
    placeholder: 'Nombre de la competición o del grupo…', 'aria-label': 'Buscar competición o grupo',
  });
  const pasos = [];
  const anadePaso = (label, control) => {
    if (!control) return;
    pasos.push(h('div', { class: 'filtros-paso' },
      h('span', { class: 'paso-num' }, String(pasos.length + 1)),
      h('div', { class: 'campo' }, h('label', null, label), control)));
  };
  anadePaso('Federación', selFed);
  anadePaso('Temporada', selTemp);
  anadePaso('Categoría', selCat);
  anadePaso('Modalidad', selMod);
  anadePaso('Ámbito', selAmb);
  anadePaso('Provincia', selProv);
  anadePaso('División', selDiv);
  anadePaso('Competición', selComp);
  anadePaso('Grupo', selGrupo);
  const form = h('form', {
    class: 'tarjeta tarjeta-pad filtros-jerarquicos',
    onsubmit: (ev) => { ev.preventDefault(); ir({ q: inputQ.value.trim() }); },
  }, ...pasos,
  h('div', { class: 'filtros-paso filtros-buscar' }, h('div', { class: 'campo' }, h('label', null, 'Buscar'), inputQ), h('button', { type: 'submit', class: 'boton' }, 'Buscar')));

  const filtrosActivos = [fed ? FED[fed] : '', categoria ? textoCategoria(categoria) : '', modalidad ? (ETIQUETAS_MODALIDAD[modalidad] || modalidad) : '', ambito ? etiquetaAmbito(ambito) : '',
    provincia, division ? etiquetaDivision(division) : '', competicion, grupo, q].filter(Boolean);
  const PorPagina = 30;
  const total = resultados.length;
  const paginas = Math.max(1, Math.ceil(total / PorPagina));
  const paginaPedida = Math.max(1, Number(params.get('pagina') || 1) || 1);
  const pagina = Math.min(paginaPedida, paginas);
  const visibles = resultados.slice((pagina - 1) * PorPagina, pagina * PorPagina);
  const paginacion = h('div', { class: 'pastillas u-center-mt6' },
    pagina > 1 ? enlace('/competiciones' + qs({ temp, fed, cat: categoria, ambito, prov: provincia, div: division, comp: competicion, mod: modalidad, grupo, q, pagina: pagina - 1 }), { class: 'boton-secundario' }, '‹ Anterior') : null,
    h('span', { class: 'sub u-self-center' }, 'Página ' + pagina + ' de ' + paginas),
    pagina < paginas ? enlace('/competiciones' + qs({ temp, fed, cat: categoria, ambito, prov: provincia, div: division, comp: competicion, mod: modalidad, grupo, q, pagina: pagina + 1 }), { class: 'boton-secundario' }, 'Siguiente ›') : null);
  const accesosRapidos = h('div', { class: 'pastillas' },
    h('span', { class: 'etiqueta u-self-center-mr4' }, 'Accesos rápidos'),
    enlace('/competiciones' + qs({ temp, cat: 'aficionados', ambito: 'nacional' }), { class: 'pastilla' }, 'Ligas nacionales'),
    enlace('/competiciones' + qs({ temp, cat: 'aficionados', ambito: 'nacional', div: 'tercera-federacion' }), { class: 'pastilla' }, 'Tercera Federación'),
    enlace('/competiciones' + qs({ temp, cat: 'aficionados', ambito: 'regional' }), { class: 'pastilla' }, 'Regionales'),
    enlace('/competiciones' + qs({ temp, cat: 'aficionados', ambito: 'provincial' }), { class: 'pastilla' }, 'Provinciales'));

  const chipsDefinicion = [
    ['fed', fed ? FED[fed] || fed : ''], ['cat', categoria ? textoCategoria(categoria) : ''],
    ['mod', modalidad ? (ETIQUETAS_MODALIDAD[modalidad] || modalidad) : ''],
    ['ambito', ambito ? etiquetaAmbito(ambito) : ''], ['prov', provincia],
    ['div', division ? etiquetaDivision(division) : ''], ['comp', competicion], ['grupo', grupo], ['q', q],
  ].filter(([, texto]) => texto);
  const chipsFiltros = chipsDefinicion.length
    ? h('div', { class: 'pastillas chips-filtros', 'aria-label': 'Filtros activos' },
      h('span', { class: 'etiqueta u-self-center' }, 'Activos'),
      chipsDefinicion.map(([clave, texto]) => enlace(
        '/competiciones' + qs({ ...estado, [clave]: '' }),
        { class: 'pastilla activa', 'aria-label': 'Quitar filtro ' + texto, title: 'Quitar filtro' }, texto + ' ×')))
    : null;
  const botonFiltrosMovil = h('button', {
    type: 'button', class: 'boton-secundario boton-filtros-movil', 'aria-expanded': 'false', 'aria-controls': 'filtros-comp',
    onclick: (ev) => {
      const abierto = form.classList.toggle('abierto');
      ev.currentTarget.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      ev.currentTarget.textContent = abierto ? 'Ocultar filtros' : 'Filtros' + (chipsDefinicion.length ? ' (' + chipsDefinicion.length + ')' : '');
    },
  }, 'Filtros' + (chipsDefinicion.length ? ' (' + chipsDefinicion.length + ')' : ''));
  form.setAttribute('id', 'filtros-comp');

  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Competiciones')),
    h('div', { class: 'fila-titulo' },
      h('div', null, h('h1', null, 'Competiciones'),
        h('p', { class: 'sub u-mt-4' }, total.toLocaleString('es-ES') + ' grupos' + (filtrosActivos.length ? ' · ' + filtrosActivos.join(' · ') : '') + ' · ' + temp)),
      filtrosActivos.length ? enlace('/competiciones' + qs({ temp }), { class: 'boton-fantasma' }, 'Limpiar filtros') : null),
    accesosRapidos,
    chipsFiltros,
    avisoDescartadosComp,
    botonFiltrosMovil,
    h('div', { class: 'comp-layout' },
      h('aside', { class: 'comp-lateral', 'aria-label': 'Filtros de competiciones' }, form),
      h('div', { class: 'comp-resultados' },
        resultados.length ? seccionesCompeticiones(visibles) :
          aviso('No hay competiciones con estos filtros. Prueba a ampliar la categoría, el ámbito o la provincia.', 'info'),
        paginas > 1 ? paginacion : null))));
}

async function vistaCompeticion(cont, token, ruta) {
  cont.appendChild(cargando('Cargando competición…'));
  const id = ruta.id;
  const tab = ruta.tab;
  const forma = 5;
  const [cat, cabecera, comp, preds, aux] = await Promise.all([
    cargaCatalogo().catch(() => ({ grupos: [] })),
    apiGet('/competiciones/' + id).catch(() => null),
    apiGet('/publico/competicion/' + id),
    cargaPredicciones().catch(() => new Map()),
    cargaEquipos(id),
  ]);
  if (token !== tokenRender) return;
  const gCat = (cat.grupos || []).find((g) => Number(g.grupo_id) === id) || null;
  const cab = cabecera || {};
  const base = { ...(gCat || {}), ...cab };
  const edicion = nombreBonito(comp.edicion || base.edicion || 'Competición');
  const grupoNombre = nombreBonito(comp.grupo || base.grupo || '');
  ponTitulo(edicion + (grupoNombre ? ' · ' + grupoNombre : '') + ' — Fondo Popular');
  const fed = comp.federacion || base.federacion || '';
  const fedNombre = comp.federacion_nombre || base.federacion_nombre || FED[fed] || fed;
  const temporada = comp.temporada || base.temporada || '2026-27';
  const jornadas = Number(base.jornadas_previstas || 0) || 0;
  const jornadaActual = Number(comp.jornada_actual || cab.jornada_actual || base.complete_through_matchday || base.jornada_actual || 1) || 1;
  const completaHasta = comp.complete_through_matchday ?? base.complete_through_matchday ?? null;
  const jSel = ruta.jornada || jornadaActual;
  let jornadaDatos = null;
  let errorJornada = null;
  let jornadaSiguiente = null;
  try { jornadaDatos = await apiGet('/publico/jornada/' + id + '/' + jSel); } catch (e) { errorJornada = e; }
  if (token !== tokenRender) return;
  if (jornadaDatos && !(jornadaDatos.partidos || []).some((p) => p.goles_local === null || p.goles_local === undefined)) {
    try { jornadaSiguiente = await apiGet('/publico/jornada/' + id + '/' + (jSel + 1)); } catch { jornadaSiguiente = null; }
    if (token !== tokenRender) return;
  }
  let stats = null;
  if (tab === 'estadisticas') {
    try { stats = await apiGet('/estadisticas/competicion/' + id); } catch (e) { stats = { error: e }; }
    if (token !== tokenRender) return;
  }
  let simMap = null;
  if (tab === 'final') {
    try { simMap = await cargaSimulacion(); } catch { simMap = new Map(); }
    if (token !== tokenRender) return;
  }
  const tabla = Array.isArray(comp.tabla) ? comp.tabla : [];
  const equipos = aux.porNombre;
  const eqPorId = aux.porId;
  const oficial = aux.oficial || {};
  const eqDe = (nombre) => equipos.get(normaliza(nombre)) || null;
  const formas = new Map();
  if (tab === 'clasificacion') {
    const nombres = new Set();
    for (const f of tabla) if (f.equipo) nombres.add(normaliza(f.equipo));
    for (const lista of Object.values(oficial)) for (const f of lista) if (f.equipo) nombres.add(normaliza(f.equipo));
    for (const k of equipos.keys()) nombres.add(k);
    const restantes = new Set(nombres);
    const conteo = new Map();
    const loteResultados = new Map();
    const cargaForma = async (n) => {
      for (let intento = 0; intento < 4; intento += 1) {
        try { return await apiGet('/publico/jornada/' + id + '/' + n); }
        catch (e) { if (intento < 3) await new Promise((r) => setTimeout(r, 350 * (intento + 1))); else return null; }
      }
      return null;
    };
    const anota = (d) => {
      for (const p of d.partidos || []) {
        if (p.goles_local === null || p.goles_local === undefined || p.goles_visitante === null || p.goles_visitante === undefined) continue;
        for (const nombre of [p.local, p.visitante]) {
          const k = normaliza(nombre);
          const n = (conteo.get(k) || 0) + 1;
          conteo.set(k, n);
          if (n >= forma) restantes.delete(k);
        }
      }
    };
    for (let base = jSel; base >= Math.max(1, jSel - 14) && restantes.size > 0; base -= 3) {
      const nums = [];
      for (let n = base; n >= Math.max(1, base - 2); n -= 1) nums.push(n);
      const lote = await Promise.all(nums.map(async (n) => ({ n, d: await cargaForma(n) })));
      if (token !== tokenRender) return;
      for (const { n, d } of lote) {
        if (!d) continue;
        loteResultados.set(n, d);
        anota(d);
      }
      if (restantes.size > 0) await new Promise((r) => setTimeout(r, 50));
    }
    for (const item of [...loteResultados.entries()].sort((a, b) => a[0] - b[0])) {
      const [n, d] = item;
      for (const p of d.partidos || []) {
        if (p.goles_local === null || p.goles_local === undefined || p.goles_visitante === null || p.goles_visitante === undefined) continue;
        const gl = Number(p.goles_local), gv = Number(p.goles_visitante);
        const kl = normaliza(p.local), kv = normaliza(p.visitante);
        const local = formas.get(kl) || [];
        const visit = formas.get(kv) || [];
        const title = 'J' + n + ' \u00b7 ' + p.local + ' ' + gl + '-' + gv + ' ' + p.visitante;
        local.push({ r: gl > gv ? 'V' : gl === gv ? 'E' : 'D', title });
        visit.push({ r: gv > gl ? 'V' : gv === gl ? 'E' : 'D', title });
        formas.set(kl, local.slice(-forma));
        formas.set(kv, visit.slice(-forma));
      }
    }
  }
  vacia(cont);

  const guardada = estaGuardado('competiciones', id);
  const botonGuardar = h('button', {
    type: 'button', class: 'boton-secundario',
    onclick: () => {
      const nuevo = toggleGuardado('competiciones', { grupo_id: id, edicion, grupo: grupoNombre, federacion: fed, temporada });
      botonGuardar.textContent = nuevo ? '★ Guardada' : '☆ Guardar competición';
    },
  }, guardada ? '★ Guardada' : '☆ Guardar competición');

  const tabLink = (k, texto) => enlace('/competicion/' + id + qs({
    tab: k, jornada: k === 'jornada' || k === 'clasificacion' ? jSel : null,
    
  }), { class: 'pestana' + (tab === k ? ' activa' : ''), 'aria-current': tab === k ? 'page' : null }, texto);
  const tabs = h('nav', { class: 'pestanas', 'aria-label': 'Secciones' },
    tabLink('clasificacion', 'Clasificación'),
    tabLink('jornada', 'Jornada'),
    tabLink('estadisticas', 'Estadísticas'),
    tabLink('final', 'Clasificación final'));

  const coberturaDistinta = completaHasta && Number(completaHasta) !== Number(jornadaActual);
  const progreso = h('div', { class: 'comp-progreso' },
    h('progress', { max: String(Math.max(jornadas, jornadaActual, completaHasta || 0, 1)), value: String(jornadaActual || 0) }),
    h('div', { class: 'comp-progreso-texto' },
      h('span', null, base.fecha_inicio ? fechaCorta(base.fecha_inicio) : ''),
      h('span', { class: 'u-jor-txt' }, 'Jornada ' + jornadaActual + (jornadas ? ' de ' + jornadas : '')
        + (coberturaDistinta ? ' · cobertura verificada hasta J' + completaHasta : '')),
      h('span', null, base.fecha_fin ? fechaCorta(base.fecha_fin) : '')));

  const cabeceraCard = h('section', { class: 'tarjeta cabecera-comp' },
    migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed, temp: temporada }), null, fedNombre), h('span', { 'aria-current': 'page' }, edicion + ' · ' + grupoNombre)),
    h('div', { class: 'comp-titulo' },
      escudo(edicion, 'escudo-grande'),
      h('div', { class: 'comp-titulo-texto' },
        h('h1', null, edicion + ' · ' + grupoNombre),
        h('span', { class: 'comp-meta' }, [textoCategoria(comp.categoria || base.categoria), etiquetaAmbito(ambitoDe(base)), etiquetaDivision(base.division), temporada, fedNombre].filter(Boolean).join(' · '))),
      botonGuardar),
    progreso, tabs);

  const nombreEquipo = (nombre) => {
    const eq = eqDe(nombre);
    return eq ? enlace('/equipo/' + eq.equipo_id, { class: 'equipo-nombre' }, nombre) : h('span', null, nombre);
  };
  const filaPartido = (p) => {
    const conRes = p.goles_local !== null && p.goles_local !== undefined && p.goles_visitante !== null && p.goles_visitante !== undefined;
    const tieneActa = p.calidad_acta && p.calidad_acta !== 'unavailable';
    const pred = preds.get(Number(p.partido_id));
    const eqL = eqDe(p.local);
    const eqV = eqDe(p.visitante);
    const contenido = [
      h('div', { class: 'equipo-jornada' }, escudo(p.local, '', eqL), nombreEquipo(p.local), conRes ? h('span', { class: 'marcador' }, String(p.goles_local)) : null),
      h('div', { class: 'equipo-jornada' }, escudo(p.visitante, '', eqV), nombreEquipo(p.visitante), conRes ? h('span', { class: 'marcador' }, String(p.goles_visitante)) : null),
      h('div', { class: 'jornada-pie' },
        h('span', null, fechaCorta(p.fecha) + (horaValida(p.hora) ? ' · ' + horaValida(p.hora) : '')),
        p.partido_id && (tieneActa || pred)
          ? enlace('/partido/' + p.partido_id, { class: 'enlace-ver' }, tieneActa ? 'Ver acta' : 'Ver partido')
          : h('span', null)),
      prediccionMini(pred),
    ];
    return h('div', { class: 'partido-jornada' }, contenido);
  };

  const sidebarJornada = h('aside', { class: 'tarjeta' },
    h('div', { class: 'jornada-cabecera' },
      h('h2', null, 'Jornada ' + jSel),
      h('div', { class: 'jornada-nav' },
        jSel > 1 ? enlace('/competicion/' + id + qs({ tab: tab === 'clasificacion' ? null : tab, jornada: jSel - 1,  }), { 'aria-label': 'Jornada anterior' }, '‹') : h('span', { 'aria-hidden': 'true' }, '‹'),
        (jornadas ? jSel < jornadas : true) ? enlace('/competicion/' + id + qs({ tab: tab === 'clasificacion' ? null : tab, jornada: jSel + 1 }), { 'aria-label': 'Jornada siguiente' }, '›') : h('span', { 'aria-hidden': 'true' }, '›'))),
    errorJornada ? h('div', { class: 'tarjeta-pad' }, aviso('No se pudo cargar esta jornada.', 'error')) :
      (jornadaDatos && (jornadaDatos.partidos || []).length ? jornadaDatos.partidos.map(filaPartido) :
        h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'No hay partidos publicados para esta jornada.'))));

  const hoyComp = diaMadrid();
  const esFuturoComp = (p) => fechaIsoCorta(p.fecha || '') >= hoyComp;
  const ultimoRes = (jornadaDatos && jornadaDatos.partidos || []).filter((p) => p.goles_local !== null && p.goles_local !== undefined).slice(-1)[0];
  const proximo = (jornadaDatos && jornadaDatos.partidos || []).find((p) => (p.goles_local === null || p.goles_local === undefined) && esFuturoComp(p))
    || (jornadaSiguiente && (jornadaSiguiente.partidos || []).find(esFuturoComp)) || null;
  const resumen = h('div', { class: 'resumen-cards' },
    h('div', { class: 'tarjeta resumen-card' },
      h('span', { class: 'etiqueta' }, 'Último resultado'),
      ultimoRes ? h('strong', null, ultimoRes.local + ' ' + ultimoRes.goles_local + ' - ' + ultimoRes.goles_visitante + ' ' + ultimoRes.visitante) : h('span', { class: 'muted' }, 'Sin resultados en esta jornada'),
      ultimoRes ? h('span', { class: 'sub' }, fechaCorta(ultimoRes.fecha) + (horaValida(ultimoRes.hora) ? ' · ' + horaValida(ultimoRes.hora) : '') + ' · J' + jSel) : null),
    h('div', { class: 'tarjeta resumen-card' },
      h('span', { class: 'etiqueta' }, 'Próximo partido'),
      proximo ? h('strong', null, proximo.local + ' — ' + proximo.visitante) : h('span', { class: 'muted' }, 'Sin próximo partido en esta jornada'),
      proximo ? h('span', { class: 'sub' }, fechaCorta(proximo.fecha) + (horaValida(proximo.hora) ? ' · ' + horaValida(proximo.hora) : ' · hora sin confirmar') + ' · J' + (proximo.jornada || (jornadaSiguiente ? jSel + 1 : jSel))) : null));

  const oficialJornada = oficial[String(jSel)] || null;
  const usandoOficial = Array.isArray(oficialJornada) && oficialJornada.length > 0;
  const tablaActual = !usandoOficial && Number(jSel) === Number(jornadaActual);
  const filasTabla = usandoOficial
    ? oficialJornada.map((f) => ({
        ...f,
        equipo_id: f.equipo_id,
        ajuste: f.puntos !== null && f.puntos !== undefined && f.ganados !== null && f.ganados !== undefined && f.empatados !== null && f.empatados !== undefined
          ? Number(f.puntos) - (3 * Number(f.ganados) + Number(f.empatados)) : null,
      }))
    : (tablaActual ? tabla.map((f) => ({ ...f, equipo_id: eqDe(f.equipo)?.equipo_id || null, ajuste: null })) : []);
  const cabeceraTabla = h('div', { class: 'tarjeta-cabecera' },
    h('h2', null, usandoOficial ? 'Clasificación oficial' : 'Clasificación'));
  const golesReconstruidos = usandoOficial && oficialJornada.some((f) => f.goles_reconstruidos);
  const notaClasificacion = usandoOficial
    ? 'Clasificación oficial publicada por la federación' + (jSel ? ' para la jornada ' + jSel : '')
      + (golesReconstruidos ? '. Los goles mostrados se reconstruyen desde los resultados porque la tabla oficial no los publica.' : '.')
    : (tablaActual ? 'Clasificación reconstruida con los resultados publicados; no es la oficial.'
      + (coberturaDistinta ? ' Cobertura verificada hasta la jornada ' + completaHasta + '; hay resultados publicados hasta la jornada ' + jornadaActual + '.' : '')
      : 'No hay clasificación publicada para la jornada ' + jSel + '.');
  const tablaCard = h('section', { class: 'tarjeta' },
    cabeceraTabla,
    h('p', { class: 'sub u-nota-pad' }, notaClasificacion),
    h('div', { class: 'tabla-scroll' },
      h('table', { class: 'tabla' },
        h('caption', null, 'Clasificación de ' + edicion + ' · ' + grupoNombre
          + (usandoOficial ? ' · jornada ' + jSel : (tablaActual ? ' · hasta la jornada ' + jornadaActual : ' · sin clasificación publicada para la jornada ' + jSel))),
        h('thead', null, h('tr', null,
          h('th', { scope: 'col' }, '#'), h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
          h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'G-E-P'), h('th', { scope: 'col' }, 'Goles'),
          h('th', { scope: 'col', class: 'eq' }, 'Forma'), h('th', { scope: 'col' }, 'Pts'))),
        h('tbody', null, filasTabla.map((f) => {
          const eq = eqDe(f.equipo) || (f.equipo_id
            ? { equipo_id: f.equipo_id, club_id: f.club_id, tiene_escudo: f.tiene_escudo } : null);
          const nombre = f.equipo_id
            ? enlace('/equipo/' + f.equipo_id, { class: 'equipo-nombre' }, f.equipo)
            : nombreEquipo(f.equipo);
          const puntos = h('td', { class: 'pts' }, f.puntos ?? '—');
          if (f.ajuste !== null && f.ajuste < 0) {
            puntos.appendChild(h('span', { class: 'ajuste-puntos', title: 'Puntos restados respecto a victorias y empates' }, ' −' + Math.abs(f.ajuste) + ' pts'));
          }
          if (Number(f.sancion) > 0) {
            puntos.appendChild(h('span', { class: 'ajuste-puntos', title: 'Sanción' }, ' · Sanción ' + f.sancion));
          }
          return h('tr', null,
            h('td', null, f.posicion),
            h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(f.equipo, '', eq), nombre)),
            h('td', null, f.jugados ?? '—'),
            h('td', null, [f.ganados ?? '—', f.empatados ?? '—', f.perdidos ?? '—'].join('-')),
            h('td', null, ((Number(f.ganados) > 0 || Number(f.perdidos) > 0) && Number(f.goles_favor) === 0 && Number(f.goles_contra) === 0) ? '—:—' : ((f.goles_favor ?? '—') + ':' + (f.goles_contra ?? '—'))),
            h('td', { class: 'eq' }, h('span', { class: 'forma' }, (formas.get(normaliza(f.equipo)) || []).map(chipForma))),
            puntos);
        })))));

  const lado = (contenido) => h('div', { class: 'comp-columnas' }, contenido);

  let cuerpo;
  if (tab === 'clasificacion') {
    cuerpo = lado([tablaCard, sidebarJornada]);
  } else if (tab === 'jornada') {
    const picker = h('div', { class: 'tarjeta tarjeta-pad u-flex-wrap' },
      h('label', { class: 'etiqueta', for: 'sel-jornada' }, 'Jornada'),
      h('select', {
        id: 'sel-jornada', class: 'u-sel-jornada',
        onchange: (ev) => navega('/competicion/' + id + qs({ tab: 'jornada', jornada: ev.target.value })),
      }, Array.from({ length: Math.max(1, jornadas || jSel) }, (_, i) => i + 1).map((n) =>
        h('option', { value: n, selected: n === jSel }, 'Jornada ' + n))),
      h('span', { class: 'sub' }, jornadaDatos ? (jornadaDatos.partidos || []).length + ' partidos publicados' : ''),
      enlace('/competicion/' + id, { class: 'boton-secundario u-ml-auto' }, 'Ver clasificación'));
    const lista = jornadaDatos && (jornadaDatos.partidos || []).length ?
      h('section', { class: 'tarjeta' }, (jornadaDatos.partidos || []).map(filaPartido)) :
      h('section', { class: 'tarjeta tarjeta-pad' }, h('p', { class: 'muted' }, 'No hay partidos publicados para esta jornada.'));
    cuerpo = h('div', { class: 'pila' }, picker, lista);
  } else if (tab === 'estadisticas') {
    if (!stats || stats.error) {
      cuerpo = aviso('No se pudieron cargar las estadísticas de esta competición.', 'error');
    } else {
      const r = stats.resumen || {};
      const resumenStats = h('div', { class: 'dato-rejilla' },
        [['Partidos', r.partidos], ['Con resultado', r.con_resultado], ['Goles', r.goles], ['Media por partido', r.con_resultado ? (r.goles / r.con_resultado).toFixed(2).replace('.', ',') : '—'], ['Victorias locales', r.local], ['Empates', r.empate], ['Victorias visitantes', r.visitante], ['Actas correctas', r.actas_correctas]]
          .map(([k, v]) => h('div', { class: 'dato' }, h('strong', null, v ?? '—'), h('span', null, k))));
      const tramos = (stats.eventos && stats.eventos.tramos) || [];
      const maxT = Math.max(1, ...tramos.map((t) => Number(t.goles) || 0));
      const etiquetasTramo = { 0: '1-15', 1: '16-30', 2: '31-45', 3: '46-60', 4: '61-75', 5: '76-90', 6: '90+', 99: 'Sin minuto' };
      const grafica = h('div', { class: 'barra-tramo' }, tramos.map((t) =>
        h('div', { class: 'barra-tramo-item' },
          h('span', { class: 'barra-tramo-num' }, t.goles),
          h('div', { class: 'barra-tramo-valor ' + claseAlturaBarra(t.goles, maxT) }),
          h('span', { class: 'barra-tramo-lab' }, etiquetasTramo[t.orden] ?? t.orden))));
      const tarjetas = (stats.eventos && stats.eventos.tarjetas) || [];
      const goleadores = stats.goleadores || [];
      cuerpo = h('div', { class: 'pila' },
        h('section', { class: 'tarjeta tarjeta-pad' },
          h('div', { class: 'fila-titulo' }, h('h2', null, 'Resumen')),
          h('div', { class: 'u-mt-12' }, resumenStats)),
        h('div', { class: 'rejilla-2' },
          h('section', { class: 'tarjeta tarjeta-pad' },
            h('h2', null, 'Goles por tramo'),
            tramos.length ? grafica : h('p', { class: 'muted u-mt-8' }, 'Sin datos de goles por tramo.')),
          h('section', { class: 'tarjeta' },
            h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Goleadores')),
            goleadores.length ? h('div', { class: 'tabla-scroll' }, h('table', { class: 'tabla' },
              h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Jugador'), h('th', { scope: 'col', class: 'eq' }, 'Equipo'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col' }, 'PJ'))),
              h('tbody', null, goleadores.slice(0, 12).map((j) => h('tr', null,
                h('td', { class: 'eq' }, enlace('/jugador/' + j.persona_id, null, j.nombre)),
                h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(j.equipo || '', '', { club_id: j.club_id, tiene_escudo: j.tiene_escudo }), h('span', null, j.equipo || '—'))),
                h('td', { class: 'pts' }, j.goles),
                h('td', null, j.partidos ?? '—')))))) :
              h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Sin goleadores publicados.')))),
        tarjetas.length ? h('section', { class: 'tarjeta' },
          h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Tarjetas por equipo')),
          h('div', { class: 'tabla-scroll' }, h('table', { class: 'tabla' },
            h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Equipo'), h('th', { scope: 'col' }, 'Amarillas'), h('th', { scope: 'col' }, 'Rojas'))),
            h('tbody', null, tarjetas.map((t) => h('tr', null, h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(t.equipo || '', '', eqPorId.get(Number(t.equipo_id))), eqPorId.get(Number(t.equipo_id)) ? enlace('/equipo/' + t.equipo_id, null, t.equipo) : h('span', null, t.equipo))), h('td', null, t.amarillas), h('td', null, t.rojas))))))) : null);
    }
  } else if (tab === 'final') {
    const filasSim = (simMap && simMap.get(id)) || [];
    if (!filasSim.length) {
      cuerpo = aviso('Todavía no hay una clasificación final estimada publicada para este grupo.', 'info');
    } else {
      const filas = filasSim.slice().sort((a, b) => a.posicion_esperada - b.posicion_esperada);
      cuerpo = h('section', { class: 'tarjeta' },
        h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Clasificación final estimada')),
        h('div', { class: 'tabla-scroll' },
          h('table', { class: 'tabla' },
            h('thead', null,
              h('tr', null,
                h('th', { scope: 'col' }, 'Pos. esperada'),
                h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
                h('th', { scope: 'col' }, 'Puntos medios'),
                h('th', { scope: 'col' }, 'Prob. 1º'),
                h('th', { scope: 'col' }, 'Puesto más probable'))),
            h('tbody', null, filas.map((f) => {
              const probs = Array.isArray(f.prob_posiciones) ? f.prob_posiciones.map(Number) : [];
              const maxI = probs.reduce((me, v, i) => (v > me.v ? { i, v } : me), { i: -1, v: -1 }).i;
              const eq = eqPorId.get(Number(f.equipo_id));
              return h('tr', null,
                h('td', null, Number(f.posicion_esperada).toFixed(2).replace('.', ',')),
                h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(f.equipo, '', eq), eq ? enlace('/equipo/' + f.equipo_id, null, f.equipo) : h('span', null, f.equipo))),
                h('td', { class: 'pts' }, Number(f.puntos_medios).toFixed(1).replace('.', ',')),
                h('td', null, probs.length ? pct(probs[0], 1) : '—'),
                h('td', null, maxI >= 0 ? (maxI + 1) + 'º (' + pct(probs[maxI], 1) + ')' : '—'));
            })))));
    }
  }

  cont.appendChild(h('div', { class: 'pila' }, cabeceraCard, resumen, cuerpo));
}

function pintaMatriz(pred) {
  const matriz = normalizaMatriz(pred && pred.matriz);
  if (!matriz || !matriz.length) return null;
  const marcador = String(pred.marcador_probable || '');
  const mProb = /^(\d+)-(\d+)$/.exec(marcador);
  const iProb = mProb ? Number(mProb[1]) : -1;
  const jProb = mProb ? Number(mProb[2]) : -1;
  let maxV = -1; let iMax = 0; let jMax = 0;
  for (let i = 0; i < matriz.length; i += 1) {
    for (let j = 0; j < (matriz[i] || []).length; j += 1) {
      const v = Number(matriz[i][j]);
      if (Number.isFinite(v) && v > maxV) { maxV = v; iMax = i; jMax = j; }
    }
  }
  const marcaI = iProb >= 0 && iProb < matriz.length ? iProb : iMax;
  const filaParaMarca = matriz[iProb >= 0 && iProb < matriz.length ? iProb : iMax] || [];
  const marcaJ = jProb >= 0 && jProb < filaParaMarca.length ? jProb : jMax;
  const cabecera = h('tr', null,
    h('th', { scope: 'col', class: 'matriz-eje' }, 'L \\ V'),
    matriz[0].map((_, j) => h('th', { scope: 'col' }, String(j))));
  const filas = matriz.map((fila, i) => h('tr', null,
    h('th', { scope: 'row', class: 'matriz-eje' }, String(i)),
    fila.map((valor, j) => {
      const v = numeroFinito(valor);
      const esMarca = i === marcaI && j === marcaJ;
      if (v === null) {
        return h('td', {
          class: 'matriz-celda',
          title: 'Local ' + i + ' - Visitante ' + j + ': sin dato', 'aria-label': 'Local ' + i + ', visitante ' + j + ': sin dato',
        }, '—');
      }
      const alpha = Math.max(0.015, Math.min(0.8, v / 18));
      const fuerte = alpha > 0.4;
      return h('td', {
        class: 'matriz-celda ' + claseCalorMatriz(alpha) + (esMarca ? ' matriz-marca' : '') + (fuerte ? ' matriz-fuerte' : ''),
        title: 'Local ' + i + ' - Visitante ' + j + ': ' + pct(v, 1),
      }, v < 0.05 ? '·' : pct(v, v < 10 ? 1 : 0).replace(' %', ''));
    })));
  return h('details', { class: 'matriz-caja', open: true },
    h('summary', null, 'Matriz de resultados probables'),
    h('p', { class: 'sub' }, 'Filas: goles del local · columnas: goles del visitante. En porcentaje.'),
    h('div', { class: 'tabla-scroll' },
      h('table', { class: 'matriz' },
        h('caption', null, 'Probabilidad de cada marcador'),
        h('thead', null, cabecera),
        h('tbody', null, filas))));
}

async function vistaPartido(cont, token, ruta) {
  cont.appendChild(cargando('Cargando partido…'));
  const id = ruta.id;
  let acta = null;
  let pred = null;
  let basico = null;
  let error = null;
  try {
    [acta, pred, basico] = await Promise.all([
      apiGet('/acta/' + id).catch((e) => { if (e && e.status === 404) return null; throw e; }),
      cargaPrediccion(id).catch(() => null),
      apiGet('/publico/partido/' + id).catch(() => null),
    ]);
  } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  if (!acta && !pred && !basico) {
    ponTitulo('Partido no disponible — Fondo Popular');
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Partido')),
      aviso(error ? 'No se pudo cargar el partido.' : 'Este partido todavía no tiene acta ni pronóstico publicado.', error ? 'error' : 'info'),
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  const base = { ...(pred || {}), ...(basico || {}), ...(acta || {}) };
  const soloMarcador = Boolean(basico && !acta && !pred);
  ponTitulo((base.local || 'Partido') + ' - ' + (base.visitante || '') + ' — Fondo Popular');
  const conRes = base.goles_local !== null && base.goles_local !== undefined && base.goles_visitante !== null && base.goles_visitante !== undefined;
  const [p1, px, p2] = normalizaTerna(pred ? pred.p_local : acta && acta.pred_local,
    pred ? pred.p_empate : acta && acta.pred_empate,
    pred ? pred.p_visitante : acta && acta.pred_visitante);
  const sumaPred = [p1, px, p2].reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0);
  const hayPred = Number.isFinite(p1) && Number.isFinite(px) && Number.isFinite(p2) && sumaPred > 0.5;
  const marcadorProb = pred ? pred.marcador_probable : (acta && acta.pred_marcador);
  const probMarcador = pred ? Number(pred.prob_marcador) : Number(acta && acta.pred_prob_marcador);
  const resultadoReal = conRes ? (base.goles_local > base.goles_visitante ? '1' : base.goles_local === base.goles_visitante ? 'X' : '2') : null;
  const enlaceComp = '/competicion/' + base.grupo_id + qs({ tab: 'jornada', jornada: base.jornada });
  const cabecera = migas(
    enlace('/', null, 'Inicio'),
    enlace('/competiciones' + qs({ fed: base.federacion }), null, base.federacion_nombre || FED[base.federacion] || ''),
    enlace('/competicion/' + base.grupo_id, null, (base.edicion || 'Competición') + ' · ' + (base.grupo || '')),
    h('span', { 'aria-current': 'page' }, 'Jornada ' + base.jornada + (acta ? ' · Acta' : ' · Partido')));
  const fecha = base.fecha || base.fecha_prevista || '';
  const meta = [fechaLarga(fecha), horaValida(base.hora) || 'Hora sin confirmar', base.campo].filter(Boolean).join(' · ');
  const escudoL = { club_id: base.local_club_id, tiene_escudo: base.local_tiene_escudo };
  const escudoV = { club_id: base.visitante_club_id, tiene_escudo: base.visitante_tiene_escudo };
  const panel = h('section', { class: 'marcador-panel' },
    h('div', { class: 'marcador-meta' }, h('span', null, meta)),
    h('div', { class: 'marcador-fila' },
      base.local_id ? enlace('/equipo/' + base.local_id, { class: 'marcador-equipo' }, escudo(base.local, 'escudo-grande-xl', escudoL), h('strong', null, base.local), h('span', null, etiquetaTerritorioPartido(base)))
        : h('div', { class: 'marcador-equipo' }, escudo(base.local, 'escudo-grande-xl', escudoL), h('strong', null, base.local)),
      h('div', { class: 'marcador-centro' },
        h('span', { class: 'marcador-numero' }, conRes ? base.goles_local + ' - ' + base.goles_visitante : 'vs'),
        h('span', { class: 'marcador-estado' }, conRes ? 'Final' : (base.estado === 'unknown' ? 'Estado pendiente de confirmar' : 'Próximo partido'))),
      base.visitante_id ? enlace('/equipo/' + base.visitante_id, { class: 'marcador-equipo' }, escudo(base.visitante, 'escudo-grande-xl', escudoV), h('strong', null, base.visitante), h('span', null, etiquetaTerritorioPartido(base)))
        : h('div', { class: 'marcador-equipo' }, escudo(base.visitante, 'escudo-grande-xl', escudoV), h('strong', null, base.visitante))),
    h('div', { class: 'marcador-enlace' }, enlace(enlaceComp, null, 'Ver la jornada y la competición')));

  const diaGenPred = pred && /^(\d{4}-\d\d-\d\d)/.test(String(pred.generado_en || '')) ? String(pred.generado_en).slice(0, 10) : '';
  const diaPartidoPred = pred ? String(pred.fecha || fecha || '') : '';
  const etiquetaPrevia = !diaGenPred || !diaPartidoPred ? 'Estimación del modelo'
    : (diaGenPred < diaPartidoPred ? 'Estimación previa del modelo'
      : (diaGenPred > diaPartidoPred ? 'Cálculo posterior al partido: no es una previsión previa'
        : 'Estimación del modelo del mismo día: no es una previsión previa'));
  const [wp1, wpx, wp2] = reparteAnchos(p1, px, p2);
  const tarjetaPred = hayPred ? h('section', { class: 'tarjeta tarjeta-pred' },
    h('div', { class: 'fila-titulo' }, h('h2', null, 'Predicción'), h('span', { class: 'sub' }, '1 · X · 2')),
    h('div', { class: 'pred-barra', 'aria-hidden': 'true' },
      h('div', { class: 'pred-seg-1 u-w-' + wp1 }),
      h('div', { class: 'pred-seg-x u-w-' + wpx }),
      h('div', { class: 'pred-seg-2 u-w-' + wp2 })),
    h('div', { class: 'pred-columnas' },
      h('div', { class: 'pred-col' + (resultadoReal === '1' ? ' ganador' : '') }, h('span', null, '1 ' + (base.local_nombre_corto || base.local)), h('strong', null, pct(p1, 1)), resultadoReal === '1' ? h('span', null, 'Pasó') : null),
      h('div', { class: 'pred-col' + (resultadoReal === 'X' ? ' ganador' : '') }, h('span', null, 'X Empate'), h('strong', null, pct(px, 1)), resultadoReal === 'X' ? h('span', null, 'Pasó') : null),
      h('div', { class: 'pred-col' + (resultadoReal === '2' ? ' ganador' : '') }, h('span', null, '2 ' + (base.visitante_nombre_corto || base.visitante)), h('strong', null, pct(p2, 1)), resultadoReal === '2' ? h('span', null, 'Pasó') : null)),
    h('p', { class: 'pred-resumen' }, 'Resultado más probable: ',
      h('strong', null, marcadorProb || '—'),
      Number.isFinite(probMarcador) && probMarcador > 0 ? ' (' + pct(probMarcador, 1) + ')' : ''),
    h('p', { class: 'sub' }, etiquetaPrevia
      + (pred && pred.modelo_version ? ' (' + String(pred.modelo_version) + ')' : '')
      + (pred && /^(\d{4}-\d\d-\d\d)/.test(String(pred.generado_en || '')) ? ' · generada el ' + fechaCorta(String(pred.generado_en).slice(0, 10)) : '')
      + ', no un resultado publicado.'),
    pred && (numeroFinito(pred.xg_local) !== null || numeroFinito(pred.xg_visitante) !== null) ? h('p', { class: 'sub' },
      'Goles esperados: '
      + (numeroFinito(pred.xg_local) !== null ? numeroFinito(pred.xg_local).toFixed(2).replace('.', ',') : '—')
      + ' - '
      + (numeroFinito(pred.xg_visitante) !== null ? numeroFinito(pred.xg_visitante).toFixed(2).replace('.', ',') : '—')
      + (numeroFinito(pred.p_over25) !== null ? ' · Más de 2,5 goles: ' + pct(pred.p_over25, 0) : '')
      + (numeroFinito(pred.p_btts) !== null ? ' · Marcan ambos: ' + pct(pred.p_btts, 0) : '')) : null,
    pred ? pintaMatriz(pred) : null) : null;

  const eventos = acta && Array.isArray(acta.eventos) ? acta.eventos : [];
  let avisoAdmin = null;
  let desgloseIncompleto = false;
  if (acta && conRes) {
    const golesEvL = eventos.filter((e) => String(e.tipo || '').toLowerCase() === 'gol' && (e.lado_beneficiado || e.lado) === 'local').length;
    const golesEvV = eventos.filter((e) => String(e.tipo || '').toLowerCase() === 'gol' && (e.lado_beneficiado || e.lado) === 'visitante').length;
    if (golesEvL !== Number(base.goles_local) || golesEvV !== Number(base.goles_visitante)) {
      desgloseIncompleto = true;
      avisoAdmin = h('div', { class: 'aviso aviso-info' },
        'El marcador publicado (' + base.goles_local + '-' + base.goles_visitante + ') no cuadra con los goles registrados en el acta (' + golesEvL + '-' + golesEvV + '). El desglose de goles no est' + String.fromCharCode(225) + ' completo.');
    }
  }
  const minutoTxt = (ev) => (ev.minuto === null || ev.minuto === undefined ? '—' : String(ev.minuto) + (ev.minuto_extra ? '+' + ev.minuto_extra : '') + "'");
  const tipoEvento = (ev) => {
    const t = String(ev.tipo || '').toLowerCase();
    const subtipo = String(ev.subtipo || '').toLowerCase();
    if (t === 'gol') {
      if (subtipo === 'penalti') return { texto: 'Gol de penalti', badge: 'P', clase: 'gol penalti' };
      if (subtipo === 'propia' || subtipo === 'propia_puerta' || subtipo === 'propia-puerta') return { texto: 'Gol en propia puerta', badge: 'PP', clase: 'gol propia' };
      return { texto: 'Gol', badge: '⚽', clase: 'gol' };
    }
    if (t === 'amarilla' || t === 'tarjeta_amarilla') return { texto: 'Tarjeta amarilla', badge: 'A', clase: 'tarjeta-a' };
    if (t === 'roja' || t === 'tarjeta_roja' || t === 'tarjeta_roja_directa' || t === 'doble_amarilla' || t === 'segunda_amarilla') return { texto: 'Tarjeta roja', badge: 'R', clase: 'tarjeta-r' };
    if (t === 'cambio' || t === 'sustitucion' || t === 'sustitución') return { texto: 'Cambio', badge: '⇄', clase: 'cambio' };
    if (t === 'entra') return { texto: 'Entra', badge: '↑', clase: 'cambio entra' };
    if (t === 'sale') return { texto: 'Sale', badge: '↓', clase: 'cambio sale' };
    return { texto: ev.tipo || 'Evento', badge: '•', clase: 'cambio' };
  };
  const cronologia = acta ? h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Cronología'), h('span', { class: 'sub' }, 'Local a la izquierda · visitante a la derecha')),
    eventos.length ? eventos.slice().sort((a, b) => (a.minuto == null ? 999 : Number(a.minuto)) - (b.minuto == null ? 999 : Number(b.minuto)) || (Number(a.minuto_extra) || 0) - (Number(b.minuto_extra) || 0) || Number(a.evento_id || 0) - Number(b.evento_id || 0)).map((ev) => {
      const ladoRaw = String(ev.tipo || '').toLowerCase() === 'gol' ? (ev.lado_beneficiado || ev.lado) : ev.lado;
      const lado = ladoRaw === 'local' ? 'local' : (ladoRaw === 'visitante' ? 'visitante' : null);
      const info = tipoEvento(ev);
      const bloque = h('span', null,
        h('span', { class: 'evento-badge ' + (info.clase || '') }, info.badge),
        h('span', { class: 'evento-nombre u-inline' }, ev.persona || '—'),
        h('span', { class: 'evento-tipo' }, info.texto));
      return h('div', { class: 'evento' },
        h('div', { class: 'evento-local' }, lado === 'local' ? bloque : null),
        h('div', { class: 'evento-minuto' }, h('span', null, minutoTxt(ev))),
        h('div', { class: 'evento-visitante' }, lado === 'visitante' ? bloque : null));
    }) : h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, conRes ? 'Sin eventos publicados.' : 'Sin eventos todavía.'))) : null;

  const oficiales = acta && Array.isArray(acta.oficiales) ? acta.oficiales : [];
  const arbitro = oficiales.find((o) => /principal|rbitro/i.test(o.rol || '')) || oficiales[0];
  const rolOficial = (rol) => ({ principal: 'Árbitro principal', asistente1: 'Árbitro asistente 1', asistente2: 'Árbitro asistente 2', cuarto: 'Cuarto árbitro' }[rol] || rol || 'Árbitro');
  const tecnicos = acta && Array.isArray(acta.cuerpo_tecnico) ? acta.cuerpo_tecnico : [];
  const alineaciones = acta && Array.isArray(acta.alineaciones) ? acta.alineaciones : [];
  const ladoNombre = { local: base.local, visitante: base.visitante };
  const ladoBloques = ['local', 'visitante'].map((lado) => {
    const jugadores = alineaciones.filter((a) => a.lado === lado);
    const staff = tecnicos.filter((t) => t.lado === lado);
    if (!jugadores.length && !staff.length) return null;
    const titulares = jugadores.filter((j) => j.condicion !== 'substitute' && j.condicion !== 'called_up_unknown');
    const suplentes = jugadores.filter((j) => j.condicion === 'substitute' || j.condicion === 'called_up_unknown');
    return h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' }, h('h3', null, ladoNombre[lado] || lado), h('span', { class: 'sub' }, titulares.length + ' titulares · ' + suplentes.length + ' suplentes')),
      titulares.map((j) => h('div', { class: 'alineacion' },
        h('div', { class: 'alineacion-jugador' },
          h('span', null, (j.dorsal ? j.dorsal + ' · ' : '') + (j.persona || '—') + (j.capitan ? ' (c)' : '')),
          h('span', null, j.portero ? 'Portero' : (j.posicion || ''))))),
      suplentes.length ? h('div', { class: 'alineacion' },
        h('div', { class: 'alineacion-titulo' }, 'Suplentes'),
        h('div', { class: 'alineacion-lista' }, suplentes.map((j) => h('div', { class: 'alineacion-jugador' },
          h('span', null, (j.dorsal ? j.dorsal + ' · ' : '') + (j.persona || '—') + (j.condicion === 'called_up_unknown' ? ' (convocado)' : '')),
          h('span', null, j.posicion || ''))))) : null,
      staff.length ? h('div', { class: 'alineacion cuerpo-tecnico' },
        h('div', { class: 'alineacion-titulo' }, 'Cuerpo técnico'),
        h('div', { class: 'alineacion-lista' }, staff.map((t) => h('div', { class: 'alineacion-jugador' },
          h('span', null, t.persona || '—'), h('span', null, t.rol || ''))))) : null);
  }).filter(Boolean);

  const laterales = h('aside', { class: 'pila' },
    h('section', { class: 'tarjeta tarjeta-pad' },
      h('h2', null, oficiales.length > 1 ? 'Árbitros' : 'Árbitro'),
      arbitro ? oficiales.map((o) => h('p', { class: 'u-mt-5' }, h('strong', null, o.persona || '—'), o.rol ? h('span', { class: 'sub u-block' }, rolOficial(o.rol)) : null)) : h('p', { class: 'muted u-mt-5' }, 'Sin árbitro designado')),
    acta ? h('section', { class: 'tarjeta tarjeta-pad' },
      h('h2', null, 'Acta'),
      h('p', { class: 'u-mt-5-b' }, etiquetaCalidad(acta.calidad_acta)),
      h('p', { class: 'sub u-mt-3' }, desgloseIncompleto ? 'El marcador no cuadra con los goles del acta.' : (alineaciones.length ? 'Con alineaciones y eventos.' : 'Sin alineaciones publicadas.'))) : null);

  cont.appendChild(h('div', { class: 'pila' },
    cabecera,
    soloMarcador ? aviso('Marcador publicado; todavía no hay acta ni pronóstico para este partido.', 'info') : null,
    panel,
    avisoAdmin,
    tarjetaPred,
    acta ? h('div', { class: 'acta-columnas' }, cronologia, laterales) : null,
    ladoBloques.length ? h('div', { class: 'pila' }, h('h2', null, 'Alineaciones'), h('div', { class: 'lado-grid' }, ladoBloques)) : null));
}

async function vistaProximos(cont, token, ruta) {
  cont.appendChild(cargando('Cargando próximos partidos…'));
  const [dest, preds] = await Promise.all([cargaDestacados(), cargaPredicciones()]);
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo('Próximos partidos — Fondo Popular');
  const params = ruta.params;
  const dias = [7, 14, 30].includes(Number(params.get('dias'))) ? Number(params.get('dias')) : 7;
  const fed = params.get('fed') || '';
  const hoy = diaMadrid();
  const hasta = sumaDias(hoy, dias);
  const partidos = (dest.proximos || []).filter((m) => {
    const fecha = m.fecha || '';
    if (fecha < hoy || fecha > hasta) return false;
    if (fed && m.federacion !== fed) return false;
    return m.goles_local === null || m.goles_local === undefined;
  });
  const grupos = new Map();
  for (const m of partidos) {
    const key = String(m.grupo_id || m.edicion);
    if (!grupos.has(key)) grupos.set(key, { cab: m, partidos: [] });
    grupos.get(key).partidos.push(m);
  }
  const controles = h('div', { class: 'pila u-gap-10' },
    h('div', { class: 'pastillas' }, [7, 14, 30].map((d) => enlace('/proximos' + qs({ dias: d, fed }), { class: 'pastilla' + (d === dias ? ' activa' : '') }, d + ' días'))),
    h('div', { class: 'pastillas' },
      enlace('/proximos' + qs({ dias, fed: '' }), { class: 'pastilla' + (!fed ? ' activa' : '') }, 'Todas'),
      Object.entries(FED).map(([k, t]) => enlace('/proximos' + qs({ dias, fed: k }), { class: 'pastilla' + (fed === k ? ' activa' : '') }, t))));
  const lista = grupos.size ? h('div', { class: 'pila' }, [...grupos.values()].map(({ cab, partidos: ps }) =>
    h('details', { class: 'grupo-prox', open: true },
      h('summary', null,
        h('span', { class: 'resumen-grupo' },
          h('strong', null, nombreBonito(cab.edicion) + (cab.grupo ? ' · ' + nombreBonito(cab.grupo) : '')),
          h('span', null, [etiquetaTerritorioPartido(cab), cab.temporada].filter(Boolean).join(' · '))),
        h('span', { class: 'sub' }, ps.length + (ps.length === 1 ? ' partido' : ' partidos')),
        enlace('/competicion/' + cab.grupo_id, { class: 'boton-secundario' }, 'Competición')),
      h('div', { class: 'contenido-grupo' }, ps.map((m) => tarjetaResumenPartido(m, preds.get(Number(m.partido_id)))))))) :
    aviso('No hay próximos partidos publicados para esos filtros.', 'info');
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Próximos partidos')),
    h('div', null, h('h1', null, 'Próximos partidos'),
      h('p', { class: 'sub u-mt-4' }, partidos.length.toLocaleString('es-ES') + ' partidos en ' + grupos.size + ' grupos · próximos ' + dias + ' días · 2026-27')),
    controles, lista));
}

async function vistaCalendario(cont, token, ruta) {
  cont.appendChild(cargando('Cargando calendario…'));
  ponTitulo('Calendario — Fondo Popular');
  const params = ruta.params;
  const hoy = diaMadrid();
  const desde = /^\d{4}-\d\d-\d\d$/.test(params.get('desde') || '') ? params.get('desde') : hoy;
  const hasta = /^\d{4}-\d\d-\d\d$/.test(params.get('hasta') || '') ? params.get('hasta') : sumaDias(hoy, 7);
  const fed = params.get('fed') || '';
  const texto = params.get('texto') || '';
  const pagina = Math.max(1, Number(params.get('pagina') || 1) || 1);
  const cat = await cargaCatalogo().catch(() => ({ temporadas: [] }));
  const temporadas = Array.isArray(cat.temporadas) && cat.temporadas.length ? cat.temporadas : ['2026-27'];
  const temp = temporadas.includes(params.get('temp') || '') ? params.get('temp') : '2026-27';
  const preds = await cargaPredicciones().catch(() => new Map());
  await obtenerConfig();
  const dias = [];
  {
    const d0 = new Date(desde + 'T12:00:00Z');
    const d1 = new Date(hasta + 'T12:00:00Z');
    if (Number.isFinite(d0.getTime()) && Number.isFinite(d1.getTime()) && d0 <= d1) {
      const span = Math.round((d1 - d0) / 86400000) + 1;
      if (span >= 1 && span <= 10) {
        for (let i = 0; i < span; i += 1) dias.push(sumaDias(desde, i));
      }
    }
  }
  let partidos = [];
  let pag = {};
  const diasParciales = [];
  let error = null;
  const cargaDia = async (d) => {
    const lista = [];
    for (let p = 1; p <= 50; p += 1) {
      let sobre;
      try {
        sobre = await pide(API + '/calendario' + qs({
          federacion: fed, temporada: temp, desde: d, hasta: d, texto, pagina: p, porPagina: 100,
        }));
      } catch (e) {
        if (p === 1 && e && (!e.status || e.status >= 500)) {
          const copia = await leeInstantanea('/publico/calendario/' + d);
          if (copia) { lista.push(...(copia.partidos || [])); break; }
        }
        diasParciales.push(d);
        break;
      }
      lista.push(...(Array.isArray(sobre.datos) ? sobre.datos : []));
      if (!(sobre.paginacion && sobre.paginacion.hayMas)) break;
      if (p === 50) diasParciales.push(d);
    }
    return lista;
  };
  try {
    if (dias.length) {
      for (const d of dias) partidos.push(...(await cargaDia(d)));
      const vistos = new Set();
      partidos = partidos.filter((m) => { if (vistos.has(m.partido_id)) return false; vistos.add(m.partido_id); return true; });
    } else {
      const sobre = await pide(API + '/calendario' + qs({ federacion: fed, temporada: temp, desde, hasta, texto, pagina, porPagina: 100 }));
      partidos = Array.isArray(sobre.datos) ? sobre.datos : [];
      pag = sobre.paginacion || {};
    }
  } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  const selectFed = h('select', { name: 'fed' },
    h('option', { value: '' }, 'Todas las federaciones'),
    Object.entries(FED).map(([v, t]) => h('option', { value: v, selected: v === fed }, t)));
  const selectTemp = h('select', { name: 'temp' },
    temporadas.map((t) => h('option', { value: t, selected: t === temp }, t)));
  const form = h('form', {
    class: 'tarjeta tarjeta-pad filtros',
    onsubmit: (ev) => {
      ev.preventDefault();
      navega('/calendario' + qs({
        temp: selectTemp.value, desde: form.elements.desde.value, hasta: form.elements.hasta.value, fed: selectFed.value, texto: form.elements.texto.value.trim(), pagina: 1,
      }));
    },
  },
  h('div', { class: 'campo' }, h('label', null, 'Desde'), h('input', { type: 'date', name: 'desde', value: desde })),
  h('div', { class: 'campo' }, h('label', null, 'Hasta'), h('input', { type: 'date', name: 'hasta', value: hasta })),
  h('div', { class: 'campo' }, h('label', null, 'Temporada'), selectTemp),
  h('div', { class: 'campo' }, h('label', null, 'Federación'), selectFed),
  h('div', { class: 'campo campo-ancho' }, h('label', null, 'Texto'), h('input', { type: 'search', name: 'texto', value: texto, placeholder: 'Equipo o competición' })),
  h('div', { class: 'campo' }, h('button', { type: 'submit', class: 'boton' }, 'Ver calendario')));
  const cabecera = h('div', null,
    h('h1', null, 'Calendario'),
    h('p', { class: 'sub u-mt-4' }, 'Partidos de la temporada ' + temp + ' entre ' + fechaCorta(desde) + ' y ' + fechaCorta(hasta)));
  if (error) {
    cont.appendChild(h('div', { class: 'pila' }, migas(enlace('/', null, 'Inicio'), h('span', null, 'Calendario')), cabecera, form, aviso('No se pudo cargar el calendario en este momento.', 'error')));
    return;
  }
  const porDia = new Map();
  for (const m of partidos) {
    const f = m.fecha || m.fecha_prevista || '';
    if (!porDia.has(f)) porDia.set(f, []);
    porDia.get(f).push(m);
  }
  const fechas = [...porDia.keys()].sort();
  const lista = fechas.length ? h('div', { class: 'lista-fechas' }, fechas.map((f) => h('section', null,
    h('div', { class: 'cabecera-fecha' }, h('h3', null, fechaLarga(f)), h('span', { class: 'sub' }, porDia.get(f).length + ' partidos')),
    h('div', { class: 'tarjeta' }, porDia.get(f).map((m) => tarjetaResumenPartido(m, preds.get(Number(m.partido_id)))))))) :
    aviso('No hay partidos para esos filtros y fechas.', 'info');
  const paginacion = h('div', { class: 'pastillas u-center-mt8' },
    pagina > 1 ? enlace('/calendario' + qs({ desde, hasta, fed, texto, pagina: pagina - 1 }), { class: 'boton-secundario' }, '‹ Página anterior') : null,
    h('span', { class: 'sub u-self-center' }, 'Página ' + pagina),
    pag.hayMas ? enlace('/calendario' + qs({ desde, hasta, fed, texto, pagina: pagina + 1 }), { class: 'boton-secundario' }, 'Página siguiente ›') : null);
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Calendario')),
    cabecera, form,
    h('p', { class: 'sub' }, partidos.length + ' partidos mostrados' + (texto ? ' que coinciden con «' + texto + '»' : '')
      + (diasParciales.length ? ' · algunos días no se pudieron cargar completos: ' + diasParciales.join(', ') : '')),
    lista, (!dias.length && (pagina > 1 || pag.hayMas)) ? paginacion : null));
}

async function vistaBuscar(cont, token, ruta) {
  const q = (ruta.params.get('q') || '').trim();
  const tipo = TIPOS_BUSQUEDA.includes(ruta.params.get('tipo') || '') ? ruta.params.get('tipo') : '';
  const filtro = (ruta.params.get('filtro') || '').trim();
  const cat = await cargaCatalogo().catch(() => ({ grupos: [] }));
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo((q ? 'Buscar «' + q + '»' : 'Buscar') + ' — Fondo Popular');
  const input = h('input', { type: 'search', value: q, placeholder: 'Competición, grupo, equipo o jugador…', 'aria-label': 'Buscar' });
  const form = h('form', {
    class: 'tarjeta tarjeta-pad u-flex-wrap',
    onsubmit: (ev) => { ev.preventDefault(); const t = input.value.trim(); if (t.length >= 2) navega('/buscar' + qs({ q: t, tipo, filtro })); },
  }, input, h('button', { type: 'submit', class: 'boton' }, 'Buscar'));
  const inputFiltro = h('input', {
    type: 'search', value: filtro, placeholder: 'Federación, temporada o equipo…',
    'aria-label': 'Filtrar por federación, temporada o equipo',
  });
  const formFiltro = h('form', {
    class: 'tarjeta tarjeta-pad u-flex-wrap',
    onsubmit: (ev) => { ev.preventDefault(); navega('/buscar' + qs({ q, tipo, filtro: inputFiltro.value.trim() })); },
  }, h('span', { class: 'etiqueta' }, 'Contexto'), inputFiltro,
    h('button', { type: 'submit', class: 'boton-secundario' }, 'Filtrar'),
    filtro ? enlace('/buscar' + qs({ q, tipo }), { class: 'boton-fantasma' }, 'Quitar filtro') : null,
    h('span', { class: 'sub' }, 'Para homónimos: acota por federación, temporada o equipo.'));
  const resultados = [];
  if (q.length < 2) {
    resultados.push(aviso('Escribe al menos dos letras para buscar.', 'info'));
  } else {
    const qTokens = normalizaFiltro(q).split(/\s+/).filter(Boolean);
    const grupos = (cat.grupos || []).filter((g) => {
      const texto = normalizaFiltro([g.edicion, g.grupo, g.federacion_nombre, g.federacion, categoriaDe(g), ambitoDe(g), divisionDe(g), modalidadDe(g), provinciasDe(g).join(' ')].filter(Boolean).join(' '));
      return qTokens.every((t) => texto.includes(t));
    }).slice(0, 12);
    if (!tipo || tipo === 'competicion') {
      resultados.push(h('section', null,
        h('h2', null, 'Competiciones y grupos'),
        h('p', { class: 'sub u-my-4-8' }, grupos.length ? grupos.length + ' coincidencias en el catálogo' : 'Sin coincidencias en el catálogo'),
        grupos.length ? seccionesCompeticiones(grupos) : null));
    }
    let apiRes = null;
    let apiError = null;
    try { apiRes = await apiRaiz('/api/buscar' + qs({ q }), 60_000); } catch (e) { apiError = e; }
    if (token !== tokenRender) return;
    const filasApi = apiRes && Array.isArray(apiRes.resultados) ? apiRes.resultados : [];
    const filas = filtraResultadosBusqueda(filasApi, tipo, filtro);
    const conteoPorTipo = (t) => filasApi.filter((r) => r.tipo === t).length;
    const pestanasTipo = h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Tipo de resultado' },
      enlace('/buscar' + qs({ q, filtro }), { class: 'pastilla' + (!tipo ? ' activa' : ''), 'aria-pressed': !tipo ? 'true' : 'false' },
        'Todos (' + filasApi.length + ')'),
      TIPOS_BUSQUEDA.map((t) => enlace('/buscar' + qs({ q, tipo: t, filtro }),
        { class: 'pastilla' + (tipo === t ? ' activa' : ''), 'aria-pressed': tipo === t ? 'true' : 'false' },
        ({ equipo: 'Equipos', club: 'Clubes', jugador: 'Jugadores', competicion: 'Competiciones' }[t]) + ' (' + conteoPorTipo(t) + ')')));
    const mapaTipo = { club: 'club', jugador: 'jugador', equipo: 'equipo', competicion: 'competicion', arbitro: null };
    const etiquetaTipo = { club: 'Club', jugador: 'Jugador', equipo: 'Equipo', competicion: 'Competición', arbitro: 'Árbitro' };
    resultados.push(h('section', null,
      h('h2', null, tipo ? ({ equipo: 'Equipos', club: 'Clubes', jugador: 'Jugadores', competicion: 'Competiciones' }[tipo]) : 'Equipos, clubes y jugadores'),
      h('p', { class: 'sub u-my-4-8' }, apiError ? 'El buscador nominal no está disponible ahora mismo.'
        : filas.length + ' resultados' + (filtro ? ' con el contexto «' + filtro + '»' : '')
          + ' · ' + (apiRes && apiRes.total ? apiRes.total + ' en total' : 'sin total del servidor')),
      pestanasTipo,
      h('div', { class: 'tarjeta u-mt-10' }, (() => {
        if (apiError) return h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Prueba de nuevo en unos segundos.'));
        if (!filasApi.length) return h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'No se han encontrado equipos, clubes ni jugadores con ese nombre.'));
        if (!filas.length) return h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Nada con ese tipo y contexto. Prueba a quitar el filtro o a cambiar de tipo.'));
        const claves = new Map();
        for (const r of filas) {
          const k = [r.tipo, r.titulo, r.subtitulo, r.temporada, r.equipo].filter(Boolean).join('|');
          claves.set(k, (claves.get(k) || 0) + 1);
        }
        return filas.map((r, idx) => {
          const m = /\/(\d+)\s*$/.exec(r.url || '');
          const tipoRuta = mapaTipo[r.tipo];
          let contexto = [r.subtitulo, r.federacion_nombre || (r.federacion ? FED[r.federacion] : ''), r.temporada, r.equipo && r.tipo === 'jugador' ? r.equipo : '']
            .filter(Boolean).join(' · ');
          const k = [r.tipo, r.titulo, r.subtitulo, r.temporada, r.equipo].filter(Boolean).join('|');
          if ((claves.get(k) || 0) > 1) {
            const ficha = r.entidad_id || r.id || (m && m[1]) || (idx + 1);
            contexto += (contexto ? ' · ' : '') + 'ficha #' + ficha;
          }
          const contenido = [h('span', { class: 'resultado-titulo' }, h('strong', null, r.titulo),
            contexto ? h('span', { class: 'sub u-block-wrap' }, contexto) : null),
            h('span', { class: 'tipo' }, etiquetaTipo[r.tipo] || r.tipo || '')];
          if (m && tipoRuta) return enlace('/' + tipoRuta + '/' + m[1], { class: 'resultado-busqueda' }, contenido);
          return h('div', { class: 'resultado-busqueda' }, contenido);
        });
      })())));
  }
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Buscar')),
    h('h1', null, 'Buscar'),
    form, q.length >= 2 ? formFiltro : null, ...resultados));
}

async function vistaEquipo(cont, token, ruta) {
  cont.appendChild(cargando('Cargando equipo…'));
  const id = ruta.id;
  let d = null; let error = null; let historial = null;
  try {
    [d, historial] = await Promise.all([
      apiGet('/ficha/equipo/' + id),
      apiGet('/ficha/equipo/' + id + '/historial', 180_000).catch(() => null),
    ]);
  } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  if (error || !d || !d.equipo) {
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', null, 'Equipo')),
      aviso(error && error.status === 404 ? 'No se ha encontrado ese equipo.' : 'No se pudo cargar la ficha del equipo.', error && error.status === 404 ? 'info' : 'error'),
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  const e = d.equipo;
  ponTitulo(e.nombre_en_fuente + ' — Fondo Popular');
  let filaActual = null;
  if (e.grupo_id) {
    const compActual = await apiGet('/publico/competicion/' + e.grupo_id, 120_000).catch(() => null);
    if (token !== tokenRender) return;
    filaActual = (Array.isArray(compActual && compActual.tabla) ? compActual.tabla : [])
      .find((f) => normaliza(f.equipo) === normaliza(e.nombre_en_fuente)) || null;
    if (filaActual) {
      Object.assign(e, {
        posicion: filaActual.posicion, puntos: filaActual.puntos, jugados: filaActual.jugados,
        ganados: filaActual.ganados, empatados: filaActual.empatados, perdidos: filaActual.perdidos,
        goles_favor_reconstruidos: filaActual.goles_favor, goles_contra_reconstruidos: filaActual.goles_contra,
        _cuadroComp: true,
      });
    }
  }
  const escudoEquipo = d.escudo || { club_id: e.club_id, tiene_escudo: false };
  const guardado = estaGuardado('equipos', e.equipo_id);
  const boton = h('button', {
    type: 'button', class: 'boton-secundario',
    onclick: () => {
      const nuevo = toggleGuardado('equipos', { equipo_id: e.equipo_id, equipo: e.nombre_en_fuente, grupo_id: e.grupo_id, edicion: e.edicion });
      boton.textContent = nuevo ? '★ Guardado' : '☆ Guardar equipo';
    },
  }, guardado ? '★ Guardado' : '☆ Guardar equipo');
  const cabecera = h('section', { class: 'tarjeta' },
    migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed: e.federacion }), null, e.federacion_nombre || FED[e.federacion] || ''), enlace('/competicion/' + e.grupo_id, null, e.edicion + ' · ' + e.grupo), h('span', { 'aria-current': 'page' }, e.nombre_en_fuente)),
    h('div', { class: 'equipo-cabecera' },
      escudo(e.nombre_en_fuente, 'escudo-grande-xl', escudoEquipo),
      h('div', { class: 'u-flex-grow' },
        h('h1', null, e.nombre_en_fuente),
        h('p', { class: 'sub u-mt-4' },
          enlace('/club/' + e.club_id, null, e.club || 'Club'),
          ' · ', enlace('/competicion/' + e.grupo_id, null, e.edicion + ' · ' + e.grupo),
          ' · ' + [e.temporada, e.federacion_nombre || FED[e.federacion]].filter(Boolean).join(' · '))),
      boton));
  const partidosBase = Array.isArray(d.partidos) ? d.partidos : [];
  const jugadosBase = partidosBase.filter((p) => p.goles_propios !== null && p.goles_propios !== undefined
    && p.goles_rival !== null && p.goles_rival !== undefined);
  const gfBase = jugadosBase.reduce((n, p) => n + Number(p.goles_propios || 0), 0);
  const gcBase = jugadosBase.reduce((n, p) => n + Number(p.goles_rival || 0), 0);
  const gBase = jugadosBase.filter((p) => Number(p.goles_propios) > Number(p.goles_rival)).length;
  const eBase = jugadosBase.filter((p) => Number(p.goles_propios) === Number(p.goles_rival)).length;
  const pBase = jugadosBase.length - gBase - eBase;
  const usaOficial = e._cuadroComp || (e.posicion ?? e.puntos ?? e.jugados) != null;
  const usaReconstruida = !e._cuadroComp && !usaOficial && (e.reconstruida_posicion ?? e.reconstruida_puntos ?? e.reconstruida_jugados) != null;
  const datos = h('div', { class: 'dato-rejilla' },
    [['Puesto', usaOficial ? e.posicion : (e.reconstruida_posicion ?? e.posicion)],
      ['Puntos', usaOficial ? e.puntos : (e.reconstruida_puntos ?? e.puntos)],
      ['Jugados', usaOficial ? e.jugados : (e.reconstruida_jugados ?? e.jugados)],
      ['Ganados', usaOficial ? e.ganados : (usaReconstruida && jugadosBase.length ? gBase : e.ganados)],
      ['Empatados', usaOficial ? e.empatados : (usaReconstruida && jugadosBase.length ? eBase : e.empatados)],
      ['Perdidos', usaOficial ? e.perdidos : (usaReconstruida && jugadosBase.length ? pBase : e.perdidos)],
      ['Goles a favor', e.goles_favor_reconstruidos ?? (jugadosBase.length ? gfBase : null)],
      ['Goles en contra', e.goles_contra_reconstruidos ?? (jugadosBase.length ? gcBase : null)]]
      .map(([k, v]) => h('div', { class: 'dato' }, h('strong', null, v ?? '—'), h('span', null, k))));
  const partidos = partidosBase.slice().sort((a, b) => {
    const ja = a.goles_propios !== null && a.goles_propios !== undefined && a.goles_rival !== null && a.goles_rival !== undefined;
    const jb = b.goles_propios !== null && b.goles_propios !== undefined && b.goles_rival !== null && b.goles_rival !== undefined;
    if (ja !== jb) return ja ? -1 : 1;
    const fa = fechaIsoCorta(a.fecha_prevista || a.fecha || '');
    const fb = fechaIsoCorta(b.fecha_prevista || b.fecha || '');
    return ja ? fb.localeCompare(fa) : fa.localeCompare(fb);
  });
  const plantilla = Array.isArray(d.plantilla) ? d.plantilla : [];
  const filasHist = (Array.isArray(historial) ? historial : []).map((f) => {
    if (!filaActual || Number(f.equipo_id) !== Number(id) || f.temporada !== e.temporada) return f;
    return { ...f, posicion_linea: filaActual.posicion, posicion_oficial: filaActual.posicion,
      jugados: filaActual.jugados, ganados: filaActual.ganados, empatados: filaActual.empatados,
      perdidos: filaActual.perdidos, goles_favor: filaActual.goles_favor, goles_contra: filaActual.goles_contra,
      puntos: filaActual.puntos };
  }).sort((a, b) => (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0));
  const bloqueHistorial = filasHist.length ? h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Historial de temporadas')),
    h('div', { class: 'tabla-scroll' }, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col', class: 'eq' }, 'Temporada'),
        h('th', { scope: 'col', class: 'eq' }, 'Competición'),
        h('th', { scope: 'col', class: 'eq' }, 'Grupo'),
        h('th', { scope: 'col' }, 'Puesto'),
        h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'G-E-P'),
        h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col' }, 'Puntos'))),
      h('tbody', null, filasHist.map((f) => h('tr', null,
        h('td', { class: 'eq' }, enlace('/equipo/' + f.equipo_id, null, f.temporada + (f.letra ? ' · ' + f.equipo : ''))),
        h('td', { class: 'eq' }, enlace('/competicion/' + f.grupo_id, null, f.edicion)),
        h('td', { class: 'eq' }, f.grupo),
        h('td', null, f.posicion_oficial ?? f.posicion_linea ?? '—'),
        h('td', null, f.jugados ?? '—'),
        h('td', null, [f.ganados ?? '—', f.empatados ?? '—', f.perdidos ?? '—'].join('-')),
        h('td', null, (f.goles_favor ?? '—') + ':' + (f.goles_contra ?? '—')),
        h('td', { class: 'pts' }, f.puntos ?? '—'))))))) : null;

  const ultimos5 = jugadosBase.slice(-5).map((p) => {
    const gp = Number(p.goles_propios); const gr = Number(p.goles_rival);
    const res = gp > gr ? 'V' : gp === gr ? 'E' : 'D';
    return { r: res, title: [p.rival, gp + '-' + gr, fechaIsoCorta(p.fecha) ? fechaCorta(fechaIsoCorta(p.fecha)) : ''].filter(Boolean).join(' · ') };
  });
  const hoyIso = diaMadrid();
  const proximoEquipo = partidosBase.filter((p) => !(p.goles_propios !== null && p.goles_propios !== undefined) && fechaIsoCorta(p.fecha_prevista || p.fecha) >= hoyIso)
    .slice().sort((a, b) => fechaIsoCorta(a.fecha_prevista || a.fecha).localeCompare(fechaIsoCorta(b.fecha_prevista || b.fecha)))[0] || null;
  cont.appendChild(h('div', { class: 'pila' },
    cabecera,
    h('section', { class: 'tarjeta tarjeta-pad' }, h('h2', null, 'Temporada'),
      e._cuadroComp
        ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados de la clasificación publicada en la competición.')
        : (usaOficial
        ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados de la clasificación oficial publicada; si hay empate, manda la oficial.')
        : (usaReconstruida
          ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados reconstruidos desde los resultados publicados; no sustituyen a la clasificación oficial.')
          : null)),
      h('div', { class: 'u-mt-10' }, datos),
      (ultimos5.length || proximoEquipo) ? h('div', { class: 'equipo-contexto' },
        ultimos5.length ? h('span', { class: 'equipo-contexto-item' },
          h('span', { class: 'etiqueta' }, 'Últimos 5'), h('span', { class: 'forma' }, ultimos5.map(chipForma))) : null,
        proximoEquipo ? h('span', { class: 'equipo-contexto-item' },
          h('span', { class: 'etiqueta' }, 'Próximo partido'),
          h('strong', null, 'vs ' + (proximoEquipo.rival || '—')),
          h('span', { class: 'sub' }, [fechaIsoCorta(proximoEquipo.fecha_prevista || proximoEquipo.fecha) ? fechaCorta(fechaIsoCorta(proximoEquipo.fecha_prevista || proximoEquipo.fecha)) : 'Sin fecha',
            horaValida(proximoEquipo.hora), proximoEquipo.condicion === 'casa' ? 'Local' : 'Visitante'].filter(Boolean).join(' · '))) : null) : null),
    h('div', { class: 'rejilla-2' },
      h('section', { class: 'tarjeta' },
        h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Partidos'), h('span', { class: 'sub' }, partidos.length + ' partidos')),
        h('div', null, partidos.slice(0, 40).map((p) => {
          const conRes = p.goles_propios !== null && p.goles_propios !== undefined && p.goles_rival !== null && p.goles_rival !== undefined;
          const contenido = [
            h('span', { class: 'partido-mini-meta' }, [fechaIsoCorta(p.fecha_prevista || p.fecha) ? fechaCorta(fechaIsoCorta(p.fecha_prevista || p.fecha)) : 'Sin fecha', p.jornada_numero ? 'J' + p.jornada_numero : null, p.condicion === 'casa' ? 'Local' : 'Visitante'].filter(Boolean).join(' · ')),
            h('span', { class: 'partido-mini-linea' },
              h('span', null, p.rival || '—'),
              conRes ? h('span', { class: 'marcador' }, p.goles_propios + ' - ' + p.goles_rival) : h('span', { class: 'muted' }, fechaIsoCorta(p.fecha_prevista || p.fecha) ? fechaCorta(fechaIsoCorta(p.fecha_prevista || p.fecha)) : '')),
          ];
          if (p.partido_id && p.calidad_acta && p.calidad_acta !== 'unavailable') return enlace('/partido/' + p.partido_id, { class: 'partido-mini' }, contenido);
          return h('div', { class: 'partido-mini' }, contenido);
        }))),
      h('section', { class: 'tarjeta' },
        h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Plantilla'), h('span', { class: 'sub' }, plantilla.length + ' jugadores')),
        plantilla.length ? h('div', { class: 'tabla-scroll' }, h('table', { class: 'tabla' },
          h('caption', null, 'A = tarjetas amarillas · R = tarjetas rojas'),
          h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Jugador'), h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col', title: 'Tarjetas amarillas' }, 'Amar.'), h('th', { scope: 'col', title: 'Tarjetas rojas' }, 'Rojas'))),
          h('tbody', null, plantilla.map((j) => h('tr', null,
            h('td', { class: 'eq' }, enlace('/jugador/' + j.persona_id, null, j.nombre_mostrado || j.identidad_nominal || '—')),
            h('td', null, j.partidos_con_aparicion ?? '—'),
            h('td', { class: 'pts' }, j.goles ?? '—'),
            h('td', null, j.amarillas ?? '—'),
            h('td', null, j.rojas ?? '—')))))) :
          h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Sin plantilla publicada.')))), bloqueHistorial));
}

async function vistaClub(cont, token, ruta) {
  cont.appendChild(cargando('Cargando club…'));
  const id = ruta.id;
  let d = null; let error = null;
  try { d = await apiGet('/ficha/club/' + id); } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  const club = d && d.club;
  if (error || !club) {
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', null, 'Club')),
      aviso(error && error.status === 404 ? 'No se ha encontrado ese club.' : 'No se pudo cargar la ficha del club.', error && error.status === 404 ? 'info' : 'error'),
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  const equiposClub = (Array.isArray(d.equipos) ? d.equipos : []).slice().sort((a, b) =>
    (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0)
    || String(a.edicion || '').localeCompare(String(b.edicion || ''), 'es')
    || String(a.grupo || '').localeCompare(String(b.grupo || ''), 'es'));
  const escudoClub = { club_id: (d.escudo && d.escudo.club_id) ?? id, tiene_escudo: Boolean(d.escudo && d.escudo.tiene_escudo) };
  const nombreClub = club.nombre_canonico || 'Club';
  ponTitulo(nombreClub + ' — Fondo Popular');
  const tempRecienteClub = equiposClub.length ? equiposClub[0].temporada : null;
  const nRecienteClub = tempRecienteClub ? equiposClub.filter((f) => f.temporada === tempRecienteClub).length : 0;
  const tablasClub = new Map();
  const todosGruposClub = [...new Set(equiposClub.map((f) => f.grupo_id).filter(Boolean))];
  const gruposClub = todosGruposClub.length <= 25 ? todosGruposClub
    : [...new Set(equiposClub.filter((f) => f.temporada === tempRecienteClub).map((f) => f.grupo_id).filter(Boolean))];
  for (let i = 0; i < gruposClub.length; i += 8) {
    const lote = await Promise.all(gruposClub.slice(i, i + 8).map(async (gid) => [
      gid, await apiGet('/publico/competicion/' + gid, 180_000).catch(() => null),
    ]));
    if (token !== tokenRender) return;
    for (const [gid, comp] of lote) {
      if (!comp || !Array.isArray(comp.tabla)) continue;
      const mapa = new Map();
      for (const fila of comp.tabla) mapa.set(normaliza(fila.equipo), fila);
      tablasClub.set(gid, mapa);
    }
  }
  const cabecera = h('section', { class: 'tarjeta' },
    migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed: club.federacion }), null, club.federacion_nombre || FED[club.federacion] || ''), h('span', { 'aria-current': 'page' }, nombreClub)),
    h('div', { class: 'equipo-cabecera' },
      escudo(nombreClub, 'escudo-grande-xl', escudoClub),
      h('div', { class: 'u-flex-grow' },
        h('h1', null, nombreClub),
        h('p', { class: 'sub u-mt-4' }, ([club.municipio, club.provincia, club.federacion_nombre || FED[club.federacion]].filter(Boolean).join(' · ') || 'Club')
          + (tempRecienteClub ? ' · Última temporada ' + tempRecienteClub + ' con ' + nRecienteClub + (nRecienteClub === 1 ? ' equipo' : ' equipos') : '')))));
  const tabla = equiposClub.length ? h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Equipos por temporada'), h('span', { class: 'sub' }, equiposClub.length + ' inscripciones')),
    h('p', { class: 'sub u-nota-pad' }, 'Un club puede tener varios equipos en una temporada: cada fila es una inscripción. Puesto y puntos son la clasificación publicada cuando consta; los goles son reconstruidos desde los resultados.'),
    h('div', { class: 'tabla-scroll' }, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col', class: 'eq' }, 'Temporada'),
        h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
        h('th', { scope: 'col', class: 'eq' }, 'Competición'),
        h('th', { scope: 'col', class: 'eq' }, 'Grupo'),
        h('th', { scope: 'col' }, 'Puesto'),
        h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'G-E-P'),
        h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col' }, 'Pts'))),
      h('tbody', null, equiposClub.map((f) => {
        const actual = (tablasClub.get(f.grupo_id) || new Map()).get(normaliza(f.nombre_en_fuente)) || null;
        const pos = actual ? actual.posicion : f.posicion;
        const pj = actual ? actual.jugados : f.jugados;
        const g = actual ? actual.ganados : f.ganados;
        const e = actual ? actual.empatados : f.empatados;
        const p = actual ? actual.perdidos : f.perdidos;
        const gf = actual ? actual.goles_favor : f.goles_favor_reconstruidos;
        const gc = actual ? actual.goles_contra : f.goles_contra_reconstruidos;
        const pts = actual ? actual.puntos : f.puntos;
        return h('tr', null,
          h('td', { class: 'eq' }, f.temporada ?? '—'),
          h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
            escudo(f.nombre_en_fuente || nombreClub, '', { club_id: id, tiene_escudo: escudoClub.tiene_escudo }),
            f.equipo_id ? enlace('/equipo/' + f.equipo_id, null, f.nombre_en_fuente || nombreClub) : h('span', null, f.nombre_en_fuente || nombreClub))),
          h('td', { class: 'eq' }, f.grupo_id ? enlace('/competicion/' + f.grupo_id, null, f.edicion || 'Competición') : (f.edicion || '—')),
          h('td', { class: 'eq' }, f.grupo ?? '—'),
          h('td', null, pos ?? '—'),
          h('td', null, pj ?? '—'),
          h('td', null, [g ?? '—', e ?? '—', p ?? '—'].join('-')),
          h('td', null, (gf ?? '—') + ':' + (gc ?? '—')),
          h('td', { class: 'pts', title: f.clasificacion_origen ? 'Origen de la clasificación: ' + String(f.clasificacion_origen) : null }, pts ?? '—'));
      })))))
    : h('section', { class: 'tarjeta tarjeta-pad' }, h('h2', null, 'Equipos por temporada'),
        h('p', { class: 'muted u-mt-6' }, 'Este club no tiene equipos publicados.'));
  cont.appendChild(h('div', { class: 'pila' }, cabecera, tabla));
}

async function vistaJugador(cont, token, ruta) {
  cont.appendChild(cargando('Cargando ficha…'));
  const id = ruta.id;
  const grupo = await cargaGrupoPersona(id);
  const personas = grupo.length ? grupo : [{ persona_id: id, nombre: '', partidos: 0, staff: [] }];
  let idsHist = personas.filter((p) => Number(p.partidos) > 0).map((p) => Number(p.persona_id));
  if (!grupo.length) idsHist = [id];
  const historiales = await Promise.all(idsHist.slice(0, 6).map((pid) =>
    apiGet('/ficha/jugador/' + pid + '/historial', 180_000).catch(() => null)));
  if (token !== tokenRender) return;
  const validos = historiales.filter((x) => x && Array.isArray(x.apariciones));
  const staffTodos = [];
  const vistosStaff = new Set();
  for (const p of personas) {
    for (const s of p.staff || []) {
      const clave = [s.temporada, s.equipo_id, s.rol].join('|');
      if (vistosStaff.has(clave)) continue;
      vistosStaff.add(clave);
      staffTodos.push(s);
    }
  }
  vacia(cont);
  if (!validos.length && !staffTodos.length) {
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', null, 'Jugador')),
      aviso('No se pudo cargar la ficha del jugador.', 'error')));
    return;
  }
  const basePersona = grupo.find((p) => Number(p.persona_id) === Number(id)) || grupo[0] || validos[0] || {};
  const nombre = basePersona.nombre || validos[0]?.nombre_mostrado || 'Jugador';
  ponTitulo(nombre + ' — Fondo Popular');
  const porPartido = new Map();
  for (const h of validos) {
    for (const a of h.apariciones) {
      const clave = String(a.match_id) + '|' + String(a.team_entry_id);
      if (!porPartido.has(clave)) porPartido.set(clave, a);
    }
  }
  const apariciones = [...porPartido.values()].sort((a, b) =>
    (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0)
    || String(b.fecha || '').localeCompare(String(a.fecha || ''))
    || Number(b.match_id) - Number(a.match_id));
  const jugoPartido = (a) => a.condicion === 'starter' || Number(a.minutos_exactos) > 0;
  const partidosJugados = apariciones.filter(jugoPartido).length;
  const temporadas = new Map();
  for (const a of apariciones) {
    const clave = a.temporada;
    if (!temporadas.has(clave)) temporadas.set(clave, { temporada: clave, orden: Number(a.temporada_orden) || 0, apariciones: [] });
    temporadas.get(clave).apariciones.push(a);
  }
  const listaTemporadas = [...temporadas.values()].sort((a, b) => b.orden - a.orden);
  const totalGoles = apariciones.reduce((n, a) => n + (Number(a.goles) || 0), 0);
  const totalAmarillas = apariciones.reduce((n, a) => n + (Number(a.amarillas) || 0), 0);
  const totalRojas = apariciones.reduce((n, a) => n + (Number(a.rojas) || 0), 0);
  const equiposDistintos = new Set(apariciones.map((a) => a.team_entry_id)).size;

  const etiquetaRol = (rol) => String(rol || '')
    .replace(/DEL\.\s*Campo/i, 'Delegado de campo')
    .replace(/DEL\.\s*Equipo/i, 'Delegado de equipo')
    .replace(/2[ºo]\s*Entrenador/i, 'Segundo entrenador');
  const tarjetasStaff = (titulo, filas) => {
    if (!filas.length) return null;
    const ordenadas = filas.slice().sort((a, b) =>
      (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0)
      || String(a.edicion || '').localeCompare(String(b.edicion || ''))
      || String(a.equipo || '').localeCompare(String(b.equipo || '')));
    return h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' }, h('h2', null, titulo), h('span', { class: 'sub' }, ordenadas.length + ' etapas')),
      h('div', { class: 'tabla-scroll' },
        h('table', { class: 'tabla' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col', class: 'eq' }, 'Temporada'),
            h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
            h('th', { scope: 'col', class: 'eq' }, 'Competición'),
            h('th', { scope: 'col', class: 'eq' }, 'Rol'),
            h('th', { scope: 'col' }, 'Partidos'))),
          h('tbody', null, ordenadas.map((s) => h('tr', null,
            h('td', { class: 'eq' }, s.temporada),
            h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
              escudo(s.equipo, '', { club_id: s.club_id, tiene_escudo: true }),
              enlace('/equipo/' + s.equipo_id, null, s.equipo))),
            h('td', { class: 'eq' }, enlace('/competicion/' + s.grupo_id, null, s.edicion + ' · ' + s.grupo)),
            h('td', { class: 'eq' }, etiquetaRol(s.rol)),
            h('td', null, s.partidos ?? '—')))))));
  };
  const staffEntrenador = staffTodos.filter((s) => /entrenador|coach|manager/i.test(s.rol || '') && !/porter/i.test(s.rol || ''));
  const staffDelegado = staffTodos.filter((s) => /delegad|del\./i.test(s.rol || ''));
  const staffOtros = staffTodos.filter((s) => !staffEntrenador.includes(s) && !staffDelegado.includes(s));

  const tarjetasTemporada = listaTemporadas.map((t) => {
    const tramosMap = new Map();
    for (const a of t.apariciones) {
      const clave = String(a.team_entry_id);
      if (!tramosMap.has(clave)) {
        tramosMap.set(clave, {
          equipo: a.equipo, equipoId: a.team_entry_id, club: a.club, clubId: a.club_id,
          edicion: a.edicion, grupo: a.grupo, grupoId: a.grupo_id,
          partidos: new Set(), jugados: new Set(), titulares: 0, goles: 0, amarillas: 0, rojas: 0,
          minutos: null, minutosFiables: null,
        });
      }
      const tr = tramosMap.get(clave);
      tr.partidos.add(a.match_id);
      if (jugoPartido(a)) tr.jugados.add(a.match_id);
      if (a.condicion === 'starter') tr.titulares += 1;
      tr.goles += Number(a.goles) || 0;
      tr.amarillas += Number(a.amarillas) || 0;
      tr.rojas += Number(a.rojas) || 0;
      if (tr.minutos === null && a.minutos_exactos !== null && a.minutos_exactos !== undefined) {
        tr.minutos = Number(a.minutos_exactos);
        tr.minutosFiables = a.minutos_fiables;
      }
    }
    const tramos = [...tramosMap.values()].sort((a, b) => b.partidos.size - a.partidos.size);
    const filas = tramos.map((tr) => h('tr', null,
      h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
        escudo(tr.equipo, '', { club_id: tr.clubId, tiene_escudo: true }),
        enlace('/equipo/' + tr.equipoId, null, tr.equipo))),
      h('td', { class: 'eq' }, enlace('/competicion/' + tr.grupoId, null, tr.edicion + ' · ' + tr.grupo)),
      h('td', null, tr.jugados.size),
      h('td', null, tr.titulares),
      h('td', null, tr.minutos !== null && tr.minutosFiables !== false ? tr.minutos + "'" : '—'),
      h('td', { class: 'pts' }, tr.goles),
      h('td', null, tr.amarillas + ' / ' + tr.rojas)));
    const totales = tramos.reduce((acc, tr) => {
      acc.partidos += tr.jugados.size; acc.goles += tr.goles; acc.amarillas += tr.amarillas; acc.rojas += tr.rojas;
      return acc;
    }, { partidos: 0, goles: 0, amarillas: 0, rojas: 0 });
    const detallePartidos = t.apariciones.slice().sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || ''))).map((a) =>
      h('tr', null,
        h('td', { class: 'eq' }, fechaCorta(a.fecha || '')),
        h('td', { class: 'eq' }, enlace('/equipo/' + a.team_entry_id, null, a.equipo)),
        h('td', null, a.condicion === 'starter' ? 'Titular' : a.condicion === 'substitute' ? 'Suplente' : 'Convocado'),
        h('td', null, Number(a.goles) || 0),
        h('td', null, (Number(a.amarillas) || 0) + ' / ' + (Number(a.rojas) || 0)),
        h('td', { class: 'eq' }, enlace('/partido/' + a.match_id, { class: 'enlace-ver' }, 'Ver partido'))));
    return h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' },
        h('h2', null, 'Temporada ' + t.temporada),
        h('span', { class: 'sub' }, totales.partidos + ' partidos · ' + totales.goles + ' goles · ' + totales.amarillas + ' amarillas · ' + totales.rojas + ' rojas')),
      h('div', { class: 'tabla-scroll' },
        h('table', { class: 'tabla' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
            h('th', { scope: 'col', class: 'eq' }, 'Competición'),
            h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'Titular'),
            h('th', { scope: 'col' }, 'Minutos'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col' }, 'A / R'))),
          h('tbody', null, filas))),
      h('details', { class: 'temporada-partidos' },
        h('summary', null, 'Convocatorias de la temporada (' + t.apariciones.length + ')'),
        h('div', { class: 'tabla-scroll' },
          h('table', { class: 'tabla' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col', class: 'eq' }, 'Fecha'),
              h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
              h('th', { scope: 'col', class: 'eq' }, 'Rol'),
              h('th', { scope: 'col' }, 'Goles'),
              h('th', { scope: 'col' }, 'A / R'),
              h('th', { scope: 'col', class: 'eq' }, ''))),
            h('tbody', null, detallePartidos)))));
  });

  const bloques = [
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, nombre)),
    h('section', { class: 'tarjeta tarjeta-pad' },
      h('div', { class: 'u-flex-wrap-lg' },
        escudo(nombre, 'escudo-grande-xl'),
        h('div', null,
          h('h1', null, nombre),
          h('p', { class: 'sub u-mt-4' },
            [
              listaTemporadas.length ? listaTemporadas.length + ' temporadas como jugador' : null,
              equiposDistintos ? equiposDistintos + ' equipos' : null,
              partidosJugados ? partidosJugados + ' partidos jugados' : null,
              apariciones.length > partidosJugados ? (apariciones.length - partidosJugados) + ' convocatorias sin jugar' : null,
              staffEntrenador.length ? staffEntrenador.length + ' etapas como entrenador' : null,
              staffDelegado.length ? staffDelegado.length + ' etapas como delegado' : null,
            ].filter(Boolean).join(' · '))))),
  ];
  if (apariciones.length) {
    bloques.push(h('div', { class: 'dato-rejilla' },
      [['Temporadas', listaTemporadas.length], ['Equipos', equiposDistintos], ['Partidos jugados', partidosJugados], ['Convocatorias', apariciones.length],
        ['Goles', totalGoles], ['Amarillas', totalAmarillas], ['Rojas', totalRojas]]
        .map(([k, v]) => h('div', { class: 'dato' }, h('strong', null, v), h('span', null, k)))));
  }
  const bloqueEntrenador = tarjetasStaff('Como entrenador', staffEntrenador);
  const bloqueDelegado = tarjetasStaff('Como delegado', staffDelegado);
  const bloqueOtros = tarjetasStaff('Cuerpo técnico', staffOtros);
  if (tarjetasTemporada.length) {
    bloques.push(h('h2', null, 'Como jugador'));
    bloques.push(...tarjetasTemporada);
  }
  if (bloqueEntrenador) bloques.push(bloqueEntrenador);
  if (bloqueDelegado) bloques.push(bloqueDelegado);
  if (bloqueOtros) bloques.push(bloqueOtros);
  cont.appendChild(h('div', { class: 'pila' }, ...bloques));
}
function vistaGuardados(cont) {
  vacia(cont);
  ponTitulo('Guardados — Fondo Popular');
  const g = leeGuardados();
  const bloque = (titulo, tipo, lista, crearEnlace) => h('section', null,
    h('h2', null, titulo),
    lista.length ? h('div', { class: 'tarjeta u-mt-8' }, lista.map((item) => {
      const contenido = [h('span', null, h('strong', null, crearEnlace.texto(item)), h('span', { class: 'sub u-block' }, crearEnlace.contexto(item))),
        h('button', {
          type: 'button', class: 'boton-fantasma',
          onclick: () => { toggleGuardado(tipo, item); vistaGuardados(cont); },
        }, 'Quitar')];
      return h('div', { class: 'resultado-busqueda' },
        enlace(crearEnlace.ruta(item), { class: 'u-flex-col' }, contenido.slice(0, 1)),
        contenido[1]);
    })) : h('div', { class: 'tarjeta tarjeta-pad u-mt-8' }, h('p', { class: 'muted' }, 'No hay nada guardado todavía.')));
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Guardados')),
    h('h1', null, 'Guardados'),
    h('p', { class: 'sub' }, 'Se guardan en este navegador, sin cuenta ni cookies.'),
    bloque('Competiciones', 'competiciones', g.competiciones, {
      texto: (x) => x.edicion || 'Competición',
      contexto: (x) => [x.edicion, x.grupo, x.federacion ? (FED[x.federacion] || x.federacion) : '', x.temporada].filter(Boolean).join(' · '),
      ruta: (x) => '/competicion/' + x.grupo_id,
    }),
    bloque('Equipos', 'equipos', g.equipos, {
      texto: (x) => x.equipo || 'Equipo',
      contexto: (x) => [x.edicion, x.federacion ? (FED[x.federacion] || x.federacion) : ''].filter(Boolean).join(' · '),
      ruta: (x) => '/equipo/' + x.equipo_id,
    })));
}

async function despacha(ruta, cont, token) {
  if (ruta.tipo === 'inicio') return vistaInicio(cont, token, ruta);
  if (ruta.tipo === 'competiciones') return vistaCompeticiones(cont, token, ruta);
  if (ruta.tipo === 'competicion') return vistaCompeticion(cont, token, ruta);
  if (ruta.tipo === 'partido') return vistaPartido(cont, token, ruta);
  if (ruta.tipo === 'proximos') return vistaProximos(cont, token, ruta);
  if (ruta.tipo === 'calendario') return vistaCalendario(cont, token, ruta);
  if (ruta.tipo === 'buscar') return vistaBuscar(cont, token, ruta);
  if (ruta.tipo === 'equipo') return vistaEquipo(cont, token, ruta);
  if (ruta.tipo === 'jugador') return vistaJugador(cont, token, ruta);
  if (ruta.tipo === 'club') return vistaClub(cont, token, ruta);
  if (ruta.tipo === 'guardados') return vistaGuardados(cont);
  cont.appendChild(h('div', { class: 'pila' },
    h('h1', null, 'Página no encontrada'),
    h('p', { class: 'muted' }, 'La dirección no existe o el enlace está roto.'),
    enlace('/', { class: 'boton u-self-start' }, 'Volver al inicio')));
}

let tokenRender = 0;
async function render() {
  const app = document.getElementById('app');
  if (!app) return;
  const ruta = parseHash();
  const token = ++tokenRender;
  MODO_INSTANTANEA = null;
  const main = h('main', { id: 'contenido', class: 'pagina' });
  const activo = ruta.tipo === 'competicion' ? 'competiciones' : ruta.tipo;
  app.replaceChildren(crearCabecera(activo, ruta.tipo === 'buscar' ? (ruta.params.get('q') || '') : ''), main, crearPie());
  window.scrollTo(0, 0);
  try {
    await despacha(ruta, main, token);
    if (token === tokenRender && MODO_INSTANTANEA) {
      const sello = typeof MODO_INSTANTANEA === 'string' ? ' · datos de ' + MODO_INSTANTANEA : '';
      main.prepend(h('div', { class: 'aviso u-mb-12', role: 'status' },
        'El servidor no responde ahora mismo: se muestra la copia estática de respaldo' + sello + '.'));
    }
  } catch (e) {
    if (token !== tokenRender) return;
    vacia(main);
    const noExiste = e && e.status === 404;
    ponTitulo(noExiste ? 'No encontrado — Fondo Popular' : 'Sin conexión — Fondo Popular');
    main.appendChild(h('div', { class: 'pila' },
      h('h1', null, noExiste ? 'No se ha encontrado esa página' : 'No se pudo cargar la página'),
      aviso(noExiste ? 'La competición, el partido o la ficha no existe o no está publicada.' : 'El servicio de datos no ha respondido o hay un problema de conexión. Vuelve a intentarlo en unos segundos.', noExiste ? 'info' : 'error'),
      h('button', { type: 'button', class: 'boton u-self-start', onclick: () => render() }, 'Reintentar')));
  }
}
function navega(ruta) {
  const destino = '#' + ruta;
  if (location.hash === destino) render();
  else location.hash = destino;
}
function init() {
  aplicaTema();
  const salto = document.querySelector('.saltar');
  if (salto) salto.addEventListener('click', (ev) => {
    ev.preventDefault();
    const m = document.getElementById('contenido');
    if (m) { m.setAttribute('tabindex', '-1'); m.focus(); }
  });
  window.addEventListener('hashchange', render);
  render();
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseHash, qs, normaliza, iniciales, pct, sumaDias, fechaCorta, fechaIsoCorta, diaMadrid, parseId, horaValida, numeroFinito, normalizaMatriz, normalizaTerna, reparteAnchos, claseAlturaBarra, claseCalorMatriz, prediccionMini, agruparCompeticiones, destacadosPorTemporada, filtraResultadosBusqueda, esJugado, etiquetaTerritorioPartido, nombreBonito, recursoInstantanea, TIPOS_BUSQUEDA };
}
