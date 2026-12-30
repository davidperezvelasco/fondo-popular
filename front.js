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
/* Un portal por federación: mismo programa, una carpeta cada uno (ver genera-html.mjs). Dentro de un portal todo
 * (buscador, competiciones, calendario, guardados) queda en su federación; la dirección general sirve las dos. */
const CANTERA = [
  ['Juvenil', { cat: 'juvenil' }], ['Cadete', { cat: 'cadete' }], ['Infantil', { cat: 'infantil' }],
  ['Alevín', { cat: 'alevin' }], ['Benjamín', { cat: 'benjamin' }], ['Prebenjamín', { cat: 'prebenjamin' }],
];
const PORTALES = {
  'castilla-leon': {
    codigo: 'castilla-leon', slug: 'castilla-y-leon', nombre: 'Castilla y León',
    entrada: 'Resultados, clasificaciones, actas y calendario de las nueve provincias, de prebenjamín a aficionados.',
    divisiones: {},
    bloques: [
      ['Por provincia', ['Ávila', 'Burgos', 'León', 'Palencia', 'Salamanca', 'Segovia', 'Soria', 'Valladolid', 'Zamora'].map((p) => [p, { prov: p }])],
      ['Aficionados', [
        ['Tercera Federación', { cat: 'aficionados', div: 'tercera-federacion' }],
        ['Primera Regional', { cat: 'aficionados', div: 'primera-regional' }],
        ['Primera Provincial', { cat: 'aficionados', div: 'primera-provincial' }],
        ['Segunda Provincial', { cat: 'aficionados', div: 'segunda-provincial' }],
        ['Tercera Provincial', { cat: 'aficionados', div: 'tercera-provincial' }],
      ]],
      ['Fútbol base', [['Liga Nacional Juvenil', { div: 'liga-nacional' }], ...CANTERA]],
      ['Femenino y sala', [['Fútbol femenino', { genero: 'femenina' }], ['Fútbol sala', { mod: 'sala' }]]],
    ],
  },
  extremadura: {
    codigo: 'extremadura', slug: 'extremadura', nombre: 'Extremadura',
    entrada: 'Resultados, clasificaciones, actas y calendario de Primera y Segunda Extremeña, fútbol base, femenino y sala.',
    /* La federación extremeña no llama «regional» a sus divisiones. */
    divisiones: { 'primera-regional': 'Primera Extremeña', 'segunda-regional': 'Segunda Extremeña' },
    bloques: [
      ['Aficionados', [
        ['Tercera Federación', { cat: 'aficionados', div: 'tercera-federacion' }],
        ['Primera Extremeña', { cat: 'aficionados', div: 'primera-regional' }],
        ['Segunda Extremeña', { cat: 'aficionados', div: 'segunda-regional' }],
      ]],
      ['Fútbol base', [['División de Honor', { div: 'division-honor' }], ...CANTERA]],
      ['Femenino, sala y copas', [['Fútbol femenino', { genero: 'femenina' }], ['Fútbol sala', { mod: 'sala' }], ['Copas', { ambito: 'copa' }]]],
    ],
  },
};
const CON_PAGINA = typeof document !== 'undefined' && Boolean(document.documentElement);
const PORTAL = (CON_PAGINA && PORTALES[(document.documentElement.dataset || {}).federacion]) || null;
/* Avisos push sin cuenta (R5): piloto sólo en Pages y con el service worker en la raíz de la web. */
const ORIGEN_PUSH = 'https://davidperezvelasco.github.io';
const VAPID_PUBLICA_AVISOS = 'BLJaq2YbbTACIZzifZKVRuUwTHSUxBXnggTZCO42wxaxEk3wRrznbZJDBVzqCjSHEMJmU-lchVwkJM_lEkZF3u8';
/* Raíz de la web (la carpeta de front.js): vale igual en Pages (/fondo-popular/) y en el servidor (/). */
const BASE_APP = CON_PAGINA && document.currentScript && document.currentScript.src
  ? new URL('.', document.currentScript.src).href : './';
function enBase(ruta) { return BASE_APP + String(ruta).replace(/^\.\//, ''); }
function urlPortal(codigo, ruta = '/') {
  const p = PORTALES[codigo];
  return BASE_APP + (p ? p.slug + '/' : '') + (ruta && ruta !== '/' ? '#' + ruta : '');
}
/* En qué portal se abre una dirección general: sólo si pide una federación concreta. */
function rutaConPortal(ruta) {
  if (!['competiciones', 'proximos', 'calendario', 'buscar', 'campos'].includes(ruta.tipo)) return null;
  const fed = ruta.params.get('fed');
  if (!PORTALES[fed]) return null;
  const params = new URLSearchParams(ruta.params);
  params.delete('fed');
  return { fed, ruta: '/' + ruta.tipo + qs(Object.fromEntries(params)) };
}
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
  debutantes: 'Debutantes',
  zagalin: 'Zagalín',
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
const COMARCAS_PROVINCIA = { bierzo: 'León', ponferrada: 'León', benavente: 'Zamora' };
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
  if (!salida.length) {
    const grupo = ' ' + normaliza(g.grupo).replace(/[^a-z]+/g, ' ') + ' ';
    const comarca = Object.keys(COMARCAS_PROVINCIA).find((c) => grupo.includes(' ' + c + ' '));
    if (comarca) salida.push(COMARCAS_PROVINCIA[comarca]);
  }
  if (!salida.length && g.provincia) salida.push(g.provincia);
  return salida;
}
function categoriaDe(g) {
  if (g.categoria && g.categoria !== 'desconocida') return g.categoria;
  const t = normaliza([g.edicion || '', g.grupo || ''].join(' '));
  /* Categorías con nombre propio: cuentan sólo si la edición las dice con todas las letras. */
  const propia = /\b(?:debutantes?|zagalin(?:es)?)\b/.exec(normaliza(g.edicion || ''));
  if (propia) return propia[0].startsWith('zagalin') ? 'zagalin' : 'debutantes';
  if (t.includes('femenin')) return 'femenina';
  for (const [k, v] of [['prebenjamin', 'prebenjamin'], ['benjamin', 'benjamin'], ['alevin', 'alevin'],
    ['infantil', 'infantil'], ['cadete', 'cadete'], ['juvenil', 'juvenil'], ['veterano', 'veteranos'], ['aficionad', 'aficionados']]) {
    if (t.includes(k)) return v;
  }
  return 'desconocida';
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
/* Sin «desconocida»: lo que no consta se omite, no se rotula. */
const ETIQUETAS_MODALIDAD = { sala: 'Fútbol Sala', futbol8: 'Fútbol 8', futbol7: 'Fútbol 7', futbol11: 'Fútbol 11' };
const ETIQUETAS_GENERO = { femenina: 'Femenino', masculina: 'Masculino', mixta: 'Mixto' };
const SIN_DATO = ['', 'desconocida', 'desconocido', 'otras', 'otros'];
function generoDe(g) {
  if (ETIQUETAS_GENERO[g.genero]) return g.genero;
  return categoriaDe(g) === 'femenina' ? 'femenina' : '';
}
/* «primera-provincial», «segunda-regional»…: lo que la gente busca. Lo que no consta es ''. */
function nivelDe(g) {
  const d = divisionDe(g);
  if (SIN_DATO.includes(d)) return '';
  const a = ambitoDe(g);
  return ['primera', 'segunda', 'tercera', 'cuarta'].includes(d) && ['provincial', 'regional'].includes(a) ? d + '-' + a : d;
}
function nivelCoincide(nivel, pedido) {
  return nivel === pedido || (['primera', 'segunda', 'tercera', 'cuarta'].includes(pedido) && nivel.startsWith(pedido + '-'));
}
const FECHA_SUSPENSION_COVID = '2020-03-12';
const TEXTO_NO_DISPUTADO_COVID = 'No disputado · competición suspendida por la COVID-19';
const TEXTO_CATEGORIA_SIN_RESULTADOS = 'La federación no publica resultados de esta categoría';
const PALABRA_ZAGALIN = /(^|[^a-z])zagalin(es)?([^a-z]|$)/;
const PLAYOFF_O_ASCENSO = /(play[- ]?off|fase (final )?(de )?ascenso|promocion (de )?ascenso)/;
function esEdicionZagalin(categoria, edicion) {
  if (normaliza(categoria) === 'zagalin') return true;
  return PALABRA_ZAGALIN.test(normaliza(edicion));
}
function esCategoriaSinResultadosGrupo(g) {
  if (!g || typeof g !== 'object') return false;
  if (g.resultados_no_publicados === true) return true;
  if (g.resultados_no_publicados === false) return false;
  if (!esEdicionZagalin(g.categoria, g.edicion)) return false;
  if (g.partidos_con_resultado !== null && g.partidos_con_resultado !== undefined) {
    return Number(g.partidos_con_resultado) === 0;
  }
  return true;
}
function esCompeticionSuspendidaCovid(ctx) {
  if (!ctx || typeof ctx !== 'object') return false;
  if (ctx.suspendida_covid === false) return false;
  if (ctx.temporada !== '2019-20') return false;
  if (normaliza(ctx.ambito) === 'ascenso') return false;
  if (PLAYOFF_O_ASCENSO.test(normaliza(ctx.edicion))) return false;
  if (ctx.tiene_resultados_post_suspension === true) return false;
  return true;
}
function motivoSinResultado(p, ctx) {
  if (!p || typeof p !== 'object') return null;
  if (esJugado(p)) return null;
  if (p.goles_propios !== null && p.goles_propios !== undefined && p.goles_rival !== null && p.goles_rival !== undefined) return null;
  if (p.motivo_sin_resultado === 'categoria_sin_resultados') return 'categoria_sin_resultados';
  if (p.motivo_sin_resultado === 'suspendida_covid') {
    if (p.estado === 'played' || p.estado === 'administrative') return null;
    return 'suspendida_covid';
  }
  const c = { ...(ctx || {}), ...p };
  if (ctx && ctx.resultados_no_publicados === false && p.resultados_no_publicados == null) c.resultados_no_publicados = false;
  if (ctx && ctx.suspendida_covid === false && p.suspendida_covid == null) c.suspendida_covid = false;
  if (ctx && ctx.partidos_con_resultado !== undefined && ctx.partidos_con_resultado !== null && p.partidos_con_resultado == null) {
    c.partidos_con_resultado = ctx.partidos_con_resultado;
  }
  if (esCategoriaSinResultadosGrupo(c)) return 'categoria_sin_resultados';
  if (p.estado === 'played' || p.estado === 'administrative') return null;
  const f = fechaIsoCorta(p.fecha_prevista || p.fecha);
  if (!f || f < FECHA_SUSPENSION_COVID) return null;
  return esCompeticionSuspendidaCovid(c) ? 'suspendida_covid' : null;
}
function textoMotivoSinResultado(p, ctx) {
  const m = motivoSinResultado(p, ctx);
  if (m === 'suspendida_covid') return TEXTO_NO_DISPUTADO_COVID;
  if (m === 'categoria_sin_resultados') return TEXTO_CATEGORIA_SIN_RESULTADOS;
  return null;
}
function esPartidoPendiente(p, ctx) {
  if (!p || typeof p !== 'object') return false;
  if (esJugado(p)) return false;
  if (p.goles_propios !== null && p.goles_propios !== undefined && p.goles_rival !== null && p.goles_rival !== undefined) return false;
  return motivoSinResultado(p, ctx) === null;
}
const SIGLAS = ['judex', 'gonalpi', 'cf', 'cd', 'cdf', 'ud', 'uds', 'ad', 'sd', 'fc', 'ed', 'emf', 'cp', 'ce', 'ue', 'ef', 'ucd', 'udc', 'rsd', 'scd', 'rfef', 'fcylf', 'rfcylf', 'fs', 'sad'];
const CONECTORES = ['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a', 'al', 'para', 'por', 'con', 'sin', 'o', 'u'];
/* Números romanos hasta XXXIX. */
const ROMANO = /^(?=[ivx])x{0,3}(ix|iv|(v|)i{0,3})$/;
/* Palabras del reglamento que la fuente escribe sin tilde o con ella cambiada de sitio. Nada más se corrige. */
const TILDES = new Map(Object.entries({
  division: 'división', divisíon: 'división', federacion: 'federación', clasificacion: 'clasificación', edicion: 'edición',
  futbol: 'fútbol', alevin: 'alevín', benjamin: 'benjamín', prebenjamin: 'prebenjamín', zagalin: 'zagalín',
}));
function conTilde(palabra) {
  const bien = TILDES.get(palabra.toLowerCase());
  if (!bien) return palabra;
  return palabra[0] === palabra[0].toUpperCase() ? bien[0].toUpperCase() + bien.slice(1) : bien;
}
function nombreBonito(texto) {
  const s = String(texto ?? '').trim();
  if (!s) return '';
  const letras = s.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  if (!letras || letras !== letras.toUpperCase()) return s.replace(/[\p{L}]+/gu, conTilde);
  const capitaliza = (p) => (/^([a-záéíóúüñ]\.){2,}[a-záéíóúüñ]?$/.test(p) ? p.toUpperCase()
    : p.replace(/^([^a-záéíóúüñ]*)([a-záéíóúüñ])/, (m, pre, letra) => pre + letra.toUpperCase())
      .replace(/(\.|^[OD]['’])([a-záéíóúüñ])/g, (m, pre, letra) => pre + letra.toUpperCase()));
  const partes = s.replace(/([A-ZÁÉÍÓÚÜÑ]{4,})(\d+)/g, '$1 $2').toLowerCase().split(/(\s+|\/|-|,)/);
  let palabras = 0;
  let previa = '';
  return partes.map((p, i) => {
    if (!p || /^\s+$/.test(p) || p === '/' || p === '-' || p === ',') return p;
    const limpia = p.replace(/^[^a-záéíóúüñ0-9]+|[^a-záéíóúüñ0-9]+$/g, '');
    const antes = previa;
    const primera = palabras === 0;
    previa = limpia;
    palabras += 1;
    if (ROMANO.test(limpia) || SIGLAS.includes(limpia)) return p.toUpperCase();
    /* «C.D. DON BENITO A»: la letra del filial no es el conector «a». */
    if (!primera && limpia.length === 1 && i === partes.length - 1) return p.toUpperCase();
    /* Una letra suelta que nombra un grupo («GRUPO A», «A/E») va en mayúscula aunque parezca conector. */
    if (limpia.length === 1 && (['grupo', 'subgrupo'].includes(antes) || partes[i - 1] === '/' || partes[i + 1] === '/')) return p.toUpperCase();
    return !primera && CONECTORES.includes(p) ? p : capitaliza(conTilde(p));
  }).join('');
}
/* Los grupos llegan como «Primera - Salamanca»: «Primera» es la fase, no la división, y confunde.
 * Sólo se conserva la fase cuando la competición tiene de verdad varias. */
const PREFIJO_FASE = /^\s*(primera|segunda|tercera|cuarta|[uúUÚ]nic[ao]|final)(\s+fase)?\s+-\s+(.+?)\s*$/i;
const FASES = new Map();
function claveEdicion(edicion, temporada) { return normaliza(edicion) + '|' + (temporada || ''); }
function indexaFases(grupos) {
  FASES.clear();
  for (const g of grupos || []) {
    const m = PREFIJO_FASE.exec(String(g.grupo || ''));
    const clave = claveEdicion(g.edicion, g.temporada);
    if (!FASES.has(clave)) FASES.set(clave, new Set());
    FASES.get(clave).add(m ? normaliza(m[1]) : '');
  }
}
/* «León Grupo 2 (EL BIERZO)»: sólo los tramos escritos enteros en mayúsculas pasan a tipo título. */
function sinGritos(texto) {
  return nombreBonito(texto).replace(/(?<!\p{L})\p{Lu}[\p{Lu}.]*(?:\s+\p{Lu}[\p{Lu}.]*)*(?!\p{L})/gu,
    (tramo) => (/\p{Lu}{4}/u.test(tramo) ? nombreBonito(tramo) : tramo));
}
const TILDES_GRUPO = { Avila: 'Ávila', Caceres: 'Cáceres', Leon: 'León', Unica: 'Única', Unico: 'Único', unico: 'único' };
function nombreGrupo(grupo, ctx = null) {
  const sinFase = String(grupo ?? '').replace(/^\s*fase\s+[uú]nica\s+-\s+/i, '');
  return grupoLegible(sinFase, ctx).replace(/(?<!\p{L})(Avila|Caceres|Leon|Unica|Unico|unico)(?!\p{L})/gu, (p) => TILDES_GRUPO[p]);
}
function grupoLegible(grupo, ctx) {
  const texto = String(grupo ?? '').trim();
  const m = PREFIJO_FASE.exec(texto);
  if (!m) return /^[uúUÚ]nico$/i.test(texto) ? 'Grupo único' : sinGritos(texto);
  const fase = normaliza(m[1]).replace('unico', 'unica');
  let resto = m[3];
  if (/^[uúUÚ]nico$/i.test(resto)) resto = 'Grupo único';
  else if (/^([a-z]|\d{1,2}|[ivx]{1,5})(\s+\d{1,2})?$/i.test(resto)) resto = 'Grupo ' + resto.toUpperCase();
  else resto = sinGritos(resto);
  const fases = ctx ? FASES.get(claveEdicion(ctx.edicion, ctx.temporada)) : null;
  const varias = fases ? fases.size > 1 : !['primera', 'unica'].includes(fase);
  if (!varias || fase === 'unica') return resto;
  return m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() + ' fase · ' + resto;
}
/* Para los subtítulos que manda el buscador, tramo a tramo. */
function limpiaSubtitulo(texto) {
  return String(texto || '').split(' · ').map((x) => (PREFIJO_FASE.test(x) ? nombreGrupo(x) : x)).join(' · ');
}
function etiquetaDivision(v) {
  if (SIN_DATO.includes(v ?? '')) return '';
  if (PORTAL && PORTAL.divisiones[v]) return PORTAL.divisiones[v];
  const m = /^(primera|segunda|tercera|cuarta)-(provincial|regional)$/.exec(v);
  if (m) return m[1][0].toUpperCase() + m[1].slice(1) + ' ' + ETIQUETAS_AMBITO[m[2]];
  return ETIQUETAS_DIVISION[v] || v[0].toUpperCase() + v.slice(1);
}
function etiquetaAmbito(v) { return SIN_DATO.includes(v ?? '') ? '' : (ETIQUETAS_AMBITO[v] || v[0].toUpperCase() + v.slice(1)); }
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
/* En una temporada pasada el día sin año no dice cuándo fue. */
function fechaDeTemporada(v, temporada) {
  const iso = fechaIsoCorta(v);
  return fechaCorta(v) + (iso && temporada && temporada !== temporadaActual() ? ' ' + iso.slice(0, 4) : '');
}
function fechaCorta(v) {
  const iso = fechaIsoCorta(v);
  if (!iso) return 'Sin fecha';
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace('.', '');
}
/* El servidor manda 'AAAA-MM-DD'; si llega un instante con zona horaria, cuenta el día de Madrid
 * (las 22:00 UTC del sábado son ya el domingo). Sin zona, vale la parte de día. */
function fechaIsoCorta(v) {
  const t = String(v || '');
  const m = /^\d{4}-\d\d-\d\d/.exec(t);
  if (!m) return '';
  const zona = /^\d{4}-\d\d-\d\d[T ]\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d(:?\d\d)?)$/.test(t);
  if (zona) {
    const d = new Date(t.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));
    if (Number.isFinite(d.getTime())) return diaMadrid(d);
  }
  return m[0];
}
function fechaLarga(v) {
  const iso = fechaIsoCorta(v);
  if (!iso) return 'Sin fecha';
  const d = new Date(iso + 'T12:00:00Z');
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
function horaMadrid(ahora = new Date()) {
  return new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ahora);
}
/* ¿Ya ha pasado su hora de inicio? Sin hora, un partido de hoy no se da por empezado. */
function empezado(p, ahora = new Date()) {
  const dia = fechaIsoCorta(p.fecha_prevista || p.fecha);
  if (!dia) return false;
  const hoy = diaMadrid(ahora);
  if (dia !== hoy) return dia < hoy;
  const hora = horaValida(p.hora);
  return Boolean(hora) && hora.padStart(5, '0').slice(0, 5) <= horaMadrid(ahora);
}
/* «Fecha por confirmar» es un partido pendiente sin fecha; no es lo mismo que un dato perdido. */
function cuandoJuega(p) {
  const dia = fechaIsoCorta(p.fecha_prevista || p.fecha);
  if (!dia) return 'Fecha por confirmar';
  return fechaCorta(dia) + ' · ' + (horaValida(p.hora) || 'hora sin confirmar');
}
/* La jornada más próxima POR FECHA entre lo pendiente con pronóstico ({ jornada, fecha, aplazado }),
 * como elige el motor; por número sólo si nada tiene fecha. `null` si no queda nada. */
function jornadaPorFecha(candidatos, hoy) {
  const vivos = (candidatos || []).filter((c) => Number(c.jornada) > 0 && (!fechaIsoCorta(c.fecha) || fechaIsoCorta(c.fecha) >= hoy));
  const firmes = vivos.filter((c) => !c.aplazado);
  const lista = firmes.length ? firmes : vivos;
  if (!lista.length) return null;
  const clave = (c) => fechaIsoCorta(c.fecha) || '9999';
  return Number(lista.reduce((a, b) => (clave(b) < clave(a) || (clave(b) === clave(a) && Number(b.jornada) < Number(a.jornada)) ? b : a)).jornada);
}
/* La jornada de los pronósticos. Sin datos de pendientes (copia antigua): la siguiente a la última
 * terminada; está terminada cuando no le queda ningún partido por jugar (hoy, más adelante o sin fecha). */
function jornadaDePronostico(actual, partidos, hoy, pendientes, ctx) {
  if (pendientes && pendientes.length) {
    /* Lo que aún no tiene pronóstico en la jornada actual también cuenta, si tiene fecha por delante. */
    const sinPron = (partidos || []).filter((p) => esPartidoPendiente(p, ctx) && fechaIsoCorta(p.fecha)
      && !pendientes.some((c) => c.partido_id && Number(c.partido_id) === Number(p.partido_id)))
      .map((p) => ({ jornada: actual, fecha: p.fecha }));
    const porFecha = jornadaPorFecha([...pendientes, ...sinPron], hoy);
    if (porFecha) return porFecha;
  }
  const quedan = (partidos || []).some((p) => esPartidoPendiente(p, ctx) && (!fechaIsoCorta(p.fecha) || fechaIsoCorta(p.fecha) >= hoy));
  return quedan ? actual : actual + 1;
}
const TEXTO_RESOLUCION = 'El marcador publicado no coincide con los goles del acta; puede deberse a una resolución de la federación.';
function avisosMarcador(p) {
  return [
    p && p.marcador_en_revision === true ? h('span', { class: 'etiqueta-aviso' }, 'Marcador en revisión') : null,
    p && p.posible_resolucion === true ? h('span', { class: 'sub nota-marcador' }, TEXTO_RESOLUCION) : null,
  ];
}
function esFechaIsoValida(v) {
  const s = String(v || '').trim();
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + 'T12:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
function normalizaSemana(valor, hoy = diaMadrid()) {
  const base = esFechaIsoValida(valor) ? String(valor).trim() : (esFechaIsoValida(hoy) ? hoy : diaMadrid());
  const d = new Date(base + 'T12:00:00Z');
  const dia = d.getUTCDay();
  const lunes = sumaDias(base, dia === 0 ? -6 : 1 - dia);
  return {
    lunes,
    viernes: sumaDias(lunes, 4),
    sabado: sumaDias(lunes, 5),
    domingo: sumaDias(lunes, 6),
  };
}
function semanaAnterior(lunes) { return sumaDias(normalizaSemana(lunes).lunes, -7); }
function semanaSiguiente(lunes) { return sumaDias(normalizaSemana(lunes).lunes, 7); }
function esFinDeSemana(fechaIso, incluirViernes = false) {
  if (!esFechaIsoValida(fechaIso)) return false;
  const dia = new Date(fechaIso + 'T12:00:00Z').getUTCDay();
  return incluirViernes ? (dia === 5 || dia === 6 || dia === 0) : (dia === 6 || dia === 0);
}
function esPendienteDesignacion(nombre) {
  const t = normaliza(nombre);
  if (!t) return true;
  return /^(pendiente(\s+de)?\s+designaci[oó]n|sin\s+designar|por\s+designar|no\s+designado|sin\s+[aá]rbitro|pendiente)$/.test(t);
}
function etiquetaRolArbitro(rol) {
  const k = normaliza(rol).replace(/[\s_-]+/g, '');
  if (!k) return 'Árbitro';
  if (k === 'principal' || k === 'arbitroprincipal' || k === 'arbitro') return 'Principal';
  if (k === 'asistente1' || k === 'arbitroasistente1' || k === 'linier1') return 'Asistente 1';
  if (k === 'asistente2' || k === 'arbitroasistente2' || k === 'linier2') return 'Asistente 2';
  if (k === 'asistente' || k === 'arbitroasistente') return 'Asistente';
  if (k === 'cuarto' || k === 'cuartoarbitro') return 'Cuarto árbitro';
  if (k === 'cronometrador') return 'Cronometrador';
  const s = String(rol || '').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : 'Árbitro';
}
function arbitrosDePartido(p) {
  const salida = [];
  const vistos = new Set();
  const mete = (idCrudo, nombreCrudo, rolCrudo) => {
    const nombre = String(nombreCrudo || '').trim();
    if (!nombre || esPendienteDesignacion(nombre)) return;
    const id = parseId(idCrudo);
    const clave = id ? 'id:' + id : 'n:' + normaliza(nombre);
    if (vistos.has(clave)) return;
    vistos.add(clave);
    salida.push({ id, nombre: nombreBonito(nombre), rol: rolCrudo || '' });
  };
  if (Array.isArray(p && p.arbitros)) {
    for (const a of p.arbitros) {
      if (!a) continue;
      if (typeof a === 'string') mete(null, a, '');
      else mete(a.arbitro_id ?? a.persona_id ?? a.person_id ?? a.id, a.nombre ?? a.persona ?? a.arbitro, a.rol);
    }
  }
  if (p && p.arbitro) mete(p.arbitro_id, p.arbitro, p.rol);
  return salida;
}
function normalizaPartidoAgenda(p) {
  if (!p || typeof p !== 'object') return null;
  const gl = p.goles_local !== undefined ? p.goles_local : p.gl;
  const gv = p.goles_visitante !== undefined ? p.goles_visitante : p.gv;
  const fecha = fechaIsoCorta(p.fecha || p.fecha_prevista);
  const hora = horaValida(p.hora);
  const matchId = parseId(p.match_id ?? p.partido_id);
  const campoId = parseId(p.campo_id ?? p.venue_id);
  const calidad = p.calidad_acta ?? p.calidad ?? null;
  return {
    ...p,
    match_id: matchId,
    partido_id: matchId,
    fecha,
    hora: hora || null,
    goles_local: gl === undefined ? null : gl,
    goles_visitante: gv === undefined ? null : gv,
    campo_id: campoId,
    campo: p.campo ? String(p.campo).trim() : '',
    calidad_acta: calidad,
    tiene_acta: Boolean(p.tiene_acta) || (Boolean(calidad) && calidad !== 'unavailable'),
    arbitrosLista: arbitrosDePartido(p),
  };
}
function estadoPartidoAgenda(p) {
  const n = normalizaPartidoAgenda(p);
  if (!n) return 'Sin datos';
  return estadoPartido(n);
}
function agrupaAgendaPorDia(partidos, { soloFinde = false } = {}) {
  const lista = (Array.isArray(partidos) ? partidos : []).map(normalizaPartidoAgenda).filter(Boolean);
  const filtrados = soloFinde ? lista.filter((p) => esFinDeSemana(p.fecha, false)) : lista;
  const mapa = new Map();
  for (const p of filtrados) {
    const clave = p.fecha || 'sin-fecha';
    if (!mapa.has(clave)) mapa.set(clave, []);
    mapa.get(clave).push(p);
  }
  const claves = [...mapa.keys()].sort((a, b) => {
    if (a === 'sin-fecha') return 1;
    if (b === 'sin-fecha') return -1;
    return a.localeCompare(b);
  });
  return claves.map((fecha) => ({
    fecha: fecha === 'sin-fecha' ? '' : fecha,
    esFinde: fecha !== 'sin-fecha' && esFinDeSemana(fecha, true),
    partidos: mapa.get(fecha).slice().sort((a, b) =>
      claveMomento(a).localeCompare(claveMomento(b))
      || String(a.local || '').localeCompare(String(b.local || ''), 'es')),
  }));
}
function detectaSolapamientosCampo(partidos) {
  const conteo = new Map();
  for (const raw of Array.isArray(partidos) ? partidos : []) {
    const p = normalizaPartidoAgenda(raw);
    if (!p || !p.fecha || !p.hora) continue;
    const clave = p.fecha + '|' + p.hora.slice(0, 5);
    conteo.set(clave, (conteo.get(clave) || 0) + 1);
  }
  const solapados = new Set();
  for (const [k, n] of conteo) if (n >= 2) solapados.add(k);
  return solapados;
}
const PROVINCIAS_PORTAL = {
  'castilla-leon': new Set(['avila', 'burgos', 'leon', 'palencia', 'salamanca', 'segovia', 'soria', 'valladolid', 'zamora']),
  extremadura: new Set(['badajoz', 'caceres']),
};
function campoEnPortal(campo, portalCodigo) {
  if (!portalCodigo || !PROVINCIAS_PORTAL[portalCodigo]) return true;
  if (campo && campo.federacion && PORTALES[campo.federacion]) return campo.federacion === portalCodigo;
  const prov = normaliza(campo && campo.provincia);
  if (!prov) return true;
  return PROVINCIAS_PORTAL[portalCodigo].has(prov);
}
function claveUbicacionCampo(campo) {
  if (!campo || typeof campo !== 'object') return '';
  const lat = numeroFinito(campo.lat);
  const lon = numeroFinito(campo.lon ?? campo.lng);
  if (lat === null || lon === null || lat < -90 || lat > 90 || lon < -180 || lon > 180) return '';
  return lat.toFixed(5) + ',' + lon.toFixed(5);
}
function agrupaCamposPorUbicacion(campos) {
  const mapa = new Map();
  for (const c of Array.isArray(campos) ? campos : []) {
    const clave = claveUbicacionCampo(c);
    if (!clave) continue;
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave,
        lat: numeroFinito(c.lat),
        lon: numeroFinito(c.lon ?? c.lng),
        campos: [],
      });
    }
    mapa.get(clave).campos.push(c);
  }
  const grupos = [];
  for (const g of mapa.values()) {
    g.campos.sort((a, b) => (numeroFinito(b.partidos) ?? -1) - (numeroFinito(a.partidos) ?? -1)
      || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'));
    const lider = g.campos[0];
    let partidosTotal = 0;
    let conDatoPartidos = 0;
    let aproximada = false;
    for (const c of g.campos) {
      const p = numeroFinito(c.partidos);
      if (p !== null) { partidosTotal += p; conDatoPartidos += 1; }
      if (c.aproximada) aproximada = true;
    }
    const municipio = g.campos.map((c) => c.municipio).find(Boolean) || '';
    const provincia = g.campos.map((c) => c.provincia).find(Boolean) || '';
    const ubicacion = sinRepetidos(municipio, provincia);
    g.lat = numeroFinito(lider.lat);
    g.lon = numeroFinito(lider.lon ?? lider.lng);
    g.partidosTotal = conDatoPartidos ? partidosTotal : null;
    g.municipio = municipio;
    g.provincia = provincia;
    g.aproximada = aproximada;
    g.etiqueta = g.campos.length === 1
      ? lider.nombre + (ubicacion ? ' (' + ubicacion + ')' : '')
      : plural(g.campos.length, 'campo', 'campos') + (ubicacion ? ' en ' + ubicacion : '') + ' · ' + lider.nombre;
    grupos.push(g);
  }
  grupos.sort((a, b) => (b.partidosTotal ?? -1) - (a.partidosTotal ?? -1)
    || b.campos.length - a.campos.length
    || a.clave.localeCompare(b.clave));
  return grupos;
}
function filtraCamposMapa(campos, consulta = '', { provincia = '', portalCodigo = '' } = {}) {
  const tokens = normalizaFiltro(consulta).split(/\s+/).filter(Boolean);
  const provNorm = normaliza(provincia);
  return (Array.isArray(campos) ? campos : []).filter((c) => {
    if (!c || typeof c !== 'object') return false;
    if (portalCodigo && !campoEnPortal(c, portalCodigo)) return false;
    if (provNorm && normaliza(c.provincia) !== provNorm) return false;
    if (!tokens.length) return true;
    const texto = normalizaFiltro([c.nombre, c.municipio, c.provincia].filter(Boolean).join(' '));
    return tokens.every((t) => texto.includes(t));
  });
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
  if (partes.length === 1 && partes[0] === 'competiciones') return { ...base, tipo: 'competiciones' };
  if (partes.length === 1 && partes[0] === 'proximos') return { ...base, tipo: 'proximos' };
  if (partes.length === 1 && partes[0] === 'calendario') return { ...base, tipo: 'calendario' };
  if (partes.length === 1 && partes[0] === 'buscar') return { ...base, tipo: 'buscar' };
  if (partes.length === 1 && (partes[0] === 'guardados' || partes[0] === 'favoritos')) return { ...base, tipo: 'guardados' };
  if (partes.length === 1 && partes[0] === 'campos') {
    const campo = parseId(params.get('campo'));
    const semana = esFechaIsoValida(params.get('semana')) ? params.get('semana') : '';
    const vista = params.get('vista') === 'finde' ? 'finde' : 'semana';
    return { ...base, tipo: 'campos', campo, semana, vista };
  }
  if (partes.length === 2 && partes[0] === 'competicion') {
    const id = parseId(partes[1]);
    if (!id) return { ...base, tipo: 'noValida' };
    const tabRaw = params.get('tab');
    const tab = ['clasificacion', 'jornada', 'pronosticos', 'estadisticas', 'final'].includes(tabRaw) ? tabRaw : 'clasificacion';
    const jRaw = params.get('jornada');
    const jornada = jRaw && /^[1-9][0-9]{0,2}$/.test(jRaw) ? Number(jRaw) : null;
    const forma = params.get('forma') === '10' ? 10 : 5;
    return { ...base, tipo: 'competicion', id, tab, jornada, forma };
  }
  if (partes.length === 2 && (partes[0] === 'partido' || partes[0] === 'acta')) {
    const id = parseId(partes[1]);
    return id ? { ...base, tipo: 'partido', id } : { ...base, tipo: 'noValida' };
  }
  if (partes.length === 2 && ['equipo', 'jugador', 'club', 'arbitro', 'campo'].includes(partes[0])) {
    const id = parseId(partes[1]);
    if (!id) return { ...base, tipo: 'noValida' };
    if (partes[0] === 'arbitro' || partes[0] === 'campo') {
      const semana = esFechaIsoValida(params.get('semana')) ? params.get('semana') : '';
      const vista = params.get('vista') === 'finde' ? 'finde' : 'semana';
      return { ...base, tipo: partes[0], id, semana, vista };
    }
    return { ...base, tipo: partes[0], id };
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
  const vals = [a, b, c].map(numeroFinito);
  if (vals.includes(null)) return [null, null, null];
  const suma = vals.reduce((total, v) => total + (Number.isFinite(v) ? v : 0), 0);
  const factor = Number.isFinite(suma) && suma > 0 && suma <= 1.5 ? 100 : 1;
  return vals.map((v) => v * factor);
}

function pct(valor, decimales = 0) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const n = Number(valor);
  if (!Number.isFinite(n)) return '—';
  // «0 %» y «100 %» son sólo lo imposible y lo seguro, no lo que se redondea hasta ahí.
  const paso = 10 ** -decimales;
  if (n > 0 && n < paso / 2) return '<' + String(paso).replace('.', ',') + ' %';
  if (n < 100 && n >= 100 - paso / 2) return '>' + (100 - paso).toFixed(decimales).replace('.', ',') + ' %';
  return (decimales ? n.toFixed(decimales).replace('.', ',') : String(Math.round(n))) + ' %';
}
function iniciales(nombre) {
  const todas = String(nombre || '').replace(/["'()]/g, ' ').split(/\s+/).filter(Boolean);
  /* «C.D.», «de» o la letra del filial no distinguen a un equipo: todos saldrían con las mismas letras. */
  const propias = todas.filter((p) => {
    const limpia = p.replace(/\./g, '').toLowerCase();
    return limpia.length > 1 && !SIGLAS.includes(limpia) && !CONECTORES.includes(limpia);
  });
  const partes = propias.length ? propias : todas;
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
    correct: 'Completa', administrative: 'Administrativa', review: 'En revisión',
    partial: 'Incompleta', unavailable: 'No disponible',
  };
  return mapa[calidad] || (calidad ? String(calidad) : 'Sin acta');
}
function textoCategoria(c) {
  return SIN_DATO.includes(c ?? '') ? '' : (CATEGORIAS[c] || c[0].toUpperCase() + c.slice(1));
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
    s.grupos.sort((a, b) => nombreGrupo(a.grupo, a).localeCompare(nombreGrupo(b.grupo, b), 'es', { numeric: true }));
  }
  salida.sort((a, b) => String(a.federacion_nombre).localeCompare(String(b.federacion_nombre), 'es')
    || String(a.edicion).localeCompare(String(b.edicion), 'es', { numeric: true }));
  return salida;
}
function esJugado(m) {
  return m && m.goles_local !== null && m.goles_local !== undefined
    && m.goles_visitante !== null && m.goles_visitante !== undefined;
}
/* Búsqueda nominal separada por tipo y con filtro de contexto (federación,
 * temporada o equipo) para desempatar homónimos sin pedir campos nuevos:
 * usa titulo/subtitulo y, si el servidor los manda, federacion/temporada/equipo. */
const TIPOS_BUSQUEDA = ['equipo', 'club', 'jugador', 'competicion', 'arbitro', 'campo'];
/* «León» no puede casar con «Federación de Castilla y León»: el nombre de la federación sólo cuenta
 * si se escribe entero («Castilla y León») o por «Castilla» / «Extremadura». */
const FRASE_CYL = /\bcastilla( y)? leon\b/g;
function sinNombreFederacion(texto) {
  return texto.replace(FRASE_CYL, 'castilla').replace(/\b(real )?federacion (de castilla( de futbol|)|extremena de futbol)\b/g, ' ');
}
/* Un número sólo casa entero («2» no está en «2026»); una palabra, por su comienzo. */
function contienePalabra(texto, x) {
  return /^\d+$/.test(x) ? (' ' + texto + ' ').includes(' ' + x + ' ') : (' ' + texto).includes(' ' + x);
}
function consultaDe(q) {
  const limpia = normalizaFiltro(q);
  const soloCyl = new RegExp(FRASE_CYL.source).test(limpia);
  return { soloCyl, tokens: limpia.replace(FRASE_CYL, ' ').split(/\s+/).filter(Boolean) };
}
/* «segunda», «2ª» o «2a» piden una división, no cualquier texto con un 2 («2026-27», «Grupo 2»). */
const ORDINALES = { 1: 'primera', 2: 'segunda', 3: 'tercera', 4: 'cuarta' };
const ORDINAL = /\b(primera|segunda|tercera|cuarta)\b(?!\s+(fase|vuelta))/;
function conOrdinales(v) {
  return normaliza(v).replace(/\b([1-4])\s*\.?\s*ª/g, (_, n) => ORDINALES[n] + ' ').replace(/\b([1-4])a\b/g, (_, n) => ORDINALES[n]);
}
function coincideGrupo(g, q) {
  const consulta = conOrdinales(q);
  const pedido = (ORDINAL.exec(consulta) || [])[1];
  if (pedido) {
    const nivel = nivelDe(g);
    if (/^(primera|segunda|tercera|cuarta)(-|$)/.test(nivel) ? !nivel.startsWith(pedido)
      : !new RegExp('\\b' + pedido + '\\b').test(conOrdinales([g.edicion, g.grupo].join(' ')))) return false;
  }
  const { soloCyl, tokens } = consultaDe(pedido ? consulta.replace(ORDINAL, ' ') : consulta);
  if (soloCyl && g.federacion !== 'castilla-leon') return false;
  const temporada = /\b\d{4}\b|\b\d\d \d\d\b/.test(tokens.join(' ')) ? ' ' + normalizaFiltro(g.temporada) : '';
  const base = normalizaFiltro([g.edicion, g.grupo, nombreGrupo(g.grupo, g), textoCategoria(categoriaDe(g)), categoriaDe(g),
    ambitoDe(g), divisionDe(g), etiquetaDivision(nivelDe(g)), ETIQUETAS_MODALIDAD[modalidadDe(g)], ETIQUETAS_GENERO[generoDe(g)],
    provinciasDe(g).join(' '), g.federacion === 'castilla-leon' ? 'castilla' : g.federacion].filter(Boolean).join(' '));
  const texto = base + ' ' + (/\b3 federacion\b/.test(base) ? '3 division' : /\b3 division\b/.test(base) ? '3 federacion' : '') + temporada;
  return tokens.every((x) => contienePalabra(texto, x));
}
/* Cuántos grupos hay detrás de un acceso directo; con cero no se ofrece. */
function cuentaAtajo(grupos, f) {
  return (grupos || []).filter((g) => (!f.cat || categoriaDe(g) === f.cat) && (!f.div || nivelCoincide(nivelDe(g), f.div))
    && (!f.genero || generoDe(g) === f.genero) && (!f.mod || modalidadDe(g) === f.mod)
    && (!f.ambito || ambitoDe(g) === f.ambito) && (!f.prov || provinciasDe(g).includes(f.prov))).length;
}
function claveFiltroAtajo(f) {
  const filtro = f || {};
  return Object.keys(filtro).filter((k) => filtro[k] !== undefined && filtro[k] !== null && filtro[k] !== '')
    .sort().map((k) => k + ':' + filtro[k]).join('&');
}
function catalogoDe(cat, codigo) {
  if (!cat || !codigo) return cat;
  const grupos = (cat.grupos || []).filter((g) => g.federacion === codigo);
  const con = new Set(grupos.map((g) => g.temporada));
  return { ...cat, grupos, temporadas: (cat.temporadas || []).filter((t) => con.has(t)) };
}
function filtraResultadosBusqueda(filas, tipo, filtro) {
  const tipoVal = TIPOS_BUSQUEDA.includes(tipo) ? tipo : '';
  const { soloCyl, tokens } = consultaDe(filtro || '');
  return (filas || []).filter((r) => {
    if (tipoVal && r.tipo !== tipoVal) return false;
    const completo = normalizaFiltro([
      r.titulo, r.subtitulo, r.tipo, r.federacion_nombre, r.temporada, r.equipo, r.club, r.grupo,
    ].filter(Boolean).join(' '));
    const esCyl = r.federacion === 'castilla-leon' || new RegExp(FRASE_CYL.source).test(completo);
    if (soloCyl && !esCyl) return false;
    if (!tokens.length) return true;
    const texto = sinNombreFederacion(completo) + (r.federacion === 'castilla-leon' ? ' castilla' : ' ' + (r.federacion || ''));
    return tokens.every((x) => (/^\d+$/.test(x) ? contienePalabra(texto, x) : texto.includes(x)));
  });
}

/* Plural único: «1 partido», «2 partidos». El número va con separador de millares. */
function plural(n, uno, varios) {
  const v = Number(n);
  return (Number.isFinite(v) ? v.toLocaleString('es-ES') : String(n)) + ' ' + (v === 1 ? uno : varios);
}
/* Une contextos con « · » sin repetir tramos (la federación venía dos veces en los clubes). */
function sinRepetidos(...textos) {
  const vistos = new Set();
  return textos.flatMap((t) => String(t || '').split(' · ')).map((t) => t.trim()).filter((t) => {
    const k = normaliza(t);
    if (!k || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).join(' · ');
}
function fechaHora(iso) {
  const d = new Date(String(iso || ''));
  if (!iso || !Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
}
/* La temporada en curso empieza en julio. */
function temporadaActual() { return temporadaDe(diaMadrid()); }
function temporadaDe(diaIso) {
  const m = /^(\d{4})-(\d\d)/.exec(String(diaIso || ''));
  if (!m) return '';
  const a = Number(m[2]) >= 7 ? Number(m[1]) : Number(m[1]) - 1;
  return a + '-' + String((a + 1) % 100).padStart(2, '0');
}
/* Fila de la clasificación vigente, con el mismo criterio que la página de competición:
 * la oficial de la jornada actual si está publicada y, si no, la tabla de la competición. */
function filaVigente(comp, oficial, nombre, equipoId = null) {
  if (!comp) return null;
  const jornada = String(comp.jornada_actual || comp.complete_through_matchday || '');
  const delaJornada = oficial && Array.isArray(oficial[jornada]) && oficial[jornada].length ? oficial[jornada] : null;
  const filas = delaJornada || (Array.isArray(comp.tabla) ? comp.tabla : []);
  return filas.find((f) => equipoId && Number(f.equipo_id) === Number(equipoId))
    || filas.find((f) => normaliza(f.equipo) === normaliza(nombre)) || null;
}
/* La fila de la ficha de club que ya viene con la clasificación vigente: trae sus goles, aunque sean
 * desconocidos (null). Sin la propiedad es una respuesta antigua. */
function traeFilaVigente(f) { return f.goles_favor !== undefined; }
/* Goles «a:b», o «—» si no constan; un 0:0 con victorias o derrotas es un dato ausente, no un cero. */
function golesTexto(favor, contra, ganados, perdidos) {
  const sinDato = (x) => x === null || x === undefined;
  if (sinDato(favor) && sinDato(contra)) return '—';
  if ((Number(ganados) > 0 || Number(perdidos) > 0) && Number(favor) === 0 && Number(contra) === 0) return '—';
  return (favor ?? '—') + ':' + (contra ?? '—');
}
/* La tabla publicada de una jornada sólo es oficial si nada en sus filas dice que se ha reconstruido. */
function tablaOficial(filas) {
  return Array.isArray(filas) && filas.length > 0 && !filas.some((f) => /reconstru/i.test(f.origen || '')) ? filas : null;
}
function diferenciaTexto(favor, contra, ganados, perdidos) {
  const f = numeroFinito(favor), c = numeroFinito(contra);
  if (f === null || c === null || golesTexto(favor, contra, ganados, perdidos) === '—') return '—';
  return (f > c ? '+' : f < c ? '−' : '') + Math.abs(f - c);
}
/* Participación en un partido: 'si', 'no' o 'sin-dato'. Manda `entro` (true/false/null); las copias
 * antiguas no lo traen y entonces sólo consta la de los titulares (los minutos que acompañan a cada
 * aparición son los de la temporada, no los de ese partido). */
function participacion(a) {
  if (a.entro === true) return 'si';
  if (a.entro === false) return 'no';
  if (a.entro === undefined && a.condicion === 'starter') return 'si';
  return 'sin-dato';
}
/* Suma lo que consta; sin nada que sumar, un partido desconocido basta para no decir «0». */
function sumaSabida(lista, campo) {
  let total = 0; let hueco = false;
  for (const x of lista) { const n = numeroFinito(x[campo]); if (n === null) hueco = true; else total += n; }
  return total || (hueco ? null : 0);
}
/* Con goles en el marcador y ninguno en la plantilla, el acta no dice quién marcó: no son ceros. */
function hechosDePlantilla(plantilla, golesFavor) {
  const suma = (...campos) => plantilla.reduce((n, j) => n + campos.reduce((m, c) => m + (Number(j[c]) || 0), 0), 0);
  const goles = !(golesFavor > 0) || suma('goles', 'propias', 'propias_puerta') > 0;
  return { goles, tarjetas: goles || suma('amarillas', 'rojas') > 0 };
}
function enPropia(n) { return Number(n) > 0 ? Number(n) + ' en propia' : ''; }
function errorDeFechas(desde, hasta) {
  const valida = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(new Date(d + 'T12:00:00Z').getTime())
    && new Date(d + 'T12:00:00Z').toISOString().slice(0, 10) === d;
  if (!valida(desde) || !valida(hasta)) return 'Escribe dos fechas válidas.';
  if (desde > hasta) return 'La fecha «Desde» es posterior a «Hasta». Cambia una de las dos y vuelve a consultar.';
  return '';
}
/* Traduce un fallo de la API a un texto distinto para cada causa. */
function describeError(e, permisoRed = '') {
  const status = e && e.status;
  if (status === 404) return { tipo: 'no-existe', titulo: 'No se ha encontrado', texto: 'Lo que buscas no existe o no está publicado.' };
  if (status === 429) {
    const s = Number(e.reintentarEn) > 0 ? Math.ceil(Number(e.reintentarEn)) : 60;
    return { tipo: 'limite', titulo: 'Demasiadas peticiones', reintentarEn: s,
      texto: 'Has hecho muchas consultas seguidas. Vuelve a intentarlo en ' + s + ' s.' };
  }
  /* Si el servidor dice cuánto esperar, el botón de reintentar espera eso. */
  const pedida = Number(e && e.reintentarEn) > 0 ? Math.ceil(Number(e.reintentarEn)) : 0;
  const espera = pedida ? { reintentarEn: pedida } : {};
  if (status === 503) return { tipo: 'saturado', titulo: 'Servidor saturado', ...espera,
    texto: 'El servidor de datos está saturado o en mantenimiento. Reinténtalo en ' + (pedida ? pedida + ' s.' : 'unos segundos.') };
  if (status) return { tipo: 'servidor', titulo: 'Fallo del servidor', ...espera,
    texto: 'El servidor de datos ha respondido con un error (' + status + '). Reinténtalo más tarde.' };
  if (!(e && e.red)) return { tipo: 'pagina', titulo: 'No se ha podido mostrar', texto: 'Algo ha fallado al preparar esta página. Vuelve a intentarlo.' };
  if (permisoRed === 'denied') {
    return { tipo: 'permiso', titulo: 'El navegador ha bloqueado los datos',
      texto: 'Chrome tiene denegado el permiso de acceso a la red local para esta web y este equipo llega al servidor por la red privada. Actívalo en el icono junto a la dirección (Permisos del sitio) y recarga.' };
  }
  return { tipo: 'red', titulo: 'Sin conexión con el servidor de datos',
    texto: 'No ha habido respuesta. Comprueba tu conexión y reinténtalo.'
      + (permisoRed === 'prompt' ? ' Si este ordenador o móvil está en la red privada del servidor, acepta el permiso de «red local» que pide Chrome.' : '') };
}
/* ¿Es un cambio de filtro, pestaña o jornada de la misma vista? Entonces no se salta arriba. */
function conservaPosicion(previa, nueva) {
  if (!previa || !nueva || previa.tipo !== nueva.tipo || previa.id !== nueva.id) return false;
  if (nueva.tipo === 'noValida') return false;
  return (previa.params.get('pagina') || '1') === (nueva.params.get('pagina') || '1');
}
/* Totales de /api/buscar: `total` (número o por tipo) y `hayMas` son opcionales. */
function estadoBusqueda(resp) {
  const filas = resp && Array.isArray(resp.resultados) ? resp.resultados : [];
  const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  const crudo = objeto(resp && resp.totales) || objeto(resp && resp.totalPorTipo) || objeto(resp && resp.total) || {};
  const porTipo = {};
  for (const t of TIPOS_BUSQUEDA) { const n = numeroFinito(crudo[t]); if (n !== null) porTipo[t] = n; else if (/^\d+\+$/.test(String(crudo[t] ?? ''))) porTipo[t] = String(crudo[t]); }
  let total = resp && typeof resp.total !== 'object' ? numeroFinito(resp.total) : null;
  if (total === null && Object.keys(porTipo).length) total = Object.values(porTipo).reduce((a, b) => a + parseInt(b, 10), 0);
  if (total !== null && total < filas.length) total = null;
  const hayMas = resp && typeof resp.hayMas === 'boolean' ? resp.hayMas : total !== null && total > filas.length;
  const acotado = Boolean(resp && resp.totalAcotado) || Object.values(porTipo).some((v) => typeof v === 'string');
  return { mostrados: filas.length, total, porTipo, hayMas, acotado };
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
    else if (k === 'onclick' || k === 'onchange' || k === 'onsubmit' || k === 'oninput' || k === 'ontoggle') el.addEventListener(k.slice(2), v);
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
/* Las tablas anchas se desplazan dentro de su caja, también con el teclado. */
const CAJA_TABLA = { class: 'tabla-scroll', tabindex: '0', role: 'group', 'aria-label': 'Tabla desplazable' };
function vacia(el) { while (el.firstChild) el.removeChild(el.firstChild); }
/* La pestaña activa se deja entera a la vista moviendo sólo el carril horizontal, nunca la página. */
const PESTANAS_CON_SCROLL = new WeakSet();
function situaPestanaActiva(caja) {
  if (!caja) return false;
  const nav = /(^|\s)pestanas(\s|$)/.test(caja.className || '')
    ? caja
    : (caja.querySelector ? caja.querySelector('nav.pestanas') : null);
  if (!nav) return false;
  const enlaces = nav.querySelectorAll ? [...nav.querySelectorAll('a')] : [];
  const activa = enlaces.find((x) => /(^|\s)activa(\s|$)/.test(x.className || ''));
  const clase = (nombre, on) => {
    if (!caja.classList) return;
    if (on) caja.classList.add(nombre);
    else if (caja.classList.remove) caja.classList.remove(nombre);
  };
  const mide = () => {
    const hay = (nav.scrollWidth || 0) > (nav.clientWidth || 0) + 1;
    clase('hay-mas', hay);
    clase('al-inicio', hay && (nav.scrollLeft || 0) <= 1);
    clase('al-final', hay && (nav.scrollLeft || 0) + (nav.clientWidth || 0) >= (nav.scrollWidth || 0) - 1);
    return hay;
  };
  if (!PESTANAS_CON_SCROLL.has(nav) && nav.addEventListener) {
    PESTANAS_CON_SCROLL.add(nav);
    nav.addEventListener('scroll', mide, { passive: true });
  }
  const hay = mide();
  if (hay && activa && typeof nav.getBoundingClientRect === 'function' && typeof activa.getBoundingClientRect === 'function') {
    const c = nav.getBoundingClientRect();
    const a = activa.getBoundingClientRect();
    if (c.width > 0 && a.width > 0) {
      const margen = 12;
      if (a.left < c.left + margen) nav.scrollLeft = Math.max(0, (nav.scrollLeft || 0) - (c.left + margen - a.left));
      else if (a.right > c.right - margen) nav.scrollLeft = (nav.scrollLeft || 0) + (a.right - (c.right - margen));
      mide();
    }
  }
  return hay;
}
function enlace(ruta, attrs, ...hijos) {
  return h('a', { href: '#' + ruta, ...(attrs || {}) }, ...hijos);
}
/* Desde la dirección general, lo que es de una federación se abre en su portal. */
function enlaceEn(fed, ruta, attrs, ...hijos) {
  const fuera = PORTALES[fed] && (!PORTAL || PORTAL.codigo !== fed);
  return enlace(ruta, fuera ? { ...(attrs || {}), href: urlPortal(fed, ruta) } : attrs, ...hijos);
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
/* Más victorias, empates o derrotas en la racha que en toda la tabla: algún marcador está mal, y no se enseña. */
function formaCuadra(lista, fila) {
  const cuenta = (r) => (lista || []).filter((x) => x.r === r).length;
  return [['V', fila.ganados], ['E', fila.empatados], ['D', fila.perdidos]]
    .every(([r, n]) => n === null || n === undefined || cuenta(r) <= Number(n));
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
/* En un portal la marca lleva su región, salvo que el título ya la diga («Fútbol de Extremadura — …»,
 * una edición «… Castilla y León …»): no se repite. */
function tituloConRegion(titulo, region) {
  const t = String(titulo);
  const marca = /Fondo Popular$/;
  if (!region || !marca.test(t)) return t;
  const palabras = (v) => ' ' + normaliza(v).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  return palabras(t.replace(marca, '')).includes(palabras(region)) ? t : t + ' ' + region;
}
function ponTitulo(titulo, descripcion) {
  if (typeof document === 'undefined' || !titulo) return;
  if (PORTAL) titulo = tituloConRegion(titulo, PORTAL.nombre);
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
async function estadoPermisoRed() {
  if (typeof navigator === 'undefined' || !navigator.permissions || !/\.ts\.net/.test(API)) return '';
  if (typeof location !== 'undefined' && /\.ts\.net$/.test(location.hostname)) return '';
  for (const name of ['local-network-access', 'local-network']) {
    try { return (await navigator.permissions.query({ name })).state; } catch { /* nombre no admitido */ }
  }
  return '';
}
/* Aviso de error con reintento; con un 429 el botón espera lo que dice Retry-After. */
function cajaError(e, prefijo = '') {
  const d = describeError(e);
  const texto = h('span', null, (prefijo ? prefijo + ' ' : '') + d.texto);
  const caja = h('div', { class: 'aviso ' + (d.tipo === 'no-existe' ? 'aviso-info' : 'aviso-error'), role: d.tipo === 'no-existe' ? 'status' : 'alert', 'data-error': d.tipo }, texto);
  if (d.tipo === 'no-existe') return caja;
  const boton = h('button', { type: 'button', class: 'boton-secundario aviso-boton', onclick: () => render() }, 'Reintentar');
  if (d.reintentarEn) {
    let quedan = d.reintentarEn;
    boton.disabled = true;
    boton.textContent = 'Reintentar en ' + quedan + ' s';
    const reloj = setInterval(() => {
      quedan -= 1;
      boton.textContent = quedan > 0 ? 'Reintentar en ' + quedan + ' s' : 'Reintentar';
      if (quedan <= 0) { boton.disabled = false; clearInterval(reloj); }
    }, 1000);
  }
  caja.appendChild(boton);
  if (d.tipo === 'red') { const directo = enlaceDirecto(); if (directo) caja.appendChild(directo); }
  if (d.tipo === 'red') estadoPermisoRed().then((p) => { if (p) texto.textContent = (prefijo ? prefijo + ' ' : '') + describeError(e, p).texto; });
  return caja;
}
/* Fecha de la copia estática de respaldo, solo para explicar un fallo. */
async function fechaDeCopia() {
  if (!CONFIG || !CONFIG.instantanea) return '';
  try {
    const r = await fetch(enBase(CONFIG.instantanea).replace(/\/+$/, '') + '/manifiesto.json', { credentials: 'omit' });
    return r.ok ? fechaHora((await r.json()).datosEn) : '';
  } catch { return ''; }
}
let DATOS_EN = '';

/* ---------- configuración y API ---------- */

let CONFIG = null;
let API = '';
let ORIGIN = '';
let promesaConfig = null;
const memoria = new Map();
const TTL_DEFECTO = 60_000;

/* Sólo los fallos de la petición son «sin conexión»; un error nuestro no se disfraza de red. */
function marcaRed(e) {
  try { e.red = true; } catch { /* error de sólo lectura */ }
  return e;
}
async function obtenerConfig() {
  if (CONFIG) return CONFIG;
  if (!promesaConfig) {
    promesaConfig = fetch(enBase('config.json'), { credentials: 'omit' })
      .catch((e) => { throw marcaRed(e); })
      .then((r) => {
        if (r.ok) return r.json();
        const err = new Error('config');
        err.status = r.status;
        err.reintentarEn = numeroFinito(r.headers && r.headers.get('Retry-After'));
        throw err;
      })
      .then((c) => {
        CONFIG = c;
        API = String(c.api || '').replace(/\/+$/, '');
        ORIGIN = API.replace(/\/api\/v1$/, '');
        return c;
      })
      /* Un fallo pasajero no se queda guardado: «Reintentar» vuelve a pedirla. */
      .catch((e) => { promesaConfig = null; throw e; });
  }
  return promesaConfig;
}
/* Desde Pages, un equipo que esté en la red privada del servidor (Tailscale) lo ve en una dirección local y Chrome
 * retiene la petición hasta que se acepta un permiso: sin límite, la página se quedaría cargando para siempre.
 * El límite es holgado (red móvil, servidor recién despertado) y tras un corte se vuelve a probar. */
let HAY_CONTACTO = false;
const ESPERA_PRIMER_CONTACTO = 15000;
function enDirecto() { return typeof location !== 'undefined' && Boolean(ORIGIN) && new URL(ORIGIN, location.href).origin === location.origin; }
async function fetchConLimite(url, opciones) {
  if (HAY_CONTACTO || enDirecto()) return fetch(url, opciones);
  const corte = new AbortController();
  const reloj = setTimeout(() => corte.abort(), ESPERA_PRIMER_CONTACTO);
  if (opciones.signal) opciones.signal.addEventListener('abort', () => corte.abort(), { once: true });
  try {
    const r = await fetch(url, { ...opciones, signal: corte.signal });
    HAY_CONTACTO = true;
    return r;
  } catch (e) {
    if (corte.signal.aborted && !(opciones.signal && opciones.signal.aborted)) {
      throw Object.assign(new TypeError('sin respuesta'), { sinRespuesta: true });
    }
    throw e;
  } finally { clearTimeout(reloj); }
}
/* La misma página servida por el propio servidor: ahí no hay salto entre redes que bloquear. */
function enlaceDirecto() {
  if (!ORIGIN || enDirecto()) return null;
  return h('a', { class: 'boton-secundario aviso-boton', href: ORIGIN + '/' + (PORTAL ? PORTAL.slug + '/' : '') + location.hash }, 'Abrir la versión en directo');
}
const pausa = (ms) => new Promise((res) => setTimeout(res, ms));
/* Un fallo pasajero se reintenta pronto y pocas veces, con algo de azar para no volver todos a la vez: una vez,
 * o dos mientras aún no se ha hablado con el servidor. Si éste dice cuánto esperar (429 o 503), se le hace caso
 * cuando es poco; si pide más, no se insiste. Un 429 sin ese dato no se reintenta. Con el servidor ya dado por
 * caído no se insiste: de volver a probar se encarga `compruebaDirecto`. */
const ESPERA_PEDIDA_MAXIMA = 3;
let CAIDO = false;
const transitorio = (estado) => estado === 502 || estado === 503 || estado === 504;
const sinInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;
function esperaDeReintento(estado, reintentarEn, azar = Math.random()) {
  if (!transitorio(estado) && estado !== 429) return null;
  if (reintentarEn > 0) return reintentarEn <= ESPERA_PEDIDA_MAXIMA ? reintentarEn * 1000 + 100 : null;
  return transitorio(estado) ? 500 + Math.round(azar * 600) : null;
}
/* Corte de red. Si ya se ha esperado el límite entero, sólo un intento más. */
function esperaDeRed(e, intento, primerContacto, azar = Math.random()) {
  if (sinInternet()) return null;
  const maximo = primerContacto ? 2 : 1;
  return intento < maximo ? 700 * (intento * 2 + 1) + Math.round(azar * 300) : null;
}
async function pide(url, signal = undefined, insiste = !CAIDO) {
  let r;
  for (let intento = 0; ; intento += 1) {
    let espera = null;
    try { r = await fetchConLimite(url, { credentials: 'omit', headers: { Accept: 'application/json' }, signal }); }
    catch (e) {
      if (insiste && !(signal && signal.aborted)) espera = esperaDeRed(e, intento, !HAY_CONTACTO);
      if (espera === null) throw marcaRed(e);
      await pausa(espera);
      continue;
    }
    const pedida = numeroFinito(r.headers && r.headers.get('Retry-After'));
    /* El segundo reintento es sólo para arrancar: un 502-504 sin plazo antes de la primera respuesta buena. */
    if (insiste && intento === 0) espera = esperaDeReintento(r.status, pedida);
    else if (insiste && intento === 1 && !CONTESTA && transitorio(r.status) && !(pedida > 0)) espera = 2000;
    if (espera === null) break;
    await pausa(espera);
  }
  let objeto = null;
  try { objeto = await r.json(); } catch { /* puede no ser JSON */ }
  if (!r.ok || (objeto && objeto.error)) {
    const detalle = objeto && objeto.error && (objeto.error.detalles || objeto.error.mensaje);
    const err = new Error(typeof detalle === 'string' ? detalle : 'error ' + r.status);
    err.status = r.status;
    err.reintentarEn = numeroFinito(r.headers && r.headers.get('Retry-After'));
    throw err;
  }
  CONTESTA = true;
  CAIDO = false;
  return objeto;
}
let CONTESTA = false;
/* Vuelta a los datos en directo: mientras se ve una copia se prueba en segundo plano, cada vez más espaciado, el
 * recurso que falló. Cuando responde se olvidan las copias y se repinta la pantalla. */
const ESPERAS_VUELTA = [3000, 6000, 12000, 30000, 60000];
const PLAZO_COMPROBACION = 20000;
let vuelta = null;
/* Si el directo vuelve a caer al poco de recuperarse, se sigue espaciando en vez de empezar de cero. */
let recuperado = { cuando: 0, intentos: 0 };
let alVolver = null;
function programaVuelta(recurso, minimo = 0) {
  if (!vuelta) vuelta = { recurso, intentos: Date.now() - recuperado.cuando < 60_000 ? recuperado.intentos + 1 : 0, reloj: null };
  if (vuelta.reloj !== null) return;
  const espera = Math.max(minimo, ESPERAS_VUELTA[Math.min(vuelta.intentos, ESPERAS_VUELTA.length - 1)]);
  vuelta.reloj = setTimeout(compruebaDirecto, espera);
  /* En las pruebas (Node) el reloj no retiene el proceso. */
  if (vuelta.reloj && vuelta.reloj.unref) vuelta.reloj.unref();
}
async function compruebaDirecto() {
  const actual = vuelta;
  if (!actual) return false;
  clearTimeout(actual.reloj);
  actual.reloj = null;
  /* Con la pestaña oculta no se pide nada: al volver a ella se prueba (ver init). */
  if (typeof document !== 'undefined' && document.hidden) return false;
  const corte = new AbortController();
  const limite = setTimeout(() => corte.abort(), PLAZO_COMPROBACION);
  try { await pide(API + actual.recurso, corte.signal, false); }
  catch (e) {
    /* Un 404 es una respuesta: el servidor está. */
    if (!e.status || e.status >= 500 || e.status === 429) {
      if (vuelta === actual) { actual.intentos += 1; programaVuelta(actual.recurso, (e.reintentarEn || 0) * 1000); }
      return false;
    }
  } finally { clearTimeout(limite); }
  if (vuelta !== actual) return false;
  recuperado = { cuando: Date.now(), intentos: actual.intentos };
  vuelta = null;
  CAIDO = false;
  for (const [clave, guardado] of memoria) if (guardado.copia) memoria.delete(clave);
  if (alVolver) alVolver();
  return true;
}
let MODO_INSTANTANEA = null;
let alMarcarCopia = null;
function marcaCopia(fecha) {
  if (!MODO_INSTANTANEA || (fecha && (MODO_INSTANTANEA === true || fecha < MODO_INSTANTANEA))) {
    MODO_INSTANTANEA = fecha || true;
    if (alMarcarCopia) alMarcarCopia();
  }
}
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
    const base = enBase(CONFIG.instantanea).replace(/\/+$/, '');
    const r = await fetch(base + '/' + rel, { credentials: 'omit' });
    if (!r.ok) return null;
    const objeto = await r.json();
    if (objeto?.datos == null) return null;
    marcaCopia(objeto.datosEn);
    programaVuelta(recurso);
    return objeto;
  } catch { return null; }
}
/* Algunas actas y calendarios llegan en mayúsculas. Se presentan en tipo título sin añadir ni quitar
 * letras; los cruces por nombre usan `normaliza`, que no distingue mayúsculas. */
const CAMPOS_NOMBRE = new Set(['local', 'visitante', 'equipo', 'rival', 'persona', 'nombre_en_fuente', 'nombre_mostrado', 'identidad_nominal',
  'local_nombre_corto', 'visitante_nombre_corto', 'equipo_corto', 'nombre_canonico', 'club', 'campo']);
function presentaNombres(v, clave = '') {
  if (typeof v === 'string') return CAMPOS_NOMBRE.has(clave) && v === v.toUpperCase() ? nombreBonito(v) : v;
  if (Array.isArray(v)) return v.map((x) => presentaNombres(x, clave));
  if (!v || typeof v !== 'object') return v;
  const nominal = v.persona_id !== undefined || v.equipo_id !== undefined;
  const salida = {};
  for (const [k, x] of Object.entries(v)) salida[k] = presentaNombres(x, k === 'nombre' && nominal ? 'persona' : k);
  return salida;
}
/* Lo que ya se está pidiendo no se pide otra vez: quien llega después espera la misma respuesta. */
const enRed = new Map();
function compartida(clave, pedirla) {
  let promesa = enRed.get(clave);
  if (!promesa) {
    promesa = pedirla().finally(() => enRed.delete(clave));
    enRed.set(clave, promesa);
  }
  return promesa;
}
const MAX_RECORDADAS = 400;
function recuerda(clave, valor) {
  memoria.delete(clave);
  memoria.set(clave, valor);
  if (memoria.size > MAX_RECORDADAS) memoria.delete(memoria.keys().next().value);
  return valor;
}
/* No redirigir a ciegas a la versión del servidor: si el servidor está apagado (p. ej. la guardia de
 * batería lo apagó) Pages debe quedarse con su copia de respaldo en vez de mandar al visitante a una
 * dirección inaccesible. La sonda no-cors solo distingue «responde» de «no responde». */
let sondaServidor = { t: 0, v: false };
async function servidorResponde() {
  if (!ORIGIN || typeof fetch === 'undefined') return false;
  if (Date.now() - sondaServidor.t < 5000) return sondaServidor.v;
  try {
    const opciones = { mode: 'no-cors', cache: 'no-store', credentials: 'omit' };
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) opciones.signal = AbortSignal.timeout(2500);
    const r = await fetch(ORIGIN + '/api/v1/publico/catalogo-resumen', opciones);
    sondaServidor = { t: Date.now(), v: Boolean(r) };
    return sondaServidor.v;
  } catch {
    sondaServidor = { t: Date.now(), v: false };
    return false;
  }
}
async function apiGet(recurso, ttl = TTL_DEFECTO) {
  await obtenerConfig();
  const clave = 'a:' + recurso;
  const guardado = memoria.get(clave);
  if (guardado && Date.now() - guardado.t < ttl) {
    if (guardado.copia) marcaCopia(guardado.copia);
    return guardado.v;
  }
  const leido = await compartida(clave, async () => {
    const t = Date.now();
    let datos, sello;
    try {
      const objeto = await pide(API + recurso);
      datos = objeto && objeto.datos !== undefined ? objeto.datos : objeto;
    } catch (e) {
      if (e && e.status && e.status < 500) throw e;
      /* En un dispositivo dentro de la tailnet, el nombre del servidor resuelve a una IP local y
       * Chrome pide permiso de red local para esta página pública. Si el navegador lo niega o lo
       * deja sin contestar, la versión servida por el propio servidor (mismo origen) funciona sin
       * ese salto: se abre sola en vez de dejar una copia parada. */
      if (e && (e.red || !e.status || transitorio(e.status)) && !enDirecto() && ORIGIN && typeof location !== 'undefined') {
        const permiso = await estadoPermisoRed();
        if (permiso && permiso !== 'granted' && await servidorResponde()) {
          location.replace(ORIGIN + (PORTAL ? '/' + PORTAL.slug + '/' : '/') + (location.hash || ''));
          return new Promise(() => {});
        }
      }
      const copia = await leeInstantanea(recurso);
      if (copia === null) throw e;
      if (e && (e.red || transitorio(e.status))) CAIDO = true;
      datos = copia.datos;
      sello = copia.datosEn || true;
    }
    /* El catálogo y su resumen no traen nombres propios y son grandes: no se recorren. */
    if (recurso !== '/publico/catalogo' && recurso !== '/publico/catalogo-resumen') datos = presentaNombres(datos);
    return recuerda(clave, { t, v: datos, copia: sello });
  });
  if (leido.copia) marcaCopia(leido.copia);
  return leido.v;
}
/* Una página del calendario se recuerda un minuto: volver atrás o reintentar sólo pide lo que falta. */
async function pideCalendario(filtros) {
  await obtenerConfig();
  const url = API + '/calendario' + qs(filtros);
  const clave = 'c:' + url;
  const guardado = memoria.get(clave);
  if (guardado && Date.now() - guardado.t < TTL_DEFECTO) return guardado.v;
  const leido = await compartida(clave, async () => {
    const t = Date.now();
    const sobre = await pide(url);
    return recuerda(clave, { t, v: { ...sobre, datos: presentaNombres(Array.isArray(sobre.datos) ? sobre.datos : []) } });
  });
  return leido.v;
}
/* Como mucho `n` a la vez; devuelve una promesa por elemento, en su orden, para pintar según llegan. */
function enTandas(lista, n, tarea) {
  const huecos = lista.map(() => {
    let bien, mal;
    const promesa = new Promise((ok, ko) => { bien = ok; mal = ko; });
    promesa.catch(() => {});
    return { promesa, bien, mal };
  });
  let siguiente = 0;
  const turno = async () => {
    while (siguiente < lista.length) {
      const i = siguiente;
      siguiente += 1;
      try { huecos[i].bien(await tarea(lista[i])); } catch (e) { huecos[i].mal(e); }
    }
  };
  for (let t = 0; t < Math.min(n, lista.length); t += 1) turno();
  return huecos.map((x) => x.promesa);
}
function conSignal(promesa, signal) {
  if (!signal) return promesa;
  if (signal.aborted) {
    const err = new Error('Petición cancelada');
    err.name = 'AbortError';
    return Promise.reject(err);
  }
  return new Promise((resolve, reject) => {
    const alCancelar = () => {
      const err = new Error('Petición cancelada');
      err.name = 'AbortError';
      reject(err);
    };
    signal.addEventListener('abort', alCancelar, { once: true });
    promesa.then(
      (v) => { signal.removeEventListener('abort', alCancelar); resolve(v); },
      (e) => { signal.removeEventListener('abort', alCancelar); reject(e); },
    );
  });
}
async function apiRaiz(ruta, ttl = TTL_DEFECTO, signal = undefined) {
  await obtenerConfig();
  const clave = 'r:' + ruta;
  const ahora = Date.now();
  const guardado = memoria.get(clave);
  if (guardado && ahora - guardado.t < ttl) return guardado.v;
  /* La promesa compartida no se liga a un solo signal: si un llamador cancela, no corta a los demás. */
  const compartiendo = compartida(clave, async () => {
    const t = Date.now();
    const v = await pide(ORIGIN + ruta);
    return recuerda(clave, { t, v });
  });
  const leido = await conSignal(compartiendo, signal);
  return leido.v;
}
async function cargaCatalogoResumen() {
  const resumen = await apiGet('/publico/catalogo-resumen', 300_000);
  if (resumen && resumen.generado_en) DATOS_EN = resumen.generado_en;
  return resumen;
}
async function cargaCatalogoEntero() {
  const cat = await apiGet('/publico/catalogo', 300_000);
  if (cat && cat.generado_en) DATOS_EN = cat.generado_en;
  if (cat && FASES.de !== cat) { indexaFases(cat.grupos); FASES.de = cat; }
  return cat;
}
/* Dentro de un portal sólo existe su federación: así ningún filtro puede ampliar el territorio sin querer. */
let catalogoPortal = null;
async function cargaCatalogo() {
  const cat = await cargaCatalogoEntero();
  if (!PORTAL) return cat;
  if (!catalogoPortal || catalogoPortal.de !== cat) catalogoPortal = { de: cat, v: catalogoDe(cat, PORTAL.codigo) };
  return catalogoPortal.v;
}
async function cargaDestacados() {
  return apiGet('/publico/destacados', 120_000);
}
function predDe(p) {
  const [p1, px, p2] = normalizaTerna(p.p_local, p.p_empate, p.p_visitante);
  return { p1, px, p2, marcador: p.marcador_probable, prob: p.prob_marcador, generado: p.generado_en };
}
/* Mapa por partido_id; `cruces` (sin partido todavía) y `pendientes` faltan en las copias antiguas. */
function mapaPredicciones(d) {
  const mapa = new Map();
  for (const p of (d && d.partidos) || []) mapa.set(Number(p.partido_id), predDe(p));
  mapa.cruces = ((d && d.cruces) || []).map((c) => ({ ...c, cruce: true, pred: predDe(c) }));
  mapa.pendientes = (d && d.pendientes) || [];
  return mapa;
}
/* Cruces por jugar (sin los pasados) que no están ya entre los partidos. */
function crucesPorJugar(cruces, partidos, hoy) {
  const par = (p, grupo) => grupo + '|' + normaliza(p.local) + '|' + normaliza(p.visitante);
  const ya = new Set((partidos || []).map((p) => par(p, Number(p.grupo_id) || '')));
  return (cruces || []).filter((c) => (!fechaIsoCorta(c.fecha) || fechaIsoCorta(c.fecha) >= hoy)
    && !ya.has(par(c, Number(c.grupo_id) || '')) && !ya.has(par(c, '')));
}
async function cargaPredicciones() {
  return mapaPredicciones(await apiGet('/publico/predicciones', 300_000));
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
  } catch (e) {
    /* «No hay» y «no se ha podido preguntar» son distintos: lo segundo se dice. */
    return { porNombre: new Map(), porId: new Map(), oficial: {}, error: e && e.status === 404 ? null : e };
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

/* Lo que no tenga un identificador válido se descarta: el almacén del navegador puede venir dañado. */
function saneaGuardados(g) {
  const limpia = (lista, campo) => (Array.isArray(lista) ? lista : [])
    .filter((x) => x && typeof x === 'object' && esEnteroPositivo(Number(x[campo]))).slice(0, 300);
  return { competiciones: limpia(g && g.competiciones, 'grupo_id'), equipos: limpia(g && g.equipos, 'equipo_id') };
}
function leeGuardados() {
  try {
    const g = JSON.parse(localStorage.getItem('fp:guardados:v2') || 'null');
    if (!g || typeof g !== 'object') return { competiciones: [], equipos: [] };
    return saneaGuardados(g);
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
/* Los equipos guardados antes no llevaban federación: se averigua por su grupo y se apunta. */
async function guardadosConFederacion() {
  const g = leeGuardados();
  const faltan = [...g.equipos, ...g.competiciones].filter((x) => !PORTALES[x.federacion]);
  if (faltan.length) {
    const cat = await cargaCatalogoEntero().catch(() => null);
    const porGrupo = new Map(((cat && cat.grupos) || []).map((x) => [Number(x.grupo_id), x]));
    let cambios = 0;
    for (const x of faltan) {
      const grupo = porGrupo.get(Number(x.grupo_id));
      if (grupo) { x.federacion = grupo.federacion; x.temporada = x.temporada || grupo.temporada; cambios += 1; }
    }
    if (cambios) guardaGuardados(g);
  }
  await actualizaGuardadosVigentes(g);
  return g;
}
/* Lo guardado que toca en este portal; lo que no se sabe de quién es se enseña antes que esconderlo. */
function guardadosDe(g, codigo) {
  const toca = (x) => !codigo || !PORTALES[x.federacion] || x.federacion === codigo;
  return { equipos: g.equipos.filter(toca), competiciones: g.competiciones.filter(toca) };
}
function estaGuardado(tipo, id) {
  const g = leeGuardados();
  const clave = String(id);
  return g[tipo].some((x) => String(tipo === 'competiciones' ? x.grupo_id : x.equipo_id) === clave);
}

/* ---------- guardados: vigencia entre temporadas ---------- */

const ESTADOS_VIGENTE = ['vigente', 'sin_equipo_esta_temporada', 'por_revisar', 'no_disponible'];
const VIGENTES_LOTE = 12;
let falloVigentes = '';

function inscripcionesVigentes(lista) {
  if (!Array.isArray(lista)) return [];
  const salida = [];
  for (const i of lista) {
    if (!i || typeof i !== 'object') continue;
    const id = Number(i.equipo_id);
    if (!esEnteroPositivo(id)) continue;
    salida.push({
      equipo_id: id,
      nombre: typeof i.nombre === 'string' ? i.nombre : null,
      grupo_id: esEnteroPositivo(Number(i.grupo_id)) ? Number(i.grupo_id) : null,
      grupo: typeof i.grupo === 'string' ? i.grupo : null,
      edicion: typeof i.edicion === 'string' ? i.edicion : null,
      temporada: typeof i.temporada === 'string' ? i.temporada : null,
    });
  }
  return salida;
}
function estadoVigenteDe(g) {
  return g && ESTADOS_VIGENTE.includes(g.vigente) ? g.vigente : '';
}
function inscripcionesDe(g) {
  return estadoVigenteDe(g) === 'vigente' ? inscripcionesVigentes(g && g.inscripciones) : [];
}
function eligeInscripcion(inscripciones, proximoEquipoId = null) {
  const lista = inscripcionesVigentes(inscripciones);
  if (proximoEquipoId !== null && proximoEquipoId !== undefined && proximoEquipoId !== '') {
    const p = lista.find((i) => i.equipo_id === Number(proximoEquipoId));
    if (p) return p;
  }
  return lista[0] || null;
}
function equipoEfectivo(g, proximoEquipoId = null) {
  const ins = eligeInscripcion(g && g.inscripciones, proximoEquipoId);
  if (estadoVigenteDe(g) === 'vigente' && ins) return ins.equipo_id;
  return Number(g && g.equipo_id);
}
function claveEquipoGuardado(g) {
  return String(equipoEfectivo(g));
}
function sinEquiposRepetidos(lista) {
  const vistos = new Set();
  return (Array.isArray(lista) ? lista : []).filter((x) => {
    const clave = claveEquipoGuardado(x);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}
function actualizaEquiposVigentes(equipos, respuestas, fecha) {
  const porPedido = new Map();
  for (const r of Array.isArray(respuestas) ? respuestas : []) {
    if (!r || typeof r !== 'object') continue;
    const pedido = Number(r.pedido);
    if (!esEnteroPositivo(pedido)) continue;
    if (!ESTADOS_VIGENTE.includes(r.estado)) continue;
    porPedido.set(pedido, r);
  }
  let cambios = false;
  for (const x of Array.isArray(equipos) ? equipos : []) {
    if (!x || typeof x !== 'object') continue;
    const r = porPedido.get(Number(x.equipo_id));
    if (!r) continue;
    x.vigente = r.estado;
    if (fecha) x.comprobado_en = fecha;
    if (r.estado === 'vigente') x.inscripciones = inscripcionesVigentes(r.inscripciones);
    else delete x.inscripciones;
    cambios = true;
  }
  return cambios;
}
async function actualizaGuardadosVigentes(g) {
  const hoy = diaMadrid();
  if (falloVigentes === hoy) return g;
  const equipos = g && Array.isArray(g.equipos) ? g.equipos : [];
  const pendientes = [];
  for (const x of equipos) {
    if (!x || typeof x !== 'object') continue;
    const id = Number(x.equipo_id);
    if (!esEnteroPositivo(id) || x.comprobado_en === hoy || pendientes.includes(id)) continue;
    pendientes.push(id);
  }
  if (!pendientes.length) return g;
  try {
    let cambios = false;
    for (let i = 0; i < pendientes.length; i += VIGENTES_LOTE) {
      const lote = pendientes.slice(i, i + VIGENTES_LOTE);
      const datos = await apiGet('/publico/equipos-vigentes' + '?' + 'ids=' + lote.join(','), 0);
      if (actualizaEquiposVigentes(equipos, datos, hoy)) cambios = true;
    }
    falloVigentes = '';
    if (cambios) guardaGuardados(g);
  } catch { falloVigentes = hoy; }
  return g;
}

/* ---------- traspaso de guardados por codigo o enlace ---------- */

function idABase36(id) {
  return Number(id).toString(36);
}
function idDeBase36(texto) {
  if (!/^[0-9a-z]+$/.test(texto) || texto.length > 12) return null;
  const n = parseInt(texto, 36);
  if (!Number.isSafeInteger(n) || !esEnteroPositivo(n)) return null;
  return n.toString(36) === texto ? n : null;
}
function controlTraspaso(cuerpo) {
  let h = 0x811c9dc5;
  for (let i = 0; i < cuerpo.length; i += 1) {
    h ^= cuerpo.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36).padStart(7, '0');
}
function idsGuardados(lista, campo) {
  const vistos = new Set();
  const salida = [];
  for (const x of Array.isArray(lista) ? lista : []) {
    const id = Number(x && typeof x === 'object' ? x[campo] : x);
    if (!esEnteroPositivo(id) || vistos.has(id)) continue;
    vistos.add(id);
    salida.push(id);
    if (salida.length >= 300) break;
  }
  return salida;
}
function codificaTraspaso(g) {
  const equipos = idsGuardados(g && g.equipos, 'equipo_id');
  const competiciones = idsGuardados(g && g.competiciones, 'grupo_id');
  if (!equipos.length && !competiciones.length) return '';
  const cuerpo = '1.e' + equipos.map(idABase36).join('-') + '.g' + competiciones.map(idABase36).join('-');
  return cuerpo + '.' + controlTraspaso(cuerpo);
}
function extraeCodigoTraspaso(texto) {
  const t = String(texto || '').trim();
  if (!t) return '';
  const m = /(?:[?#&]|^)importa=([^&#\s]+)/.exec(t);
  if (m) {
    try { return decodeURIComponent(m[1]).replace(/\s+/g, ''); } catch { return ''; }
  }
  return t.replace(/\s+/g, '');
}
function leeListaBase36(parte) {
  if (!parte) return [];
  const salida = [];
  for (const t of parte.split('-')) {
    const n = idDeBase36(t);
    if (!n) return null;
    if (!salida.includes(n)) salida.push(n);
    if (salida.length > 300) return null;
  }
  return salida;
}
function decodificaTraspaso(texto) {
  const codigo = extraeCodigoTraspaso(texto);
  if (!codigo || codigo.length > 7000) return null;
  const m = /^1\.e((?:[0-9a-z]+(?:-[0-9a-z]+)*)?)\.g((?:[0-9a-z]+(?:-[0-9a-z]+)*)?)\.([0-9a-z]{7})$/.exec(codigo);
  if (!m) return null;
  const cuerpo = codigo.slice(0, codigo.lastIndexOf('.'));
  if (controlTraspaso(cuerpo) !== m[3]) return null;
  const equipos = leeListaBase36(m[1]);
  const competiciones = leeListaBase36(m[2]);
  if (!equipos || !competiciones) return null;
  if (!equipos.length && !competiciones.length) return null;
  return { equipos, competiciones };
}
function enlaceTraspaso(codigo, base = '') {
  const limpio = extraeCodigoTraspaso(codigo);
  if (!decodificaTraspaso(limpio)) return '';
  const raiz = base || (typeof location !== 'undefined' ? String(location.href || '').replace(/#.*$/, '') : '');
  return raiz + '#/guardados' + '?' + 'importa=' + limpio;
}
function preparaImportacion(g, datos) {
  const base = saneaGuardados(g);
  const idsEq = idsGuardados(datos && datos.equipos, 'equipo_id');
  const idsComp = idsGuardados(datos && datos.competiciones, 'grupo_id');
  const equipos = idsEq.filter((id) => !base.equipos.some((x) => Number(x.equipo_id) === id));
  const competiciones = idsComp.filter((id) => !base.competiciones.some((x) => Number(x.grupo_id) === id));
  return { equipos, competiciones, yaEstaban: idsEq.length + idsComp.length - equipos.length - competiciones.length };
}
function fusionaGuardados(g, datos) {
  const base = saneaGuardados(g);
  const anadidos = { equipos: [], competiciones: [] };
  for (const id of idsGuardados(datos && datos.equipos, 'equipo_id')) {
    if (base.equipos.some((x) => Number(x.equipo_id) === id)) continue;
    if (base.equipos.length >= 300) break;
    base.equipos.push({ equipo_id: id });
    anadidos.equipos.push(id);
  }
  for (const id of idsGuardados(datos && datos.competiciones, 'grupo_id')) {
    if (base.competiciones.some((x) => Number(x.grupo_id) === id)) continue;
    if (base.competiciones.length >= 300) break;
    base.competiciones.push({ grupo_id: id });
    anadidos.competiciones.push(id);
  }
  return { guardados: base, anadidos, total: anadidos.equipos.length + anadidos.competiciones.length };
}
function limpiaParametroImporta() {
  try {
    if (typeof location === 'undefined' || typeof history === 'undefined' || !history.replaceState) return;
    const hash = String(location.hash || '');
    if (!/[?&]importa=/.test(hash)) return;
    const i = hash.indexOf('?');
    const camino = i >= 0 ? hash.slice(0, i) : hash;
    const params = new URLSearchParams(i >= 0 ? hash.slice(i + 1) : '');
    params.delete('importa');
    const query = params.toString();
    const destino = camino + (query ? '?' + query : '');
    const base = (location.pathname || '') + (location.search || '');
    history.replaceState(history.state, '', base + destino);
  } catch { /* sin historial */ }
}

/* ---------- componentes ---------- */

function marca() {
  return enlace('/', { class: 'marca', 'aria-label': 'Fondo Popular, inicio' },
    h('span', { class: 'marca-icono', 'aria-hidden': 'true' }, 'FP'),
    h('span', { class: 'marca-texto' },
      h('span', { class: 'marca-nombre' }, 'Fondo Popular'),
      h('span', { class: 'marca-lema' + (PORTAL ? ' marca-portal' : '') }, PORTAL ? PORTAL.nombre : 'fútbol federado, temporada a temporada')));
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
    ['/campos', 'campos', 'Campos'],
    ['/guardados', 'guardados', 'Guardados'],
  ].filter(([, clave]) => PORTAL || ['inicio', 'campos', 'guardados'].includes(clave));
  const nav = h('nav', { class: 'nav-principal', 'aria-label': 'Principal' },
    enlaces.map(([ruta, clave, texto]) => enlace(ruta, { class: activo === clave ? 'activo' : '' }, texto)));
  const input = h('input', {
    type: 'search', class: 'buscador-input', placeholder: 'Equipo, jugador, árbitro o campo…', minlength: '2', required: true,
    'aria-label': 'Buscar' + (PORTAL ? ' en ' + PORTAL.nombre : ''), value: qInicial, name: 'q',
  });
  const form = h('form', {
    id: 'buscador-cabecera',
    class: 'buscador' + (qInicial ? ' abierto' : ''), role: 'search', 'aria-label': 'Búsqueda rápida',
    onsubmit: (ev) => {
      ev.preventDefault();
      const q = input.value.trim();
      if (q.length >= 2) navega('/buscar' + qs({ q }));
    },
  }, input);
  const botonBuscarMovil = h('button', {
    type: 'button', class: 'boton-buscar-movil', 'aria-label': 'Abrir buscador',
    'aria-expanded': qInicial ? 'true' : 'false', 'aria-controls': 'buscador-cabecera', title: 'Buscar',
    onclick: (ev) => {
      const abierto = form.classList.toggle('abierto');
      ev.currentTarget.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      if (abierto) input.focus();
    },
  }, '🔍');
  const botonTema = h('button', {
    type: 'button', class: 'boton-tema', 'aria-label': 'Cambiar tema claro u oscuro', title: 'Cambiar tema',
    onclick: cambiaTema,
  }, '◐');
  /* En la portada del portal el buscador ya está en grande; en la general se elige primero la federación. */
  const conBuscador = activo !== 'buscar' && activo !== 'inicio' && PORTAL;
  return h('header', { class: 'cabecera' },
    h('div', { class: 'cabecera-fila' }, marca(), nav, conBuscador ? form : null, conBuscador ? botonBuscarMovil : null, crearCambioPortal(activo), botonTema));
}
function crearCambioPortal(activo) {
  if (!PORTAL && activo === 'inicio') return null;
  return Object.values(PORTALES).filter((p) => p !== PORTAL).map((p) => h('a', {
    href: urlPortal(p.codigo), class: 'boton-entrar', 'aria-label': 'Ir al portal de ' + p.nombre,
  }, p.nombre + ' ›'));
}
function crearPie() {
  const otra = PORTAL ? Object.values(PORTALES).find((p) => p !== PORTAL) : null;
  return h('footer', { class: 'pie' },
    h('div', { class: 'pie-interno' },
      h('span', { class: 'pie-marca' }, 'Fondo Popular'),
      h('span', null, 'Resultados y actas publicados por las federaciones. Web no oficial.'),
      otra ? h('a', { href: urlPortal(otra.codigo) }, 'Ir a ' + otra.nombre) : null,
      h('span', { class: 'pie-frescura' })));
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
  if (!pred || ![pred.p1, pred.px, pred.p2].every(Number.isFinite)) return null;
  const p1 = Math.max(0, Math.min(100, Number(pred.p1) || 0));
  const px = Math.max(0, Math.min(100, Number(pred.px) || 0));
  const p2 = Math.max(0, Math.min(100, Number(pred.p2) || 0));
  const [w1, wx, w2] = reparteAnchos(p1, px, p2);
  const mayor = Math.max(p1, px, p2);
  const favorito = (v) => (v === mayor ? ' favorito' : '');
  const txt = 'Pronóstico 1 X 2: local ' + pct(pred.p1) + ', empate ' + pct(pred.px) + ', visitante ' + pct(pred.p2);
  return h('div', { class: 'pred-mini', role: 'img', 'aria-label': txt, title: txt },
    h('span', { class: 'pred-mini-titulo', 'aria-hidden': 'true' }, 'Pronóstico del modelo'),
    h('div', { class: 'pred-mini-barra', 'aria-hidden': 'true' },
      h('span', { class: 'pm-1 u-w-' + w1 }),
      h('span', { class: 'pm-x u-w-' + wx }),
      h('span', { class: 'pm-2 u-w-' + w2 })),
    h('div', { class: 'pred-mini-labels', 'aria-hidden': 'true' },
      h('span', { class: 'pm-l1' + favorito(p1) }, h('b', null, '1'), h('span', { class: 'pm-pct' }, pct(pred.p1))),
      h('span', { class: 'pm-lx' + favorito(px) }, h('b', null, 'X'), h('span', { class: 'pm-pct' }, pct(pred.px))),
      h('span', { class: 'pm-l2' + favorito(p2) }, h('b', null, '2'), h('span', { class: 'pm-pct' }, pct(pred.p2)))));
}

/* «Castilla y León», no «Real Federación de Castilla y León de Fútbol»: cabe en una línea de móvil. */
function nombreFederacion(x, codigo) {
  const c = codigo || (x && x.federacion);
  return FED[c] || (x && x.federacion_nombre) || c || '';
}
function etiquetaTerritorioPartido(m) {
  const titulo = normaliza([m.edicion || '', m.ambito || ''].join(' '));
  const esNacional = /nacional|primera federacion|segunda federacion|tercera federacion|division honor|division de honor/.test(titulo);
  if (esNacional) return nombreBonito(m.edicion || 'Ámbito nacional');
  return nombreFederacion(m);
}
function estadoPartido(m, ctx) {
  if (m.estado === 'postponed') return 'Aplazado';
  if (m.estado === 'cancelled') return 'Cancelado';
  if (m.estado === 'administrative') return 'Resolución administrativa';
  if (esJugado(m)) return 'Final';
  const motivo = textoMotivoSinResultado(m, ctx);
  if (motivo) return motivo;
  if (m.estado === 'played' || empezado(m)) return 'Sin resultado publicado';
  return fechaIsoCorta(m.fecha || m.fecha_prevista) ? 'Por jugar' : 'Fecha por confirmar';
}
/* Orden dentro del día: por hora; sin hora confirmada, al final. */
function claveMomento(m) {
  const hora = horaValida(m.hora);
  return (fechaIsoCorta(m.fecha || m.fecha_prevista) || '9999') + ' ' + (hora ? hora.padStart(5, '0') : '99:99');
}
function tarjetaResumenPartido(m, pred, ctx, conCompeticion = false) {
  const conRes = esJugado(m);
  const motivo = conRes ? null : textoMotivoSinResultado(m, ctx);
  const codigoMotivo = motivo ? motivoSinResultado(m, ctx) : null;
  const estado = estadoPartido(m, ctx);
  const pendiente = motivo ? (codigoMotivo === 'suspendida_covid' ? 'No disputado' : 'Sin marcador')
    : (estado === 'Por jugar' ? horaValida(m.hora) || 'Hora sin confirmar' : estado);
  const chip = conRes ? (estado === 'Final' ? null : estado) : pendiente;
  const meta = [fechaIsoCorta(m.fecha) ? fechaCorta(m.fecha) : null, m.jornada ? 'Jornada ' + m.jornada : null, etiquetaTerritorioPartido(m)].filter(Boolean).join(' · ');
  const linea = (nombre, lado, goles, rivales) => h('span', { class: 'partido-mini-linea' + (conRes && Number(goles) > Number(rivales) ? ' gana' : '') },
    escudo(nombre, 'escudo-mini', { club_id: m[lado + '_club_id'], tiene_escudo: m[lado + '_tiene_escudo'] }),
    h('span', { class: 'partido-mini-nombre' }, nombre),
    conRes ? h('span', { class: 'marcador' }, String(goles)) : null);
  const contenido = [
    conCompeticion && m.edicion ? h('span', { class: 'partido-mini-comp' }, sinRepetidos(nombreBonito(m.edicion), nombreGrupo(m.grupo || '', m))) : null,
    h('span', { class: 'partido-mini-cab' },
      h('span', { class: 'partido-mini-meta' }, meta),
      chip ? h('span', { class: 'partido-mini-estado' }, chip) : null),
    linea(m.local, 'local', m.goles_local, m.goles_visitante),
    linea(m.visitante, 'visitante', m.goles_visitante, m.goles_local),
    motivo ? h('span', { class: 'sub nota-motivo' }, motivo) : null,
    avisosMarcador(m),
    prediccionMini(motivo ? null : pred),
  ];
  if (m.partido_id) return enlace('/partido/' + m.partido_id, { class: 'partido-mini' }, contenido);
  const destino = m.grupo_id ? '/competicion/' + m.grupo_id + qs({ tab: 'jornada', jornada: m.jornada || '' }) : '/competiciones';
  return enlace(destino, { class: 'partido-mini' }, contenido);
}
function coberturaGrupo(g, larga = false) {
  if (esCategoriaSinResultadosGrupo(g)) return TEXTO_CATEGORIA_SIN_RESULTADOS;
  const con = numeroFinito(g.partidos_con_resultado);
  const tot = numeroFinito(g.partidos_conocidos);
  if (con === null || tot === null) return 'Recuento no disponible';
  return tot ? con + ' de ' + (larga ? plural(tot, 'partido', 'partidos') : tot) + ' con resultado' : 'Sin resultados publicados';
}
/* `fecha_fin` es la última fecha conocida del calendario: con jornadas por jugar y sin fechas lejanas, no es el final. */
function finDeLiga(fecha, jornada, jornadas, hoy) {
  if (!fecha || (jornadas && Number(jornada) < Number(jornadas) && fechaIsoCorta(fecha) < sumaDias(hoy, 14))) return '';
  return fechaCorta(fecha);
}
/* Sólo es «final» la estimación que cubre todas las jornadas previstas. Sin ese dato no se afirma nada. */
function alcanceEstimacion(fila) {
  const con = numeroFinito(fila && fila.jornadas_conocidas);
  const prev = numeroFinito(fila && fila.jornadas_previstas);
  if (!con || !prev) return { titulo: 'Clasificación estimada', texto: '' };
  if (con >= prev) return { titulo: 'Clasificación final estimada', texto: '' };
  return {
    titulo: con === 1 ? 'Estimación con la única jornada publicada de ' + prev : 'Estimación con las ' + con + ' jornadas publicadas de ' + prev,
    texto: 'Falta por conocer el calendario de ' + plural(prev - con, 'jornada', 'jornadas') + '. Los puestos y los puntos son los esperados tras las jornadas publicadas, no los del término de la temporada.',
  };
}
function tarjetaCompeticion(g) {
  const cat = textoCategoria(g.categoria);
  const cobertura = coberturaGrupo(g, true);
  return enlace('/competicion/' + g.grupo_id, { class: 'tarjeta tarjeta-comp' },
    h('span', { class: 'etiqueta' }, g.temporada + ' · ' + (g.federacion_nombre || FED[g.federacion] || '')),
    h('span', { class: 'edicion' }, nombreBonito(g.edicion) || 'Competición'),
    h('span', { class: 'contexto' }, [nombreGrupo(g.grupo, g), cat, etiquetaAmbito(ambitoDe(g))].filter(Boolean).join(' · ')),
    h('span', { class: 'cobertura' }, cobertura + (!esCategoriaSinResultadosGrupo(g) && g.complete_through_matchday ? ' · completa hasta la J' + g.complete_through_matchday : '')));
}
function escudoEquipoGrande(nombre, clase = '') {
  return escudo(nombre, 'escudo-grande ' + clase);
}
/* Fila compacta de un grupo dentro de su competición agrupada. */
function filaCompeticion(g) {
  const cobertura = coberturaGrupo(g);
  const provincias = provinciasDe(g).join(', ');
  const contexto = [normaliza(provincias) === normaliza(nombreGrupo(g.grupo, g)) ? '' : provincias, etiquetaDivision(nivelDe(g)), ETIQUETAS_MODALIDAD[modalidadDe(g)]]
    .filter(Boolean).join(' · ');
  return enlace('/competicion/' + g.grupo_id, { class: 'fila-comp' },
    h('span', { class: 'fila-comp-nombre' },
      h('strong', null, (g.grupo ? nombreGrupo(g.grupo, g) : nombreBonito(g.edicion)) || 'Grupo'),
      contexto ? h('span', { class: 'sub' }, contexto) : null),
    h('span', { class: 'fila-comp-cob' }, cobertura
      + (!esCategoriaSinResultadosGrupo(g) && g.complete_through_matchday ? ' · completa hasta la J' + g.complete_through_matchday : '')));
}
/* `todos` son los resultados sin paginar: el recuento de grupos no depende de la página. */
function cuentaGrupos(todos) {
  return new Map(agruparCompeticiones(todos).map((s) => [s.clave, s.grupos.length]));
}
function seccionesCompeticiones(grupos, todos = grupos) {
  const totales = cuentaGrupos(todos);
  const secciones = agruparCompeticiones(grupos).map((s) => [s, totales.get(s.clave) || s.grupos.length]).map(([s, total]) => h('section', { class: 'tarjeta grupo-comp' },
    h('div', { class: 'grupo-comp-cab' },
      h('div', null,
        h('h3', null, nombreBonito(s.edicion)),
        h('p', { class: 'sub' }, [s.federacion_nombre, textoCategoria(s.categoria), s.temporada,
          plural(total, 'grupo', 'grupos')].filter(Boolean).join(' · '))),
      total === 1 && s.grupos[0] ? enlace('/competicion/' + s.grupos[0].grupo_id, { class: 'enlace-ver' }, 'Abrir')
        : enlace('/competiciones' + qs({ temp: s.temporada, fed: s.federacion, comp: s.edicion }), { class: 'enlace-ver' }, 'Ver ' + total + ' grupos')),
    h('div', null, s.grupos.map(filaCompeticion))));
  return h('div', { class: 'pila u-gap-12' }, secciones);
}

/* ---------- vistas ---------- */

/* Lo que la portada cuenta de un equipo guardado: último resultado y próximo partido. */
function resumenEquipo(partidos, hoy, ctx) {
  const lista = Array.isArray(partidos) ? partidos : [];
  const fecha = (p) => fechaIsoCorta(p.fecha_prevista || p.fecha) || '';
  const tieneRes = (p) => p.goles_propios !== null && p.goles_propios !== undefined && p.goles_rival !== null && p.goles_rival !== undefined;
  const orden = lista.filter(fecha).sort((a, b) => fecha(a).localeCompare(fecha(b)));
  return { ultimo: orden.filter(tieneRes).pop() || null, proximo: orden.find((p) => esPartidoPendiente(p, ctx) && fecha(p) >= hoy) || null };
}
/* Tarjeta de favorito. Si no se puede leer, se dice: un favorito nunca desaparece en silencio. */
function tarjetaFavorito({ ruta, nombre, detalle, icono, lineas, error, fed, nota }) {
  return h('article', { class: 'tarjeta tarjeta-seguimiento' },
    h('div', { class: 'seguimiento-cabecera' }, icono,
      h('div', { class: 'seguimiento-titulo' }, enlaceEn(fed, ruta, { class: 'seguimiento-nombre' }, nombre),
        detalle ? h('span', { class: 'sub' }, detalle) : null)),
    nota ? h('p', { class: 'sub seguimiento-nota' }, nota) : null,
    error ? h('p', { class: 'sub' }, 'No se ha podido cargar ahora.') : (lineas || []).filter(Boolean).map((l) => h('div', { class: 'seguimiento-linea' },
      h('span', { class: 'etiqueta' }, l.titulo),
      l.ruta ? enlaceEn(fed, l.ruta, { class: 'seguimiento-valor' }, l.valor) : h('span', { class: 'seguimiento-valor' }, l.valor),
      l.nota ? h('span', { class: 'sub' }, l.nota) : null)));
}
async function tarjetaEquipoGuardado(g) {
  const estado = estadoVigenteDe(g);
  const ins = inscripcionesDe(g);
  const varias = ins.length > 1;
  let elegida = eligeInscripcion(ins);
  let id = elegida ? elegida.equipo_id : Number(g.equipo_id);
  let ficha = null;
  let porProximo = false;
  if (estado === 'vigente' && varias) {
    const hoy = diaMadrid();
    const fichas = await Promise.all(ins.map((i) => apiGet('/ficha/equipo/' + i.equipo_id, 120_000).catch(() => null)));
    let mejor = null;
    ins.forEach((i, k) => {
      const f = fichas[k];
      if (!f) return;
      const r = resumenEquipo(f.partidos, hoy);
      if (!r.proximo) return;
      const fecha = fechaIsoCorta(r.proximo.fecha_prevista || r.proximo.fecha);
      if (!mejor || fecha < mejor.fecha) mejor = { i, f, fecha };
    });
    if (mejor) {
      elegida = mejor.i; id = mejor.i.equipo_id; ficha = mejor.f; porProximo = true;
    } else {
      const k = ins.findIndex((i) => i.equipo_id === id);
      if (k >= 0) ficha = fichas[k];
    }
  }
  if (!ficha) {
    try { ficha = await apiGet('/ficha/equipo/' + id, 120_000); } catch { ficha = null; }
  }
  const e = ficha && ficha.equipo;
  const fed = (e && e.federacion) || g.federacion;
  const nota = estado === 'sin_equipo_esta_temporada'
    ? 'Aún sin equipo en ' + temporadaActual()
    : estado === 'por_revisar' ? 'Hay que elegir el equipo de esta temporada.'
      : estado === 'no_disponible' ? 'No disponible ahora.'
        : varias ? (porProximo ? 'Tiene varias inscripciones; se muestra la del próximo partido.' : 'Tiene varias inscripciones; se muestra la primera.') : null;
  const ruta = '/equipo/' + id;
  if (!e) return tarjetaFavorito({ fed, ruta, nombre: (elegida && elegida.nombre) || g.equipo || 'Equipo', detalle: nombreBonito((elegida && elegida.edicion) || g.edicion || ''), icono: escudo(g.equipo || '', 'escudo-grande'), error: true, nota });
  let fila = null;
  if (e.grupo_id) {
    const [comp, aux] = await Promise.all([apiGet('/publico/competicion/' + e.grupo_id, 120_000).catch(() => null), cargaEquipos(e.grupo_id)]);
    fila = filaVigente(comp, aux.oficial, e.nombre_en_fuente, e.equipo_id);
  }
  const { ultimo, proximo } = resumenEquipo(ficha.partidos, diaMadrid());
  const dia = (p) => fechaCorta(fechaIsoCorta(p.fecha_prevista || p.fecha));
  const lugar = (p) => (p.condicion === 'casa' ? 'En casa' : 'Fuera');
  return tarjetaFavorito({
    fed, ruta, nombre: e.nombre_en_fuente || g.equipo || 'Equipo',
    detalle: [sinRepetidos(nombreBonito(e.edicion), nombreGrupo(e.grupo, e)), e.temporada].filter(Boolean).join(' · '),
    icono: escudo(e.nombre_en_fuente || g.equipo || '', 'escudo-grande', ficha.escudo),
    nota,
    lineas: [
      fila && fila.posicion ? { titulo: 'Clasificación', valor: fila.posicion + 'º · ' + plural(Number(fila.puntos), 'punto', 'puntos'), ruta: '/competicion/' + e.grupo_id } : null,
      ultimo ? { titulo: 'Último resultado', valor: ultimo.goles_propios + ' - ' + ultimo.goles_rival + ' · ' + (ultimo.rival || '—'),
        nota: dia(ultimo) + ' · ' + lugar(ultimo),
        ruta: ultimo.partido_id && ultimo.calidad_acta && ultimo.calidad_acta !== 'unavailable' ? '/partido/' + ultimo.partido_id : null } : null,
      proximo ? { titulo: 'Próximo partido', valor: proximo.rival || '—',
        nota: [dia(proximo), horaValida(proximo.hora), lugar(proximo), empezado(proximo) ? 'en juego o pendiente de acta' : ''].filter(Boolean).join(' · '),
        ruta: proximo.partido_id ? '/partido/' + proximo.partido_id : null } : null,
    ],
  });
}
async function tarjetaCompeticionGuardada(g) {
  const ruta = '/competicion/' + g.grupo_id;
  let comp;
  try { comp = await apiGet('/publico/competicion/' + g.grupo_id, 120_000); } catch { comp = null; }
  const nombre = nombreBonito((comp && comp.edicion) || g.edicion || 'Competición');
  const detalle = [nombreGrupo((comp && comp.grupo) || g.grupo || '', comp || g), (comp && comp.temporada) || g.temporada].filter(Boolean).join(' · ');
  /* Una competición no tiene escudo: unas iniciales parecerían el de un club. */
  const icono = h('span', { class: 'escudo escudo-grande icono-comp', 'aria-hidden': 'true' }, '🏆');
  const fed = (comp && comp.federacion) || g.federacion;
  if (!comp) return tarjetaFavorito({ fed, ruta, nombre, detalle, icono, error: true });
  const primero = Array.isArray(comp.tabla) && comp.tabla[0];
  return tarjetaFavorito({ fed, ruta, nombre, detalle, icono, lineas: [
    primero ? { titulo: 'Primer puesto', valor: primero.equipo, nota: plural(Number(primero.puntos), 'punto', 'puntos') } : null,
    comp.jornada_actual ? { titulo: 'Jornada', valor: 'Jornada ' + comp.jornada_actual, ruta: ruta + qs({ tab: 'jornada', jornada: comp.jornada_actual }) } : null,
  ] });
}
function accesosFederaciones() {
  return h('section', { class: 'fed-accesos', 'aria-label': 'Elige tu federación' },
    Object.values(PORTALES).map((p) =>
      h('a', { href: urlPortal(p.codigo), class: 'tarjeta fed-acceso', 'data-portal': p.codigo },
        h('span', { class: 'fed-acceso-texto' }, h('strong', null, p.nombre), h('span', { class: 'sub' }, p.entrada)),
        h('span', { class: 'enlace-ver' }, 'Entrar ›'))));
}
/* Favoritos de la portada: sólo lo guardado por el usuario. Nunca partidos sueltos de otros. */
const MAX_FAVORITOS_PORTADA = 8;
async function seccionFavoritos() {
  const { equipos, competiciones } = guardadosDe(await guardadosConFederacion(), PORTAL && PORTAL.codigo);
  const equiposVis = sinEquiposRepetidos(equipos);
  if (!equiposVis.length && !competiciones.length) return null;
  /* Como máximo MAX_FAVORITOS_PORTADA tarjetas en total entre equipos y competiciones. */
  const eqVis = equiposVis.slice(0, MAX_FAVORITOS_PORTADA);
  const compVis = competiciones.slice(0, Math.max(0, MAX_FAVORITOS_PORTADA - eqVis.length));
  const [tarEquipos, tarComps] = await Promise.all([
    Promise.all(eqVis.map(tarjetaEquipoGuardado)),
    Promise.all(compVis.map(tarjetaCompeticionGuardada)),
  ]);
  const total = equiposVis.length + competiciones.length;
  return h('section', { 'aria-labelledby': 'tit-favoritos' },
    h('div', { class: 'fila-titulo' }, h('h2', { id: 'tit-favoritos' }, 'Tus favoritos'),
      enlace('/guardados', { class: 'boton-secundario' }, total > tarEquipos.length + tarComps.length ? 'Ver los ' + total : 'Gestionar')),
    h('div', { class: 'rejilla-tarjetas u-mt-12' }, tarEquipos, tarComps));
}
function hayGuardadosAqui() {
  const { equipos, competiciones } = guardadosDe(leeGuardados(), PORTAL && PORTAL.codigo);
  return equipos.length + competiciones.length > 0;
}
async function vistaInicio(cont, token) {
  return PORTAL ? vistaInicioPortal(cont, token) : vistaInicioGeneral(cont, token);
}
/* Cuánto hay publicado, contado del catálogo. Sin porcentajes: una cifra parcial no dice qué falta. */
function cifrasCatalogo(grupos) {
  const temporadas = new Set(), competiciones = new Set(), federaciones = new Set();
  let partidos = 0;
  let conDato = 0;
  let sinDato = 0;
  for (const g of grupos || []) {
    temporadas.add(g.temporada);
    federaciones.add(g.federacion);
    competiciones.add([g.federacion, g.temporada, g.edicion].join('|'));
    const n = numeroFinito(g.partidos_conocidos);
    if (n === null) sinDato += 1; else { partidos += n; conDato += 1; }
  }
  /* Un grupo sin recuento no suma cero: sin ninguno no se sabe el total, y con alguno la suma es un mínimo. */
  return { temporadas: temporadas.size, competiciones: competiciones.size, federaciones: federaciones.size,
    partidos: conDato || !sinDato ? partidos : null, partidosParciales: conDato > 0 && sinDato > 0 };
}
function cifrasDeResumen(resumen, codigo) {
  const bruto = resumen && resumen.cifras && (codigo ? resumen.cifras[codigo] : resumen.cifras.total);
  if (!bruto || typeof bruto !== 'object' || !Number.isFinite(Number(bruto.temporadas))) return null;
  return {
    temporadas: Number(bruto.temporadas),
    competiciones: Number(bruto.competiciones) || 0,
    federaciones: Number(bruto.federaciones) || 0,
    partidos: bruto.partidos === null || bruto.partidos === undefined ? null : numeroFinito(bruto.partidos),
    partidosParciales: Boolean(bruto.partidos_parciales),
  };
}
function pintaCifrasResumen(caja, c) {
  if (!c || !c.temporadas) return;
  const lista = [['Temporadas', c.temporadas], ['Competiciones', c.competiciones], PORTAL ? null : ['Federaciones', c.federaciones],
    [c.partidosParciales ? 'Partidos publicados, al menos' : 'Partidos publicados', c.partidos]].filter(Boolean);
  caja.replaceChildren(h('dl', { class: 'panel-datos', 'aria-label': 'Datos publicados' },
    lista.map(([texto, n]) => h('div', null, h('dt', null, texto), h('dd', null, n === null ? '—' : n.toLocaleString('es-ES'))))));
}
function pintaCifras(caja, grupos) {
  if (!grupos || !grupos.length) return;
  pintaCifrasResumen(caja, cifrasCatalogo(grupos));
}
/* Dirección general: elegir federación. Se pinta sin esperar al servidor. */
async function vistaInicioGeneral(cont, token) {
  ponTitulo('Fondo Popular — Fútbol federado de Castilla y León y Extremadura');
  const resumenP = cargaCatalogoResumen().catch(() => null);
  const cifras = h('div', { class: 'hueco-cifras' });
  const hueco = h('div', null, hayGuardadosAqui() ? cargando('Cargando tus favoritos…')
    : h('p', { class: 'sub' }, 'Guarda tus equipos y competiciones y los verás aquí al volver. No hace falta cuenta.'));
  cont.appendChild(h('div', { class: 'pila portada-general' },
    h('div', null, h('h1', null, 'El fútbol federado, cerca de ti'),
      h('p', { class: 'hero-desc u-mt-4' }, 'Elige tu federación para ver resultados, clasificaciones, calendario y actas.')),
    accesosFederaciones(), hueco, cifras));
  const cifrasListas = resumenP.then(async (r) => {
    if (token !== tokenRender) return;
    const c = cifrasDeResumen(r);
    if (c) { pintaCifrasResumen(cifras, c); return; }
    const cat = await cargaCatalogoEntero().catch(() => null);
    if (token === tokenRender && cat) pintaCifras(cifras, cat.grupos);
  });
  if (hayGuardadosAqui()) {
    const favoritos = await seccionFavoritos();
    if (token !== tokenRender) return;
    hueco.replaceChildren(...(favoritos ? [favoritos] : []));
  }
  await cifrasListas;
}
/* Portada de una federación: buscador, favoritos y puertas de entrada. */
async function vistaInicioPortal(cont, token) {
  ponTitulo('Fútbol de ' + PORTAL.nombre + ' — Fondo Popular');
  const resumenCatalogo = cargaCatalogoResumen().catch(() => null);
  const conFavoritos = hayGuardadosAqui();
  const input = h('input', { type: 'search', name: 'q', id: 'buscar-portada', placeholder: 'Equipo, jugador, árbitro o campo…', autocomplete: 'off', minlength: '2', required: true });
  const buscador = h('form', {
    class: 'u-flex-wrap form-busqueda buscador-portada', role: 'search',
    onsubmit: (ev) => { ev.preventDefault(); const q = input.value.trim(); if (q.length >= 2) navega('/buscar' + qs({ q })); },
  }, h('label', { class: 'solo-lector', for: 'buscar-portada' }, 'Buscar en ' + PORTAL.nombre), input, h('button', { type: 'submit', class: 'boton' }, 'Buscar'));
  const favoritos = h('div', null, conFavoritos ? cargando('Cargando tus favoritos…')
    : h('p', { class: 'sub' }, 'Pulsa «Guardar equipo» en la ficha de tu equipo y verás aquí su puesto, su último resultado y su próximo partido.'));
  const temp = temporadaActual();
  const atajos = [];
  const cifras = h('div', { class: 'hueco-cifras' });
  const finde = rangoResultados(diaMadrid());
  const bloque = ([titulo, items]) => {
    const caja = h('section', { class: 'tarjeta tarjeta-pad bloque-atajos' }, h('h2', null, titulo));
    const lista = h('ul', { class: 'lista-limpia atajos' + (items.length > 7 ? ' atajos-largos' : '') }, items.map(([texto, filtro]) => {
      const cuenta = h('span', { class: 'atajo-n' });
      const li = h('li', null, enlace('/competiciones' + qs(filtro), { class: 'atajo' }, h('span', null, texto), cuenta));
      atajos.push({ li, cuenta, filtro, caja });
      return li;
    }));
    caja.appendChild(lista);
    return caja;
  };
  cont.appendChild(h('div', { class: 'pila' },
    h('section', { class: 'hero hero-landing hero-simple' + (conFavoritos ? ' hero-compacto' : '') }, h('div', { class: 'hero-izq' },
      h('h1', null, 'Fútbol de ' + PORTAL.nombre),
      h('p', { class: 'hero-desc' }, PORTAL.entrada),
      buscador,
      h('div', { class: 'pastillas hero-pastillas' },
        enlace('/calendario' + qs({ desde: finde.desde, hasta: finde.hasta }), { class: 'pastilla' }, 'Resultados del fin de semana'),
        enlace('/competiciones', { class: 'pastilla' }, 'Todas las competiciones'),
        enlace('/proximos', { class: 'pastilla' }, 'Próximos partidos y pronósticos'),
        enlace('/calendario', { class: 'pastilla' }, 'Calendario'),
        enlace('/campos', { class: 'pastilla' }, 'Mapa de campos')))),
    favoritos,
    h('div', { class: 'rejilla-atajos' }, PORTAL.bloques.map(bloque)),
    cifras));
  const pintaFavoritos = async () => {
    if (!conFavoritos) return;
    const seccion = await seccionFavoritos();
    if (token === tokenRender) favoritos.replaceChildren(...(seccion ? [seccion] : []));
  };
  const pintaCuentas = async () => {
    const r = await resumenCatalogo;
    if (token !== tokenRender) return;
    const cifrasResumen = cifrasDeResumen(r, PORTAL.codigo);
    const atajosResumen = r && r.atajos && r.atajos[PORTAL.codigo];
    if (cifrasResumen && atajosResumen && typeof atajosResumen === 'object') {
      pintaCifrasResumen(cifras, cifrasResumen);
      const conteos = atajosResumen[temp];
      if (!conteos) return;
      for (const a of atajos) {
        const n = Number(conteos[claveFiltroAtajo(a.filtro)] || 0);
        if (n) a.cuenta.textContent = plural(n, 'grupo', 'grupos'); else a.li.remove();
      }
      for (const caja of new Set(atajos.map((a) => a.caja))) if (!caja.querySelector('li')) caja.remove();
      return;
    }
    const cat = await cargaCatalogo().catch(() => null);
    if (token !== tokenRender || !cat) return;
    pintaCifras(cifras, cat.grupos);
    const grupos = (cat.grupos || []).filter((g) => g.temporada === temp);
    if (!grupos.length) return;
    for (const a of atajos) {
      const n = cuentaAtajo(grupos, a.filtro);
      if (n) a.cuenta.textContent = plural(n, 'grupo', 'grupos'); else a.li.remove();
    }
    for (const caja of new Set(atajos.map((a) => a.caja))) if (!caja.querySelector('li')) caja.remove();
  };
  await Promise.all([pintaFavoritos(), pintaCuentas()]);
}

async function vistaCompeticiones(cont, token, ruta) {
  cont.appendChild(cargando('Cargando competiciones…'));
  const cat = await cargaCatalogo();
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo('Competiciones — Fondo Popular');
  const params = ruta.params;
  const temporadas = Array.isArray(cat.temporadas) && cat.temporadas.length ? cat.temporadas : [temporadaActual()];
  const tempPedida = params.get('temp') || temporadaActual();
  const temp = temporadas.includes(tempPedida) ? tempPedida : temporadas[0];
  const fedPedida = PORTAL ? '' : params.get('fed') || '';
  /* Los enlaces antiguos con ?cat=femenina llevan al filtro de género. */
  const catCruda = params.get('cat') || '';
  const catPedida = catCruda === 'femenina' ? '' : catCruda;
  const generoPedido = params.get('genero') || (catCruda === 'femenina' ? 'femenina' : '');
  const ambitoPedido = params.get('ambito') || '';
  const provPedida = params.get('prov') || '';
  const divPedida = params.get('div') || '';
  const compPedida = params.get('comp') || '';
  const grupoPedido = params.get('grupo') || '';
  const modPedida = params.get('mod') || '';
  const q = params.get('q') || '';

  const trae = groupsUniq(cat, temp, fedPedida, catPedida, ambitoPedido, provPedida, divPedida, compPedida, modPedida);
  const { fed, categoria, genero, ambito, provincia, division, competicion, modalidad, trasComp } = trae;
  const descartadosComp = [];
  if (fedPedida && !fed) descartadosComp.push('la federación «' + fedPedida + '»');
  if (catPedida && !categoria) descartadosComp.push('la categoría «' + catPedida + '»');
  if (params.get('temp') && params.get('temp') !== temp) descartadosComp.push('la temporada «' + tempPedida + '»');
  if (generoPedido && !genero) descartadosComp.push('el género «' + generoPedido + '»');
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
  const etiquetaDeGrupo = (v) => nombreGrupo(v, trasComp.find((g) => (g.grupo || '') === v));
  const opcionesGrupo = contarGrupos(trasComp);
  const grupo = opcionesGrupo.some(([v]) => v === grupoPedido) ? grupoPedido : '';
  const trasGrupo = grupo ? trasComp.filter((g) => (g.grupo || '') === grupo) : trasComp;

  const resultados = trasGrupo.filter((g) => coincideGrupo(g, q));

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
  function groupsUniq(catalogo, temporada, fedPed, catPed, ambPed, provPed, divPed, compPed, modPed) {
    const gruposTemp = (catalogo.grupos || []).filter((g) => g.temporada === temporada);
    const opcionesFed = contar(gruposTemp, (g) => [g.federacion]);
    const fedVal = opcionesFed.some(([v]) => v === fedPed) ? fedPed : '';
    const trasFed = gruposTemp.filter((g) => !fedVal || g.federacion === fedVal);
    const opcionesCat = contar(trasFed, (g) => [categoriaDe(g)]).filter(([v]) => v !== 'femenina' && textoCategoria(v));
    const catVal = opcionesCat.some(([v]) => v === catPed) ? catPed : '';
    const trasCategoria = trasFed.filter((g) => !catVal || categoriaDe(g) === catVal);
    const opcionesGen = contar(trasCategoria, (g) => [generoDe(g)]);
    const genVal = opcionesGen.some(([v]) => v === generoPedido) ? generoPedido : '';
    const trasCat = trasCategoria.filter((g) => !genVal || generoDe(g) === genVal);
    const opcionesMod = contar(trasCat, (g) => [modalidadDe(g)]).filter(([v]) => ETIQUETAS_MODALIDAD[v]);
    const modVal = opcionesMod.some(([v]) => v === modPed) ? modPed : '';
    const trasMod = trasCat.filter((g) => !modVal || modalidadDe(g) === modVal);
    const opcionesAmb = contar(trasMod, (g) => [ambitoDe(g)]).filter(([v]) => etiquetaAmbito(v));
    const ambVal = opcionesAmb.some(([v]) => v === ambPed) ? ambPed : '';
    const trasAmb = trasMod.filter((g) => !ambVal || ambitoDe(g) === ambVal);
    const opcionesProv = contar(trasAmb, (g) => provinciasDe(g));
    const provVal = opcionesProv.some(([v]) => v === provPed) ? provPed : '';
    const trasProv = trasAmb.filter((g) => !provVal || provinciasDe(g).includes(provVal));
    const opcionesDiv = contar(trasProv, (g) => [nivelDe(g)]);
    const divVal = opcionesDiv.some(([v]) => nivelCoincide(v, divPed)) ? divPed : '';
    /* «?div=segunda» (enlace antiguo) reúne Segunda Provincial y Regional. */
    if (divVal && !opcionesDiv.some(([v]) => v === divVal)) {
      opcionesDiv.push([divVal, trasProv.filter((g) => nivelCoincide(nivelDe(g), divVal)).length]);
    }
    const trasDiv = trasProv.filter((g) => !divVal || nivelCoincide(nivelDe(g), divVal));
    const opcionesComp = contar(trasDiv, (g) => [g.edicion]);
    const compVal = opcionesComp.some(([v]) => v === compPed) ? compPed : '';
    const trasCompVal = trasDiv.filter((g) => !compVal || g.edicion === compVal);
    return {
      opcionesGen, genero: genVal,
      gruposTemp, opcionesFed, fed: fedVal, trasFed,
      opcionesCat, categoria: catVal, trasCat,
      opcionesMod, modalidad: modVal, trasMod,
      opcionesAmb, ambito: ambVal, trasAmb,
      opcionesProv, provincia: provVal, trasProv,
      opcionesDiv, division: divVal, trasDiv,
      opcionesComp, competicion: compVal, trasComp: trasCompVal,
    };
  }

  const estado = { temp, fed, cat: categoria, genero, mod: modalidad, ambito, prov: provincia, div: division, comp: competicion, grupo, q };
  const ir = (cambios) => {
    const s = { ...estado, ...cambios };
    navega('/competiciones' + qs({
      temp: s.temp, fed: s.fed, cat: s.cat, genero: s.genero, mod: s.mod, ambito: s.ambito, prov: s.prov,
      div: s.div, comp: s.comp, grupo: s.grupo, q: s.q,
    }));
  };

  const ordenCats = ['aficionados', 'juvenil', 'cadete', 'infantil', 'alevin', 'benjamin', 'prebenjamin', 'veteranos'];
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
    (v) => ir({ fed: v, cat: '', genero: '', mod: '', ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selTemp = h('select', {
    name: 'temp', 'aria-label': 'Temporada',
    onchange: (ev) => ir({ temp: ev.target.value, cat: '', genero: '', mod: '', ambito: '', prov: '', div: '', comp: '', grupo: '' }),
  }, temporadas.map((t) => h('option', { value: t, selected: t === temp }, t)));
  const selCat = selecciona('cat', categoria,
    opcionesSelect(trae.opcionesCat, (v) => textoCategoria(v), ordenCats),
    'Todas las categorías', (v) => ir({ cat: v, genero: '', ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selGen = trae.opcionesGen.length ? selecciona('genero', genero,
    opcionesSelect(trae.opcionesGen, (v) => ETIQUETAS_GENERO[v], ['femenina', 'masculina', 'mixta']),
    'Todos los géneros', (v) => ir({ genero: v, mod: '', ambito: '', prov: '', div: '', comp: '', grupo: '' })) : null;
  const selMod = selecciona('mod', modalidad,
    opcionesSelect(trae.opcionesMod, (v) => ETIQUETAS_MODALIDAD[v] || v, ['futbol11', 'sala', 'futbol8', 'futbol7']),
    'Todas las modalidades', (v) => ir({ mod: v, ambito: '', prov: '', div: '', comp: '', grupo: '' }));
  const selAmb = selecciona('ambito', ambito,
    opcionesSelect(trae.opcionesAmb, (v) => etiquetaAmbito(v), ['nacional', 'regional', 'provincial', 'copa', 'ascenso', 'otros']),
    'Todos los ámbitos', (v) => ir({ ambito: v, prov: '', div: '', comp: '', grupo: '' }));
  const selProv = trae.opcionesProv.length ? selecciona('prov', provincia,
    opcionesSelect(trae.opcionesProv, (v) => v), 'Todas las provincias',
    (v) => ir({ prov: v, div: '', comp: '', grupo: '' })) : null;
  const selDiv = trae.opcionesDiv.length ? selecciona('div', division,
    opcionesSelect(trae.opcionesDiv, (v) => etiquetaDivision(v),
      ['primera-federacion', 'segunda-federacion', 'tercera-federacion', 'division-honor', 'liga-nacional', 'autonomica', 'preferente',
        'primera-regional', 'primera-provincial', 'primera', 'segunda-regional', 'segunda-provincial', 'segunda', 'tercera-regional', 'tercera-provincial', 'tercera', 'cuarta']),
    'Todas las divisiones', (v) => ir({ div: v, comp: '', grupo: '' })) : null;
  const selComp = trae.opcionesComp.length ? selecciona('comp', competicion,
    opcionesSelect(trae.opcionesComp, (v) => v), 'Todas las competiciones',
    (v) => ir({ comp: v, grupo: '' })) : null;
  const selGrupo = opcionesGrupo.length > 1 ? selecciona('grupo', grupo,
    opcionesSelect(opcionesGrupo, etiquetaDeGrupo), 'Todos los grupos',
    (v) => ir({ grupo: v })) : null;

  const inputQ = h('input', {
    type: 'search', name: 'q', id: 'filtro-q', value: q,
    placeholder: 'Competición o grupo…', 'aria-label': 'Buscar competición o grupo',
  });
  const pasos = [];
  const anadePaso = (label, control) => {
    if (!control) return;
    pasos.push(h('div', { class: 'filtros-paso' },
      h('div', { class: 'campo' }, h('label', { for: control.id || (control.id = 'filtro-' + control.name) }, label), control)));
  };
  if (!PORTAL) anadePaso('Federación', selFed);
  anadePaso('Temporada', selTemp);
  anadePaso('Categoría', selCat);
  anadePaso('Género', selGen);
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
  h('div', { class: 'filtros-paso filtros-buscar' }, h('div', { class: 'campo' }, h('label', { for: 'filtro-q' }, 'Buscar'), inputQ), h('button', { type: 'submit', class: 'boton' }, 'Buscar')));

  const filtrosActivos = [fed ? FED[fed] : '', categoria ? textoCategoria(categoria) : '', genero ? ETIQUETAS_GENERO[genero] : '', modalidad ? (ETIQUETAS_MODALIDAD[modalidad] || modalidad) : '', ambito ? etiquetaAmbito(ambito) : '',
    provincia, division ? etiquetaDivision(division) : '', competicion, grupo ? etiquetaDeGrupo(grupo) : '', q].filter(Boolean);
  const PorPagina = 30;
  const total = resultados.length;
  const paginas = Math.max(1, Math.ceil(total / PorPagina));
  const paginaPedida = Math.max(1, Number(params.get('pagina') || 1) || 1);
  const pagina = Math.min(paginaPedida, paginas);
  const visibles = resultados.slice((pagina - 1) * PorPagina, pagina * PorPagina);
  const paginacion = h('div', { class: 'pastillas u-center-mt6' },
    pagina > 1 ? enlace('/competiciones' + qs({ temp, fed, cat: categoria, genero, ambito, prov: provincia, div: division, comp: competicion, mod: modalidad, grupo, q, pagina: pagina - 1 }), { class: 'boton-secundario' }, '‹ Anterior') : null,
    h('span', { class: 'sub u-self-center' }, 'Página ' + pagina + ' de ' + paginas),
    pagina < paginas ? enlace('/competiciones' + qs({ temp, fed, cat: categoria, genero, ambito, prov: provincia, div: division, comp: competicion, mod: modalidad, grupo, q, pagina: pagina + 1 }), { class: 'boton-secundario' }, 'Siguiente ›') : null);
  const rapidos = [
    ['Ligas nacionales', { cat: 'aficionados', ambito: 'nacional' }], ['Tercera Federación', { cat: 'aficionados', div: 'tercera-federacion' }],
    ...['primera-regional', 'segunda-regional', 'primera-provincial', 'segunda-provincial', 'tercera-provincial'].map((d) => [etiquetaDivision(d), { div: d }]),
    ['Femenino', { genero: 'femenina' }], ['Fútbol sala', { mod: 'sala' }],
  ].filter(([, f]) => cuentaAtajo(trae.trasFed, f));
  const esteRapido = (f) => Object.entries({ cat: categoria, genero, mod: modalidad, ambito, prov: provincia, div: division }).every(([k, v]) => (f[k] || '') === (v || ''));
  const accesosRapidos = h('div', { class: 'pastillas accesos-rapidos-carril' },
    h('span', { class: 'etiqueta u-self-center-mr4' }, 'Accesos rápidos'),
    rapidos.map(([texto, f]) => enlace('/competiciones' + qs({ temp, fed, ...f }), { class: 'pastilla' + (esteRapido(f) ? ' activa' : '') }, texto)));

  const chipsDefinicion = [
    ['fed', fed ? FED[fed] || fed : ''], ['cat', categoria ? textoCategoria(categoria) : ''], ['genero', genero ? ETIQUETAS_GENERO[genero] : ''],
    ['mod', modalidad ? (ETIQUETAS_MODALIDAD[modalidad] || modalidad) : ''],
    ['ambito', ambito ? etiquetaAmbito(ambito) : ''], ['prov', provincia],
    ['div', division ? etiquetaDivision(division) : ''], ['comp', competicion], ['grupo', grupo ? etiquetaDeGrupo(grupo) : ''], ['q', q],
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
        h('p', { class: 'sub u-mt-4', 'data-anuncia': '' }, plural(total, 'grupo', 'grupos') + (filtrosActivos.length ? ' · ' + filtrosActivos.join(' · ') : '') + ' · ' + temp)),
      filtrosActivos.length ? enlace('/competiciones' + qs({ temp }), { class: 'boton-fantasma' }, 'Limpiar filtros') : null),
    accesosRapidos,
    chipsFiltros,
    avisoDescartadosComp,
    botonFiltrosMovil,
    h('div', { class: 'comp-layout' },
      h('aside', { class: 'comp-lateral', 'aria-label': 'Filtros de competiciones' }, form),
      h('div', { class: 'comp-resultados' },
        h('h2', { class: 'solo-lector' }, 'Resultados'),
        resultados.length ? seccionesCompeticiones(visibles, resultados) :
          aviso('No hay competiciones con estos filtros. Prueba a ampliar la categoría, el ámbito o la provincia.', 'info'),
        paginas > 1 ? paginacion : null))));
}

async function vistaCompeticion(cont, token, ruta) {
  cont.appendChild(cargando('Cargando competición…'));
  const id = ruta.id;
  const tab = ruta.tab;
  const forma = 5;
  const vivo = () => token === tokenRender;
  const leeJornada = (n) => apiGet('/publico/jornada/' + id + '/' + n);
  /* Lo que no depende de otra respuesta sale a la vez. La ficha del grupo trae lo mismo que el catálogo
   * (290 KB), así que éste ya no detiene la tabla: completa el nombre de las fases cuando llega. */
  let cat = null;
  const catP = cargaCatalogo().catch(() => null);
  let predsLeidas = null;
  let errorPreds = false;
  const predsP = cargaPredicciones().then((p) => { predsLeidas = p; },
    () => { predsLeidas = mapaPredicciones(null); errorPreds = true; });
  if (ruta.jornada) leeJornada(ruta.jornada).catch(() => {});
  const [comp, cabecera, aux] = await Promise.all([
    apiGet('/publico/competicion/' + id),
    apiGet('/competiciones/' + id).catch(() => null),
    cargaEquipos(id),
  ]);
  if (!vivo()) return;
  /* Sin la ficha del grupo, el catálogo es lo único que dice categoría y recuentos. */
  if (!cabecera) { cat = await catP; if (!vivo()) return; }
  const cab = cabecera || {};
  const delCatalogo = () => ((cat && cat.grupos) || []).find((g) => Number(g.grupo_id) === id) || null;
  const juntos = () => ({ ...(delCatalogo() || {}), ...cab });
  if (situaEnPortal(comp.federacion || juntos().federacion)) return;
  const jornadaActual = Number(comp.jornada_actual || cab.jornada_actual || juntos().complete_through_matchday || juntos().jornada_actual || 1) || 1;
  const jSel = ruta.jornada || jornadaActual;
  const jornadasPrevistas = Number(juntos().jornadas_previstas || 0) || 0;
  const jornadaFueraDeRango = jornadasPrevistas > 0 && jSel > jornadasPrevistas;
  let jornadaDatos = null;
  let errorJornada = null;
  if (!jornadaFueraDeRango) {
    try { jornadaDatos = await leeJornada(jSel); } catch (e) { errorJornada = e; }
    if (!vivo()) return;
  }

  const sinMarcador = (p) => p.goles_local === null || p.goles_local === undefined;
  let jornadaSiguiente = null;
  let buscandoSiguiente = Boolean(jornadaDatos) && !(jornadaDatos.partidos || []).some(sinMarcador);
  let stats = null;
  let simMap = null, errorSim = null;
  /* Pronósticos: la jornada siguiente a la última terminada, aunque falten semanas o no tenga hora. */
  let jPron = null;
  let datosPron = null;
  let errorPron = null;
  let pestanaLista = !['estadisticas', 'pronosticos', 'final'].includes(tab);
  const tabla = Array.isArray(comp.tabla) ? comp.tabla : [];
  const equipos = aux.porNombre;
  const eqPorId = aux.porId;
  const oficial = aux.oficial || {};
  const eqDe = (nombre) => equipos.get(normaliza(nombre)) || null;
  const formas = new Map();
  /* Con una jornada sin cargar, los «últimos cinco» se saltarían partidos: la columna queda en «—». */
  let formaSinCargar = false;
  /* Sin marcadores, o si sólo se conserva la tabla, no hay forma que buscar. */
  let formaPendiente = tab === 'clasificacion' && numeroFinito(juntos().partidos_con_resultado) !== 0
    && numeroFinito(juntos().partidos_conocidos) !== 0;
  let tabsCaja = null;

  const pinta = () => {
    const gCat = delCatalogo();
    const base = juntos();
    const preds = predsLeidas || mapaPredicciones(null);
    const edicion = nombreBonito(comp.edicion || base.edicion || 'Competición');
    const grupoNombre = nombreGrupo(comp.grupo || base.grupo || '', { edicion: comp.edicion || base.edicion, temporada: comp.temporada || base.temporada });
    ponTitulo(edicion + (grupoNombre ? ' · ' + grupoNombre : '') + ' — Fondo Popular');
    const fed = comp.federacion || base.federacion || '';
    const fedNombre = nombreFederacion(comp.federacion_nombre ? comp : base, fed);
    const temporada = comp.temporada || base.temporada || '';
    const jornadas = Number(base.jornadas_previstas || 0) || 0;
    const jornadaFuera = jornadas > 0 && jSel > jornadas;
    const jornadaNoPublicada = jornadaFuera || Boolean(errorJornada && errorJornada.status === 404);
    const textoJornadaNoPublicada = jornadaFuera
      ? 'La jornada ' + jSel + ' no existe: esta competición tiene ' + plural(jornadas, 'jornada', 'jornadas') + '.'
      : 'La jornada ' + jSel + ' no está publicada.';
    const completaHasta = comp.complete_through_matchday ?? base.complete_through_matchday ?? null;
    const sinNingunResultado = numeroFinito(base.partidos_con_resultado) === 0;
    const guardada = estaGuardado('competiciones', id);
    const botonGuardar = h('button', {
      type: 'button', class: 'boton-secundario', 'data-foco': 'guardar-competicion',
      onclick: () => {
        const nuevo = toggleGuardado('competiciones', { grupo_id: id, edicion, grupo: grupoNombre, federacion: fed, temporada });
        botonGuardar.textContent = nuevo ? '★ Guardada' : '☆ Guardar competición';
      },
    }, guardada ? '★ Guardada' : '☆ Guardar competición');

    const tabLink = (k, texto) => enlace('/competicion/' + id + qs({
      tab: k, jornada: k === 'jornada' || k === 'clasificacion' ? jSel : null,
    
    }), { class: 'pestana' + (tab === k ? ' activa' : ''), 'aria-current': tab === k ? 'page' : null }, texto);
    /* Una temporada pasada ya no tiene nada que pronosticar, ni una categoría sin marcadores. */
    const terminada = Boolean(temporada) && temporada < temporadaActual();
    const conPrevision = !terminada && !esCategoriaSinResultadosGrupo({ ...base, ...comp, categoria: (gCat && gCat.categoria) || comp.categoria || base.categoria });
    const tabs = h('nav', { class: 'pestanas', 'aria-label': 'Secciones' },
      tabLink('clasificacion', 'Clasificación'),
      tabLink('jornada', 'Jornada'),
      conPrevision || tab === 'pronosticos' ? tabLink('pronosticos', 'Pronósticos') : null,
      !sinNingunResultado || conPrevision || tab === 'estadisticas' ? tabLink('estadisticas', 'Estadísticas') : null,
      conPrevision || tab === 'final' ? tabLink('final', 'Clasificación estimada') : null);
    tabsCaja = h('div', { class: 'pestanas-caja' }, tabs);

    const coberturaDistinta = completaHasta && Number(completaHasta) !== Number(jornadaActual);
    const progreso = h('div', { class: 'comp-progreso' },
      h('progress', { max: String(Math.max(jornadas, jornadaActual, completaHasta || 0, 1)), value: String(jornadaActual || 0) }),
      h('div', { class: 'comp-progreso-texto' },
        h('span', null, base.fecha_inicio ? fechaDeTemporada(base.fecha_inicio, temporada) : ''),
        h('span', { class: 'u-jor-txt' }, 'Jornada ' + jornadaActual + (jornadas ? ' de ' + jornadas : '')
          + (coberturaDistinta ? ' · todos los resultados hasta la J' + completaHasta : '')),
        h('span', null, finDeLiga(base.fecha_fin, jornadaActual, jornadas, diaMadrid()) ? fechaDeTemporada(base.fecha_fin, temporada) : '')));

    const contextoGrupo = {
      ...base,
      ...comp,
      categoria: (gCat && gCat.categoria) || comp.categoria || base.categoria,
      partidos_con_resultado: gCat && gCat.partidos_con_resultado !== undefined ? gCat.partidos_con_resultado : comp.partidos_con_resultado,
      resultados_no_publicados: comp.resultados_no_publicados ?? (gCat && gCat.resultados_no_publicados),
      suspendida_covid: comp.suspendida_covid ?? (gCat && gCat.suspendida_covid),
    };
    const sinResultadosCategoria = esCategoriaSinResultadosGrupo(contextoGrupo);
    const suspendidaCovid = esCompeticionSuspendidaCovid(contextoGrupo);

    const icsCompeticion = enlaceIcs('competicion', id, sinRepetidos(edicion, grupoNombre));
    const cabeceraCard = h('section', { class: 'tarjeta cabecera-comp' },
      migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed, temp: temporada }), null, fedNombre), h('span', { 'aria-current': 'page' }, grupoNombre || edicion)),
      h('div', { class: 'comp-titulo' },
        h('div', { class: 'comp-titulo-texto' },
          h('h1', { title: [comp.edicion || base.edicion, comp.grupo || base.grupo].filter(Boolean).join(' · ') }, sinRepetidos(edicion, grupoNombre)),
          h('span', { class: 'comp-meta' }, [textoCategoria(categoriaDe({ ...base, ...comp, categoria: gCat?.categoria || comp.categoria || base.categoria })), etiquetaAmbito(ambitoDe(base)), etiquetaDivision(nivelDe(base)), temporada, fedNombre].filter(Boolean).join(' · ')),
          sinResultadosCategoria ? h('span', { class: 'etiqueta-neutra' }, TEXTO_CATEGORIA_SIN_RESULTADOS) : null),
        h('div', { class: 'acciones-ficha' }, botonGuardar, botonWidget('grupos', id, sinRepetidos(edicion, grupoNombre)),
          icsCompeticion)),
      icsCompeticion ? ayudaIcs() : null, progreso, tabsCaja);

    const nombreEquipo = (nombre) => {
      const eq = eqDe(nombre);
      return eq ? enlace('/equipo/' + eq.equipo_id, { class: 'equipo-nombre' }, nombre) : h('span', null, nombre);
    };
    const filaPartido = (p) => {
      const conRes = p.goles_local !== null && p.goles_local !== undefined && p.goles_visitante !== null && p.goles_visitante !== undefined;
      const motivo = conRes ? null : textoMotivoSinResultado(p, contextoGrupo);
      const tieneActa = p.calidad_acta && p.calidad_acta !== 'unavailable';
      const pred = motivo ? null : (p.cruce ? p.pred : preds.get(Number(p.partido_id)));
      const eqL = eqDe(p.local) || (p.cruce ? { club_id: p.local_club_id, tiene_escudo: p.local_tiene_escudo } : null);
      const eqV = eqDe(p.visitante) || (p.cruce ? { club_id: p.visitante_club_id, tiene_escudo: p.visitante_tiene_escudo } : null);
      const textoPie = conRes
        ? fechaCorta(p.fecha) + (horaValida(p.hora) ? ' · ' + horaValida(p.hora) : '')
        : (motivo
          ? [fechaIsoCorta(p.fecha) ? fechaCorta(p.fecha) : null, motivo].filter(Boolean).join(' · ')
          : cuandoJuega(p) + (empezado(p) ? ' · sin resultado publicado' : ''));
      const campoId = parseId(p.campo_id ?? p.venue_id);
      const arbitroId = parseId(p.arbitro_id);
      const arbitroNombre = p.arbitro && !esPendienteDesignacion(p.arbitro) ? nombreBonito(p.arbitro) : '';
      const extrasJornada = [];
      if (p.campo) {
        const campoTxt = nombreBonito(p.campo);
        extrasJornada.push(campoId ? enlace('/campo/' + campoId, { class: 'jornada-meta-enlace' }, campoTxt) : h('span', null, campoTxt));
      }
      if (arbitroNombre) extrasJornada.push(arbitroId ? enlace('/arbitro/' + arbitroId, { class: 'jornada-meta-enlace' }, 'Árb. ' + arbitroNombre) : h('span', null, 'Árb. ' + arbitroNombre));
      const contenido = [
        h('div', { class: 'equipo-jornada' }, escudo(p.local, '', eqL), nombreEquipo(p.local), conRes ? h('span', { class: 'marcador' }, String(p.goles_local)) : null),
        h('div', { class: 'equipo-jornada' }, escudo(p.visitante, '', eqV), nombreEquipo(p.visitante), conRes ? h('span', { class: 'marcador' }, String(p.goles_visitante)) : null),
        h('div', { class: 'jornada-pie' },
          h('span', motivo ? { class: 'nota-motivo' } : null, textoPie),
          p.partido_id && (tieneActa || pred)
            ? enlace('/partido/' + p.partido_id, { class: 'enlace-ver' }, tieneActa ? 'Ver acta' : 'Ver partido')
            : h('span', null)),
        extrasJornada.length ? h('div', { class: 'jornada-extra sub' }, extrasJornada.flatMap((n, idx) => (idx ? [' · ', n] : [n]))) : null,
        avisosMarcador(p),
        prediccionMini(pred),
        tab === 'pronosticos' && !pred && !conRes && !motivo ? h('span', { class: 'sub' }, 'Pronóstico pendiente de calcular') : null,
      ];
      return h('div', { class: 'partido-jornada' }, contenido);
    };

    const sidebarJornada = h('aside', { class: 'tarjeta' },
      h('div', { class: 'jornada-cabecera' },
        h('h2', null, 'Jornada ' + jSel),
        h('div', { class: 'jornada-nav' },
          jSel > 1 ? enlace('/competicion/' + id + qs({ tab: tab === 'clasificacion' ? null : tab, jornada: jSel - 1,  }), { 'aria-label': 'Jornada anterior' }, '‹') : h('span', { 'aria-hidden': 'true' }, '‹'),
          (jornadas ? jSel < jornadas : true) ? enlace('/competicion/' + id + qs({ tab: tab === 'clasificacion' ? null : tab, jornada: jSel + 1 }), { 'aria-label': 'Jornada siguiente' }, '›') : h('span', { 'aria-hidden': 'true' }, '›'))),
      jornadaNoPublicada ? h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted', role: 'status' }, textoJornadaNoPublicada)) :
        (errorJornada ? h('div', { class: 'tarjeta-pad' }, cajaError(errorJornada, 'No se pudo cargar esta jornada.')) :
          (jornadaDatos && (jornadaDatos.partidos || []).length ? jornadaDatos.partidos.map(filaPartido) :
            h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'No hay partidos publicados para esta jornada.')))));

    const hoyComp = diaMadrid();
    const esFuturoComp = (p) => fechaIsoCorta(p.fecha || '') >= hoyComp && (sinResultadosCategoria ? !esJugado(p) : esPartidoPendiente(p, contextoGrupo));
    const ultimoRes = (jornadaDatos && jornadaDatos.partidos || []).filter((p) => p.goles_local !== null && p.goles_local !== undefined).slice(-1)[0];
    const enEsta = (jornadaDatos && jornadaDatos.partidos || []).some((p) => sinMarcador(p) && esFuturoComp(p));
    const proximo = suspendidaCovid || (buscandoSiguiente && !enEsta) ? null
      : (jornadaDatos && jornadaDatos.partidos || []).find((p) => (p.goles_local === null || p.goles_local === undefined) && esFuturoComp(p))
      || (jornadaSiguiente && (jornadaSiguiente.partidos || []).find(esFuturoComp))
      || ((datosPron && datosPron.partidos) || []).find((p) => (p.goles_local === null || p.goles_local === undefined) && esFuturoComp(p))
      /* Sin partido publicado todavía: el primer cruce del calendario que falta por jugar. */
      || crucesPorJugar((preds.cruces || []).filter((c) => Number(c.grupo_id) === id && fechaIsoCorta(c.fecha)), [], hoyComp)
        .sort((a, b) => fechaIsoCorta(a.fecha).localeCompare(fechaIsoCorta(b.fecha)))[0] || null;
    /* La jornada siguiente o los cruces pueden estar en camino: no se afirma que no haya partido. */
    const esperandoProximo = !proximo && !suspendidaCovid && !terminada && (buscandoSiguiente || !predsLeidas);
    const textoSinProximo = errorJornada ? 'No disponible ahora'
      : esperandoProximo ? 'Cargando…'
      : (suspendidaCovid ? 'Competición suspendida por la COVID-19' : (sinResultadosCategoria ? 'No quedan partidos en el calendario' : (terminada ? 'La competición ya terminó' : 'Sin próximo partido en esta jornada')));
    const conUltimo = Boolean(ultimoRes || errorJornada);
    const conProximo = Boolean(proximo || errorJornada || (!terminada && !suspendidaCovid));
    const resumen = !conUltimo && !conProximo ? null : h('div', { class: 'resumen-cards' },
      !conUltimo ? null : h('div', { class: 'tarjeta resumen-card' },
        h('span', { class: 'etiqueta' }, 'Último resultado'),
        ultimoRes ? h('strong', null, ultimoRes.local + ' ' + ultimoRes.goles_local + ' - ' + ultimoRes.goles_visitante + ' ' + ultimoRes.visitante) : h('span', { class: 'muted' }, errorJornada ? 'No disponible ahora' : (sinResultadosCategoria ? TEXTO_CATEGORIA_SIN_RESULTADOS : 'Sin resultados en esta jornada')),
        ultimoRes ? h('span', { class: 'sub' }, fechaCorta(ultimoRes.fecha) + (horaValida(ultimoRes.hora) ? ' · ' + horaValida(ultimoRes.hora) : '') + ' · J' + jSel) : null),
      !conProximo ? null : h('div', { class: 'tarjeta resumen-card' },
        h('span', { class: 'etiqueta' }, 'Próximo partido'),
        proximo ? h('strong', null, proximo.local + ' — ' + proximo.visitante) : h('span', { class: 'muted' }, textoSinProximo),
        proximo ? h('span', { class: 'sub' }, cuandoJuega(proximo) + ' · J' + (proximo.jornada || (jornadaSiguiente ? jSel + 1 : jSel))
          + (empezado(proximo) ? ' · sin resultado publicado' : '')) : null,
        proximo && proximo.partido_id ? enlace('/partido/' + proximo.partido_id, { class: 'enlace-ver' }, 'Ver partido') : null));

    /* Una jornada posterior a la actual no se ha jugado: su «oficial» no vale y se enseña la última real. */
    const futura = Number(jSel) > Number(jornadaActual);
    const jTabla = futura ? jornadaActual : jSel;
    /* La copia de respaldo rotula «Oficial (copia)»: vale el comienzo. */
    const oficialJornada = tablaOficial(oficial[String(jTabla)]
      || (Number(jTabla) === jornadaActual && /^oficial/i.test(comp.origen || '') ? tabla : null));
    const oficialSoloCeros = Boolean(oficialJornada)
      && oficialJornada.every((f) => Number(f.jugados ?? 0) === 0 && Number(f.puntos ?? 0) === 0);
    const usandoOficial = Boolean(oficialJornada) && !(sinResultadosCategoria && oficialSoloCeros);
    const tablaActual = !usandoOficial && !sinResultadosCategoria && Number(jTabla) === Number(jornadaActual);
    const filasTabla = usandoOficial
      ? oficialJornada.map((f) => ({
          ...f,
          equipo_id: f.equipo_id ?? eqDe(f.equipo)?.equipo_id,
          ajuste: f.puntos !== null && f.puntos !== undefined && f.ganados !== null && f.ganados !== undefined && f.empatados !== null && f.empatados !== undefined
            ? Number(f.puntos) - (3 * Number(f.ganados) + Number(f.empatados)) : null,
        }))
      : (tablaActual ? tabla.map((f) => ({ ...f, equipo_id: eqDe(f.equipo)?.equipo_id || null, ajuste: null })) : []);
    const cabeceraTabla = h('div', { class: 'tarjeta-cabecera' },
      h('h2', null, usandoOficial ? 'Clasificación oficial' : 'Clasificación'));
    const golesReconstruidos = usandoOficial && oficialJornada.some((f) => f.goles_reconstruidos);
    /* Temporadas de las que la federación sólo conserva la tabla (Castilla y León 2012-13). */
    const soloTabla = usandoOficial && base.partidos_conocidos !== undefined && base.partidos_conocidos !== null
      && Number(base.partidos_conocidos) === 0;
    const notaBase = sinResultadosCategoria && !filasTabla.length
      ? TEXTO_CATEGORIA_SIN_RESULTADOS + '.'
      : soloTabla
      ? 'Clasificación final publicada por la federación, que no conserva los resultados ni los goles de esta competición.'
      : usandoOficial
      ? 'Clasificación oficial publicada por la federación' + (jTabla ? ' para la jornada ' + jTabla : '')
        + (golesReconstruidos ? '. Los goles mostrados se reconstruyen desde los resultados porque la tabla oficial no los publica.' : '.')
      : (tablaActual && !filasTabla.length ? (suspendidaCovid ? 'Competición suspendida en marzo de 2020 por la COVID-19.' : 'Todavía no hay resultados publicados con los que calcular la clasificación.')
        : tablaActual ? 'Clasificación reconstruida con los resultados publicados; no es la oficial.'
        + (coberturaDistinta ? ' Están todos los resultados hasta la jornada ' + completaHasta + '; después, hasta la ' + jornadaActual + ', puede faltar alguno.' : '')
        : aux.error ? 'No se ha podido consultar la clasificación de la jornada ' + jTabla + '.'
        : 'No hay clasificación publicada para la jornada ' + jTabla + '.');
    const notaClasificacion = (futura ? 'La jornada ' + jSel + ' todavía no se ha jugado. Se muestra la de la jornada ' + jTabla + ', la última jugada. ' : '') + notaBase;
    /* Temporadas sin goles publicados: tres columnas de rayas no informan de nada. */
    const sinGoles = filasTabla.every((f) => golesTexto(f.goles_favor, f.goles_contra, f.ganados, f.perdidos) === '—');
    const conForma = !sinNingunResultado && !soloTabla;
    const formaDe = (f) => (sinNingunResultado ? h('span', { class: 'muted', title: 'Sin resultados publicados' }, '—')
      : formaPendiente ? h('span', { class: 'muted', title: 'Cargando los últimos resultados' }, '…')
      : formaSinCargar ? h('span', { class: 'muted', title: 'No se han podido cargar todas las jornadas' }, '—')
      : formaCuadra(formas.get(normaliza(f.equipo)), f) ? h('span', { class: 'forma' }, (formas.get(normaliza(f.equipo)) || []).map(chipForma))
      : h('span', { class: 'muted', title: 'Los marcadores guardados no cuadran con la clasificación oficial: están en revisión' }, 'En revisión'));
    const balance = (f) => [f.ganados ?? '—', f.empatados ?? '—', f.perdidos ?? '—'].join('-');
    const tablaCard = h('section', { class: 'tarjeta' },
      cabeceraTabla,
      h('p', { class: 'sub u-nota-pad' }, notaClasificacion),
      aux.error && !usandoOficial ? h('div', { class: 'u-nota-pad' }, cajaError(aux.error, 'No se ha podido consultar la clasificación oficial.')) : null,
      !filasTabla.length ? null : h('div', CAJA_TABLA,
        h('table', { class: 'tabla tabla-clasificacion' },
          h('caption', { class: 'solo-lector' }, 'Clasificación de ' + edicion + ' · ' + grupoNombre
            + (usandoOficial ? ' · jornada ' + jTabla : (tablaActual ? ' · hasta la jornada ' + jornadaActual : ' · sin clasificación publicada para la jornada ' + jTabla))),
          h('thead', null, h('tr', null,
            h('th', { scope: 'col' }, '#'), h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
            h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col', class: 'col-ancha' }, 'G-E-P'),
            sinGoles ? null : h('th', { scope: 'col', class: 'col-ancha' }, 'Goles'),
            sinGoles ? null : h('th', { scope: 'col' }, h('abbr', { title: 'Diferencia de goles' }, 'Dif.')),
            conForma ? h('th', { scope: 'col', class: 'eq col-ancha' }, 'Forma') : null, h('th', { scope: 'col' }, 'Pts'))),
          h('tbody', null, filasTabla.map((f) => {
            const eq = eqDe(f.equipo) || (f.equipo_id
              ? { equipo_id: f.equipo_id, club_id: f.club_id, tiene_escudo: f.tiene_escudo } : null);
            const nombre = f.equipo_id
              ? enlace('/equipo/' + f.equipo_id, { class: 'equipo-nombre' }, f.equipo)
              : nombreEquipo(f.equipo);
            const puntos = h('td', { class: 'pts' }, f.puntos ?? '—');
            /* La sanción y los puntos restados son lo mismo: se dice una vez. */
            if (f.ajuste !== null && f.ajuste < 0 && !(Number(f.sancion) > 0)) {
              puntos.appendChild(h('span', { class: 'ajuste-puntos', title: 'Puntos restados respecto a victorias y empates' }, ' −' + Math.abs(f.ajuste) + ' pts'));
            }
            if (Number(f.sancion) > 0) {
              puntos.appendChild(h('span', { class: 'ajuste-puntos', title: 'Sanción declarada por la federación' }, ' Sanción ' + f.sancion));
            }
            return h('tr', null,
              h('td', null, f.posicion ?? '—'),
              h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(f.equipo, '', eq),
                h('div', { class: 'equipo-pila' }, nombre,
                  h('span', { class: 'detalle-movil' }, h('span', null, [balance(f), golesTexto(f.goles_favor, f.goles_contra, f.ganados, f.perdidos)].filter((x) => x !== '—').join(' · ')), conForma ? formaDe(f) : null)))),
              h('td', null, f.jugados ?? '—'),
              h('td', { class: 'u-sin-partir col-ancha' }, balance(f)),
              sinGoles ? null : h('td', { class: 'col-ancha' }, golesTexto(f.goles_favor, f.goles_contra, f.ganados, f.perdidos)),
              sinGoles ? null : h('td', null, diferenciaTexto(f.goles_favor, f.goles_contra, f.ganados, f.perdidos)),
              conForma ? h('td', { class: 'eq col-ancha' }, formaDe(f)) : null,
              puntos);
          })))));

    const lado = (contenido) => h('div', { class: 'comp-columnas' }, contenido);

    let cuerpo;
    if (!pestanaLista) {
      cuerpo = h('section', { class: 'tarjeta tarjeta-pad' }, cargando());
    } else if (tab === 'clasificacion') {
      cuerpo = lado([tablaCard, h('div', { class: 'pila u-gap-12 comp-lateral-der' }, resumen, sidebarJornada)]);
    } else if (tab === 'jornada') {
      const totalOpciones = Math.max(1, jornadas || Math.min(jSel, 50));
      const opcionesJornada = Array.from({ length: totalOpciones }, (_, i) => i + 1);
      if (jornadaNoPublicada && !opcionesJornada.includes(jSel)) {
        opcionesJornada.unshift(jSel);
      }
      const picker = h('div', { class: 'tarjeta tarjeta-pad u-flex-wrap' },
        h('label', { class: 'etiqueta', for: 'sel-jornada' }, 'Jornada'),
        h('select', {
          id: 'sel-jornada', class: 'u-sel-jornada',
          onchange: (ev) => navega('/competicion/' + id + qs({ tab: 'jornada', jornada: ev.target.value })),
        }, opcionesJornada.map((n) =>
          h('option', { value: n, selected: n === jSel },
            'Jornada ' + n + (jornadaNoPublicada && n === jSel ? ' (no publicada)' : '')))),
        h('span', { class: 'sub' }, jornadaNoPublicada ? 'Jornada no publicada'
          : (jornadaDatos ? plural((jornadaDatos.partidos || []).length, 'partido publicado', 'partidos publicados') : '')),
        enlace('/competicion/' + id, { class: 'boton-secundario u-ml-auto' }, 'Ver clasificación'));
      const lista = jornadaNoPublicada ? h('section', { class: 'tarjeta tarjeta-pad' }, h('p', { class: 'muted', role: 'status' }, textoJornadaNoPublicada))
        : (jornadaDatos && (jornadaDatos.partidos || []).length
          ? h('section', { class: 'tarjeta' }, (jornadaDatos.partidos || []).map(filaPartido))
          : h('section', { class: 'tarjeta tarjeta-pad' }, errorJornada ? cajaError(errorJornada, 'No se pudo cargar esta jornada.') : h('p', { class: 'muted' }, 'No hay partidos publicados para esta jornada.')));
      cuerpo = h('div', { class: 'pila' }, picker, lista);
    } else if (tab === 'pronosticos') {
      const publicados = (datosPron && datosPron.partidos) || [];
      const crucesDisp = (sinResultadosCategoria || suspendidaCovid) ? []
        : crucesPorJugar((preds.cruces || []).filter((c) => Number(c.grupo_id) === id && Number(c.jornada) === jPron),
          publicados, diaMadrid());
      const partidosPron = [...publicados, ...crucesDisp];
      cuerpo = sinResultadosCategoria
        ? aviso(TEXTO_CATEGORIA_SIN_RESULTADOS + '. No se generan pronósticos para esta categoría.', 'info')
        : (suspendidaCovid
          ? aviso(TEXTO_NO_DISPUTADO_COVID + '. No se generan pronósticos.', 'info')
          : h('section', { class: 'tarjeta' },
            h('div', { class: 'tarjeta-cabecera' }, h('h2', null, jPron ? 'Pronósticos de la jornada ' + jPron : 'Pronósticos')),
            errorPron ? h('div', { class: 'tarjeta-pad' }, cajaError(errorPron, 'No se pudo cargar la jornada.'))
              : (jornadas && jPron > jornadas ? h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'La competición no tiene más jornadas por jugar.'))
                : (partidosPron.length ? [errorPreds ? h('p', { class: 'sub u-nota-pad', role: 'status' }, 'Los pronósticos no se han podido cargar ahora.') : null,
                h('p', { class: 'sub u-nota-pad' }, 'Estimaciones de un modelo, no resultados. 1: gana el local · X: empate · 2: gana el visitante.'), partidosPron.map(filaPartido)]
                  : h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Los partidos de esta jornada todavía no están publicados. Fecha por confirmar.'))))));
    } else if (tab === 'estadisticas') {
      if (!stats || stats.error) {
        cuerpo = cajaError(stats && stats.error, 'No se pudieron cargar las estadísticas.');
      } else {
        const r = stats.resumen || {};
        /* Sin un solo resultado publicado, goles y victorias se desconocen: no son cero. */
        const siHay = (v) => (Number(r.con_resultado) > 0 ? v : '—');
        const resumenStats = h('div', { class: 'dato-rejilla' },
          [['Partidos', r.partidos], ['Con resultado', r.con_resultado], ['Goles', siHay(r.goles)], ['Media por partido', r.con_resultado ? (r.goles / r.con_resultado).toFixed(2).replace('.', ',') : '—'], ['Victorias locales', siHay(r.local)], ['Empates', siHay(r.empate)], ['Victorias visitantes', siHay(r.visitante)], ['Actas completas', siHay(r.actas_correctas)]]
            .map(([k, v]) => h('div', { class: 'dato' }, h('strong', null, v ?? '—'), h('span', null, k))));
        /* La copia de respaldo trae el resumen y los tramos, sin personas: lo que no lleva no es «sin goleadores». */
        const reducida = !stats.eventos && Array.isArray(stats.tramos);
        const tramos = (stats.eventos && stats.eventos.tramos) || stats.tramos || [];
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
              goleadores.length ? h('div', CAJA_TABLA, h('table', { class: 'tabla' },
                h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Jugador'), h('th', { scope: 'col', class: 'eq' }, 'Equipo'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col' }, 'PJ'))),
                h('tbody', null, goleadores.slice(0, 12).map((j) => h('tr', null,
                  h('td', { class: 'eq' }, enlace('/jugador/' + j.persona_id, null, j.nombre)),
                  h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(j.equipo || '', '', { club_id: j.club_id, tiene_escudo: j.tiene_escudo }), h('span', null, j.equipo || '—'))),
                  h('td', { class: 'pts' }, j.goles ?? '—', enPropia(j.propias) ? h('span', { class: 'sub u-block' }, enPropia(j.propias)) : null),
                  h('td', null, j.partidos ?? '—')))))) :
                h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, reducida ? 'La copia de respaldo no incluye goleadores ni tarjetas.' : 'Sin goleadores publicados.')))),
          tarjetas.length ? h('section', { class: 'tarjeta' },
            h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Tarjetas por equipo')),
            h('div', CAJA_TABLA, h('table', { class: 'tabla' },
              h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Equipo'), h('th', { scope: 'col' }, 'Amarillas'), h('th', { scope: 'col' }, 'Rojas'))),
              h('tbody', null, tarjetas.map((t) => h('tr', null, h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(t.equipo || '', '', eqPorId.get(Number(t.equipo_id))), eqPorId.get(Number(t.equipo_id)) ? enlace('/equipo/' + t.equipo_id, null, t.equipo) : h('span', null, t.equipo))), h('td', null, t.amarillas ?? '—'), h('td', null, t.rojas ?? '—'))))))) : null);
      }
    } else if (tab === 'final') {
      const filasSim = (simMap && simMap.get(id)) || [];
      if (errorSim) {
        cuerpo = cajaError(errorSim, 'No se pudo cargar la clasificación estimada.');
      } else if (sinResultadosCategoria) {
        cuerpo = aviso(TEXTO_CATEGORIA_SIN_RESULTADOS + '. No se calcula clasificación estimada.', 'info');
      } else if (!filasSim.length) {
        cuerpo = aviso(suspendidaCovid ? 'Competición suspendida en marzo de 2020 por la COVID-19. No tiene clasificación estimada.' : terminada ? 'Esta competición ya terminó: no hay clasificación estimada, sólo la definitiva.' : 'Todavía no hay una clasificación estimada publicada para este grupo.', 'info');
      } else {
        const filas = filasSim.slice().sort((a, b) => a.posicion_esperada - b.posicion_esperada);
        const alcance = alcanceEstimacion(filas[0]);
        cuerpo = h('section', { class: 'tarjeta' },
          h('div', { class: 'tarjeta-cabecera' }, h('h2', null, alcance.titulo)),
          alcance.texto ? h('p', { class: 'tarjeta-pad muted' }, alcance.texto) : null,
          h('p', { class: 'sub u-nota-pad' }, 'Simulación del modelo con los partidos que quedan: puestos y puntos esperados, no resultados.'),
          h('div', CAJA_TABLA,
            h('table', { class: 'tabla tabla-clasificacion' },
              h('thead', null,
                h('tr', null,
                  h('th', { scope: 'col' }, '#'),
                  h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
                  h('th', { scope: 'col' }, 'Puntos'),
                  h('th', { scope: 'col' }, 'Prob. 1º'),
                  h('th', { scope: 'col', class: 'col-ancha' }, 'Más probable'),
                  h('th', { scope: 'col', class: 'col-ancha' }, 'Puesto medio'))),
              h('tbody', null, filas.map((f, i) => {
                const probs = Array.isArray(f.prob_posiciones) ? f.prob_posiciones.map(numeroFinito) : [];
                const maxI = probs.reduce((me, v, i) => (v !== null && v > me.v ? { i, v } : me), { i: -1, v: -1 }).i;
                const eq = eqPorId.get(Number(f.equipo_id));
                const nombre = (eq && eq.nombre) || f.equipo;
                const probable = maxI >= 0 ? (maxI + 1) + 'º (' + pct(probs[maxI], 1) + ')' : '—';
                const medio = numeroFinito(f.posicion_esperada)?.toFixed(1).replace('.', ',') ?? '—';
                return h('tr', null,
                  h('td', null, i + 1),
                  h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' }, escudo(nombre, '', eq),
                    h('div', { class: 'equipo-pila' }, eq ? enlace('/equipo/' + f.equipo_id, null, nombre) : h('span', null, nombre),
                      h('span', { class: 'detalle-movil' }, 'Más probable: ' + probable + ' · puesto medio: ' + medio)))),
                  h('td', { class: 'pts' }, numeroFinito(f.puntos_medios)?.toFixed(1).replace('.', ',') ?? '—'),
                  h('td', null, probs.length ? pct(probs[0], 1) : '—'),
                  h('td', { class: 'col-ancha' }, probable),
                  h('td', { class: 'col-ancha' }, medio));
              })))));
      }
    }

    cont.appendChild(h('div', { class: 'pila' }, cabeceraCard, tab === 'clasificacion' ? null : resumen, cuerpo));
    if (tabsCaja) situaPestanaActiva(tabsCaja);
  };
  const muestra = () => { if (vivo() && cont.muestra) cont.muestra(); };
  const actualiza = () => { if (vivo()) repinta(cont, pinta); };
  const catalogoAlPintar = Boolean(cat);
  const predsAlPintar = predsLeidas !== null;
  vacia(cont);
  pinta();
  if (cont.avisoCopia) cont.avisoCopia();
  if (pestanaLista) { muestra(); if (tabsCaja) situaPestanaActiva(tabsCaja); }

  const tareas = [];
  if (!catalogoAlPintar) tareas.push(catP.then((c) => { if (c) { cat = c; actualiza(); } }));
  if (!predsAlPintar) tareas.push(predsP.then(actualiza));
  if (buscandoSiguiente) {
    tareas.push(leeJornada(jSel + 1).catch(() => null).then((d) => { jornadaSiguiente = d; buscandoSiguiente = false; actualiza(); }));
  }
  const pestanaCargada = () => { pestanaLista = true; actualiza(); muestra(); if (tabsCaja) situaPestanaActiva(tabsCaja); };
  if (tab === 'estadisticas') {
    tareas.push(apiGet('/estadisticas/competicion/' + id).catch((e) => ({ error: e })).then((s) => { stats = s; pestanaCargada(); }));
  }
  if (tab === 'final') {
    tareas.push(cargaSimulacion().then((m) => { simMap = m; }, (e) => { errorSim = e; }).then(pestanaCargada));
  }
  if (tab === 'pronosticos') {
    tareas.push((async () => {
      await predsP;
      const lee = async (n) => (n === jSel && jornadaDatos ? jornadaDatos : leeJornada(n));
      try {
        const actual = await lee(jornadaActual);
        const delGrupo = (x) => Number(x.grupo_id) === id;
        const previstas = Number(juntos().jornadas_previstas || 0) || 0;
        jPron = jornadaDePronostico(jornadaActual, actual.partidos, diaMadrid(),
          [...(predsLeidas.pendientes || []), ...(predsLeidas.cruces || [])].filter(delGrupo));
        if (jPron === jornadaActual) datosPron = actual;
        else if (!previstas || jPron <= previstas) {
          try { datosPron = await lee(jPron); } catch (e) { if (e && e.status !== 404) throw e; datosPron = { partidos: [] }; }
        }
      } catch (e) { errorPron = e; }
      pestanaCargada();
    })());
  }
  if (formaPendiente) {
    tareas.push((async () => {
      /* Sólo hacen falta los equipos de las filas que se enseñan. */
      const jTabla = jSel > jornadaActual ? jornadaActual : jSel;
      const restantes = new Set([...tabla, ...(oficial[String(jTabla)] || [])].filter((f) => f.equipo).map((f) => normaliza(f.equipo)));
      const conteo = new Map();
      const loteResultados = new Map();
      const cargaForma = async (n) => {
        try { return await leeJornada(n); }
        catch (e) {
          if (e && e.status === 404) return null;
          /* Los 502, 503 y 504 ya se reintentaron al pedir; aquí, sólo un corte de red o un 500. */
          if (!e || !e.status || e.status === 500) {
            await pausa(350);
            try { return await leeJornada(n); } catch { /* queda sin cargar */ }
          }
          formaSinCargar = true;
          return null;
        }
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
      /* De entrada las cinco que casi siempre bastan; si alguien descansó, de una en una. */
      const minima = Math.max(1, jSel - 14);
      let n = jSel;
      for (let tanda = forma; n >= minima && restantes.size > 0 && !formaSinCargar; tanda = 1) {
        const nums = [];
        while (nums.length < tanda && n >= minima) { nums.push(n); n -= 1; }
        const lote = await Promise.all(enTandas(nums, 3, async (j) => ({ j, d: await cargaForma(j) })));
        if (!vivo()) return;
        for (const { j, d } of lote) {
          if (!d) continue;
          loteResultados.set(j, d);
          anota(d);
        }
      }
      for (const [jor, d] of [...loteResultados.entries()].sort((a, b) => a[0] - b[0])) {
        for (const p of d.partidos || []) {
          if (p.goles_local === null || p.goles_local === undefined || p.goles_visitante === null || p.goles_visitante === undefined) continue;
          const gl = Number(p.goles_local), gv = Number(p.goles_visitante);
          const kl = normaliza(p.local), kv = normaliza(p.visitante);
          const local = formas.get(kl) || [];
          const visit = formas.get(kv) || [];
          const title = 'J' + jor + ' \u00b7 ' + p.local + ' ' + gl + '-' + gv + ' ' + p.visitante;
          local.push({ r: gl > gv ? 'V' : gl === gv ? 'E' : 'D', title });
          visit.push({ r: gv > gl ? 'V' : gv === gl ? 'E' : 'D', title });
          formas.set(kl, local.slice(-forma));
          formas.set(kv, visit.slice(-forma));
        }
      }
      formaPendiente = false;
      actualiza();
    })());
  }
  await Promise.all(tareas);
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
      return h('td', {
        class: 'matriz-celda ' + claseCalorMatriz(alpha) + (esMarca ? ' matriz-marca' : ''),
        title: 'Local ' + i + ' - Visitante ' + j + ': ' + pct(v, 1),
      }, v < 0.05 ? '·' : pct(v, v < 10 ? 1 : 0).replace(' %', ''));
    })));
  return h('details', { class: 'matriz-caja', open: true },
    h('summary', null, 'Matriz de resultados probables'),
    h('p', { class: 'sub' }, 'Filas: goles del local · columnas: goles del visitante. En porcentaje.'),
    h('div', CAJA_TABLA,
      h('table', { class: 'matriz' },
        h('caption', null, 'Probabilidad de cada marcador'),
        h('thead', null, cabecera),
        h('tbody', null, filas))));
}

function etiquetaRol(rol) {
  return String(rol || '')
    .replace(/DEL\.\s*Campo/i, 'Delegado de campo')
    .replace(/DEL\.\s*Equipo/i, 'Delegado de equipo')
    .replace(/2[ºo]\s*Entrenador/i, 'Segundo entrenador');
}
/* Sin identificador no se enlaza: dos personas pueden llamarse igual. */
function nombreJugador(x) {
  return x.persona && x.persona_id && (!x.sujeto_tipo || x.sujeto_tipo === 'jugador') ? enlace('/jugador/' + x.persona_id, null, x.persona) : x.persona || '—';
}
async function vistaPartido(cont, token, ruta) {
  cont.appendChild(cargando('Cargando partido…'));
  const id = ruta.id;
  let acta = null;
  let pred = null;
  let basico = null;
  let error = null;
  const fases = pideFases();
  try {
    [acta, pred, basico] = await Promise.all([
      apiGet('/acta/' + id).catch((e) => { if (e && e.status === 404) return null; throw e; }),
      cargaPrediccion(id).catch(() => null),
      apiGet('/publico/partido/' + id).catch(() => null),
    ]);
  } catch (e) { error = e; }
  if (token !== tokenRender) return;
  const copiaDel = error ? await fechaDeCopia() : '';
  if (token !== tokenRender) return;
  vacia(cont);
  if (!acta && !pred && !basico) {
    ponTitulo('Partido no disponible — Fondo Popular');
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Partido')),
      h('h1', null, error ? 'No se pudo cargar el partido' : 'Partido sin datos'),
      error ? cajaError(error) : aviso('Este partido no existe o todavía no tiene datos publicados.', 'info'),
      error && (!error.status || error.status >= 500) && copiaDel ? aviso('La copia de respaldo del ' + copiaDel + ' no incluye este partido.', 'info') : null,
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  const base = { ...(pred || {}), ...(basico || {}), ...(acta || {}) };
  if ((!base.federacion || base.categoria == null || base.ambito == null) && base.grupo_id) {
    const cat = await cargaCatalogoEntero().catch(() => null);
    if (token !== tokenRender) return;
    const g = ((cat && cat.grupos) || []).find((x) => Number(x.grupo_id) === Number(base.grupo_id));
    if (g) {
      base.federacion = base.federacion || g.federacion;
      base.categoria = base.categoria ?? g.categoria;
      base.ambito = base.ambito ?? g.ambito;
      base.partidos_con_resultado = base.partidos_con_resultado ?? g.partidos_con_resultado;
      base.resultados_no_publicados = base.resultados_no_publicados ?? g.resultados_no_publicados;
      base.suspendida_covid = base.suspendida_covid ?? g.suspendida_covid;
    }
  }
  if (situaEnPortal(base.federacion)) return;
  const soloMarcador = Boolean(basico && !acta && !pred);
  ponTitulo((base.local || 'Partido') + ' - ' + (base.visitante || '') + ' — Fondo Popular');
  const pinta = () => {
    const conRes = base.goles_local !== null && base.goles_local !== undefined && base.goles_visitante !== null && base.goles_visitante !== undefined;
    const motivoPartido = conRes ? null : textoMotivoSinResultado(base);
    const [p1, px, p2] = normalizaTerna(pred ? pred.p_local : acta && acta.pred_local,
      pred ? pred.p_empate : acta && acta.pred_empate,
      pred ? pred.p_visitante : acta && acta.pred_visitante);
    const sumaPred = [p1, px, p2].reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0);
    const hayPred = Number.isFinite(p1) && Number.isFinite(px) && Number.isFinite(p2) && sumaPred > 0.5;
    const marcadorProb = pred ? pred.marcador_probable : (acta && acta.pred_marcador);
    const probMarcador = numeroFinito(pred ? pred.prob_marcador : acta && acta.pred_prob_marcador);
    const resultadoReal = conRes ? (base.goles_local > base.goles_visitante ? '1' : base.goles_local === base.goles_visitante ? 'X' : '2') : null;
    const enlaceComp = '/competicion/' + base.grupo_id + qs({ tab: 'jornada', jornada: base.jornada });
    const cabecera = migas(
      enlace('/', null, 'Inicio'),
      enlace('/competiciones' + qs({ fed: base.federacion }), null, nombreFederacion(base)),
      enlace('/competicion/' + base.grupo_id, null, sinRepetidos(nombreBonito(base.edicion) || 'Competición', nombreGrupo(base.grupo, base))),
      h('span', { 'aria-current': 'page' }, [base.jornada ? 'Jornada ' + base.jornada : null, acta ? 'Acta' : 'Partido'].filter(Boolean).join(' · ')));
    const fecha = fechaIsoCorta(base.fecha || base.fecha_prevista);
    const campoIdPartido = parseId(base.campo_id ?? base.venue_id);
    const metaNodos = [fecha ? fechaLarga(fecha) : 'Fecha por confirmar', horaValida(base.hora) || 'Hora sin confirmar'];
    if (base.campo) {
      const campoTxt = nombreBonito(base.campo);
      metaNodos.push(campoIdPartido ? enlace('/campo/' + campoIdPartido, { class: 'marcador-meta-enlace' }, campoTxt) : campoTxt);
    }
    const escudoL = { club_id: base.local_club_id, tiene_escudo: base.local_tiene_escudo };
    const escudoV = { club_id: base.visitante_club_id, tiene_escudo: base.visitante_tiene_escudo };
    const goles = conRes ? goleadoresDe(acta && acta.eventos, base.goles_local, base.goles_visitante) : null;
    const equipoMarcador = (nombre, id, info) => (id
      ? enlace('/equipo/' + id, { class: 'marcador-equipo' }, escudo(nombre, 'escudo-grande-xl', info), h('strong', null, nombre))
      : h('div', { class: 'marcador-equipo' }, escudo(nombre, 'escudo-grande-xl', info), h('strong', null, nombre)));
    const listaGoles = (lado) => h('ul', { class: 'marcador-goles marcador-goles-' + lado, 'aria-label': 'Goles de ' + (base[lado] || lado) },
      goles[lado].map((g) => h('li', null, g.nombre + ' ' + g.minutos.join(', '))));
    const panel = h('section', { class: 'marcador-panel' },
      h('div', { class: 'marcador-meta' }, h('span', null, metaNodos.flatMap((x, idx) => (idx ? [' · ', x] : [x])))),
      h('div', { class: 'marcador-fila' },
        equipoMarcador(base.local, base.local_id, escudoL),
        h('div', { class: 'marcador-centro' },
          h('span', { class: 'marcador-numero' }, conRes ? base.goles_local + ' - ' + base.goles_visitante : 'vs'),
          h('span', { class: 'marcador-estado' }, base.marcador_en_revision === true ? 'Marcador en revisión'
            : estadoPartido(base))),
        equipoMarcador(base.visitante, base.visitante_id, escudoV)),
      goles && (goles.local.length || goles.visitante.length)
        ? h('div', { class: 'marcador-goleadores' }, listaGoles('local'), h('span', { class: 'marcador-balon', 'aria-hidden': 'true' }, '⚽'), listaGoles('visitante'))
        : null,
      h('div', { class: 'marcador-enlace' }, enlace(enlaceComp, null, 'Ver la jornada y la competición')));

    const diaGenPred = pred && /^(\d{4}-\d\d-\d\d)/.test(String(pred.generado_en || '')) ? String(pred.generado_en).slice(0, 10) : '';
    const diaPartidoPred = pred ? fechaIsoCorta(pred.fecha || fecha) : '';
    const etiquetaPrevia = !diaGenPred || !diaPartidoPred ? 'Estimación del modelo'
      : (diaGenPred < diaPartidoPred ? 'Estimación previa del modelo'
        : (diaGenPred > diaPartidoPred ? 'Cálculo posterior al partido: no es una previsión previa'
          : 'Estimación del modelo del mismo día: no es una previsión previa'));
    const [wp1, wpx, wp2] = reparteAnchos(p1, px, p2);
    const tarjetaPred = (hayPred && !motivoPartido) ? h('section', { class: 'tarjeta tarjeta-pred' },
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
        + (pred && /^(\d{4}-\d\d-\d\d)/.test(String(pred.generado_en || '')) ? ' · generada el ' + fechaCorta(String(pred.generado_en).slice(0, 10)) : '')
        + ', no un resultado publicado.'),
      cifrasPrediccion(pred),
      pred ? pintaMatriz(pred) : null) : null;

    const eventos = acta && Array.isArray(acta.eventos) ? acta.eventos : [];
    let avisoAdmin = null;
    let desgloseIncompleto = false;
    let sinDetalleDeGoles = false;
    if (acta && conRes) {
      const golesEvL = eventos.filter((e) => String(e.tipo || '').toLowerCase() === 'gol' && (e.lado_beneficiado || e.lado) === 'local').length;
      const golesEvV = eventos.filter((e) => String(e.tipo || '').toLowerCase() === 'gol' && (e.lado_beneficiado || e.lado) === 'visitante').length;
      if (golesEvL !== Number(base.goles_local) || golesEvV !== Number(base.goles_visitante)) {
        desgloseIncompleto = true;
        sinDetalleDeGoles = golesEvL + golesEvV === 0;
        avisoAdmin = h('div', { class: 'aviso aviso-info' },
          sinDetalleDeGoles ? 'El acta publicada todavía no detalla los goles.' : 'El marcador publicado (' + base.goles_local + '-' + base.goles_visitante + ') no cuadra con los goles registrados en el acta (' + golesEvL + '-' + golesEvV + '). El desglose de goles no est' + String.fromCharCode(225) + ' completo.');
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
      eventos.length ? agrupaCambios(eventos.slice().sort((a, b) => (a.minuto == null ? 999 : Number(a.minuto)) - (b.minuto == null ? 999 : Number(b.minuto)) || (Number(a.minuto_extra) || 0) - (Number(b.minuto_extra) || 0) || Number(a.evento_id || 0) - Number(b.evento_id || 0))).map((grupo) => {
        const ev = grupo[0];
        const ladoRaw = String(ev.tipo || '').toLowerCase() === 'gol' ? (ev.lado_beneficiado || ev.lado) : ev.lado;
        const lado = ladoRaw === 'local' ? 'local' : (ladoRaw === 'visitante' ? 'visitante' : null);
        const info = tipoEvento(ev);
        const bloque = esCambio(ev)
          ? h('span', { class: 'evento-cambios' }, grupo.map((x) => {
            const i = tipoEvento(x);
            return h('span', { class: 'evento-cambio' },
              h('span', { class: 'evento-badge ' + i.clase, 'aria-hidden': 'true' }, i.badge),
              h('span', { class: 'solo-lector' }, i.texto + ': '),
              h('span', { class: 'evento-nombre u-inline' }, nombreJugador(x)));
          }))
          : h('span', null,
            h('span', { class: 'evento-badge ' + (info.clase || ''), 'aria-hidden': 'true' }, info.badge),
            h('span', { class: 'evento-nombre u-inline' }, nombreJugador(ev)),
            h('span', { class: 'evento-tipo' }, info.texto));
        return h('div', { class: 'evento' },
          h('div', { class: 'evento-local' }, lado === 'local' ? bloque : null),
          h('div', { class: 'evento-minuto' }, h('span', null, minutoTxt(ev))),
          h('div', { class: 'evento-visitante' }, lado === 'visitante' ? bloque : null));
      }) : h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, conRes ? 'Sin eventos publicados.' : 'Sin eventos todavía.'))) : null;

    const arbitroPrincipalId = parseId(base.arbitro_id);
    const oficiales = (acta && Array.isArray(acta.oficiales) ? acta.oficiales : [])
      .filter((o) => o && !esPendienteDesignacion(o.persona))
      .map((o) => {
        if (parseId(o.persona_id ?? o.arbitro_id ?? o.id)) return o;
        return arbitroPrincipalId && /principal|rbitro/i.test(o.rol || '') ? { ...o, arbitro_id: arbitroPrincipalId } : o;
      });
    const arbitro = oficiales.find((o) => /principal|rbitro/i.test(o.rol || '')) || oficiales[0];
    const rolOficial = (rol) => ({ principal: 'Árbitro principal', asistente1: 'Árbitro asistente 1', asistente2: 'Árbitro asistente 2', cuarto: 'Cuarto árbitro' }[rol] || rol || 'Árbitro');
    const nombreOficial = (o) => {
      const aid = parseId(o.persona_id ?? o.arbitro_id ?? o.id);
      const nom = o.persona ? nombreBonito(o.persona) : '—';
      return aid && o.persona ? enlace('/arbitro/' + aid, null, nom) : nom;
    };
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
        h('div', { class: 'tarjeta-cabecera' }, h('h3', null, ladoNombre[lado] || lado), h('span', { class: 'sub' }, plural(titulares.length, 'titular', 'titulares') + ' · ' + plural(suplentes.length, 'suplente', 'suplentes'))),
        titulares.map((j) => h('div', { class: 'alineacion' },
          h('div', { class: 'alineacion-jugador' },
            h('span', null, j.dorsal ? j.dorsal + ' · ' : '', nombreJugador(j), j.capitan ? ' (c)' : ''),
            h('span', null, j.portero ? 'Portero' : (j.posicion || ''))))),
        suplentes.length ? h('div', { class: 'alineacion' },
          h('div', { class: 'alineacion-titulo' }, 'Suplentes'),
          h('div', { class: 'alineacion-lista' }, suplentes.map((j) => h('div', { class: 'alineacion-jugador' },
            h('span', null, j.dorsal ? j.dorsal + ' · ' : '', nombreJugador(j), j.condicion === 'called_up_unknown' ? ' (convocado)' : ''),
            h('span', null, j.posicion || ''))))) : null,
        staff.length ? h('div', { class: 'alineacion cuerpo-tecnico' },
          h('div', { class: 'alineacion-titulo' }, 'Cuerpo técnico'),
          h('div', { class: 'alineacion-lista' }, staff.map((t) => h('div', { class: 'alineacion-jugador' },
            h('span', null, t.persona || '—'), h('span', null, etiquetaRol(t.rol)))))) : null);
    }).filter(Boolean);

    const laterales = h('aside', { class: 'pila' },
      h('section', { class: 'tarjeta tarjeta-pad' },
        h('h2', null, oficiales.length > 1 ? 'Árbitros' : 'Árbitro'),
        arbitro ? oficiales.map((o) => h('p', { class: 'u-mt-5' }, h('strong', null, nombreOficial(o)), o.rol ? h('span', { class: 'sub u-block' }, rolOficial(o.rol)) : null)) : h('p', { class: 'muted u-mt-5' }, 'Sin árbitro designado')),
      acta ? h('section', { class: 'tarjeta tarjeta-pad' },
        h('h2', null, 'Acta'),
        h('p', { class: 'u-mt-5-b' }, etiquetaCalidad(acta.calidad_acta)),
        h('p', { class: 'sub u-mt-3' }, sinDetalleDeGoles ? 'Sin detalle de goles publicado.' : desgloseIncompleto ? 'El marcador no cuadra con los goles del acta.' : (alineaciones.length ? 'Con alineaciones y eventos.' : 'Sin alineaciones publicadas.'))) : null);

    const bloqueAlineaciones = ladoBloques.length ? h('div', { class: 'pila' }, h('h2', null, 'Alineaciones'), h('div', { class: 'lado-grid' }, ladoBloques)) : null;
    const bloqueActa = acta ? h('div', { class: 'acta-columnas' }, cronologia, laterales) : null;
    const bloqueEnfrentamientos = enfrentamientosDe(acta);
    cont.appendChild(h('div', { class: 'pila' },
      cabecera,
      h('h1', { class: 'solo-lector' }, (base.local || 'Local') + ' contra ' + (base.visitante || 'visitante')),
      soloMarcador ? aviso(conRes ? 'Marcador publicado; todavía no hay acta ni pronóstico para este partido.'
        : 'Sin resultado, acta ni pronóstico publicados.', 'info') : null,
      panel,
      base.posible_resolucion === true ? aviso(TEXTO_RESOLUCION, 'info') : avisoAdmin,
      ...(conRes && acta
        ? [bloqueActa, bloqueAlineaciones, tarjetaPred, bloqueEnfrentamientos]
        : [tarjetaPred, bloqueActa, bloqueEnfrentamientos, bloqueAlineaciones])));
  };
  pinta();
  if (cont.muestra) cont.muestra();
  await completaFases(fases, cont, token, pinta);
}

/* Goleadores por equipo beneficiado. Si los goles del acta no suman el marcador, no se listan. */
function goleadoresDe(eventos, golesLocal, golesVisitante) {
  const goles = (Array.isArray(eventos) ? eventos : []).filter((e) => String(e.tipo || '').toLowerCase() === 'gol');
  const salida = {};
  for (const [lado, total] of [['local', golesLocal], ['visitante', golesVisitante]]) {
    const suyos = goles.filter((e) => (e.lado_beneficiado || e.lado) === lado)
      .sort((a, b) => Number(a.minuto ?? 999) - Number(b.minuto ?? 999));
    if (suyos.length !== Number(total)) return null;
    const porPersona = new Map();
    for (const e of suyos) {
      const propia = /propia/i.test(e.subtipo || '');
      const nombre = (e.persona || 'Sin nombre') + (propia ? ' (p.p.)' : '');
      const clave = (e.persona_id || e.persona || 'ev' + porPersona.size) + '|' + propia;
      if (!porPersona.has(clave)) porPersona.set(clave, { nombre, minutos: [] });
      const minuto = e.minuto === null || e.minuto === undefined ? '' : e.minuto + (e.minuto_extra ? '+' + e.minuto_extra : '') + "'";
      const penalti = String(e.subtipo || '').toLowerCase() === 'penalti' ? ' (pen.)' : '';
      porPersona.get(clave).minutos.push((minuto + penalti).trim());
    }
    salida[lado] = [...porPersona.values()].map((g) => ({ nombre: g.nombre, minutos: g.minutos.filter(Boolean) }));
  }
  return salida;
}
function esCambio(ev) { return /^(cambio|sustituci[oó]n|entra|sale)$/i.test(String(ev && ev.tipo || '')); }
/* Seis cambios en el mismo minuto son un bloque, no seis filas. No se emparejan quién entra por quién. */
/* Sólo se juntan los seguidos: con un gol o una tarjeta en medio, el orden del acta se respeta. */
function agrupaCambios(eventos) {
  const filas = [];
  let claveAbierta = null;
  for (const ev of eventos) {
    const clave = esCambio(ev) && ev.minuto !== null && ev.minuto !== undefined ? [ev.minuto, ev.minuto_extra || 0, ev.lado].join('|') : null;
    if (clave && clave === claveAbierta) filas[filas.length - 1].push(ev);
    else filas.push([ev]);
    claveAbierta = clave;
  }
  return filas;
}
function cifrasPrediccion(pred) {
  if (!pred) return null;
  const decimal = (v) => (numeroFinito(v) === null ? null : numeroFinito(v).toFixed(2).replace('.', ','));
  const xl = decimal(pred.xg_local), xv = decimal(pred.xg_visitante);
  const cifras = [
    xl === null && xv === null ? null : ['Goles esperados', (xl ?? '—') + ' - ' + (xv ?? '—')],
    numeroFinito(pred.p_over25) === null ? null : ['Más de 2,5 goles', pct(pred.p_over25, 0)],
    numeroFinito(pred.p_btts) === null ? null : ['Marcan ambos', pct(pred.p_btts, 0)],
  ].filter(Boolean);
  return cifras.length ? h('dl', { class: 'pred-cifras' }, cifras.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) : null;
}
function enfrentamientosDe(acta) {
  const lista = acta && Array.isArray(acta.enfrentamientos) ? acta.enfrentamientos : [];
  if (!lista.length) return null;
  return h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Enfrentamientos anteriores')),
    lista.map((e) => {
      const fecha = fechaIsoCorta(e.fecha);
      return enlace('/partido/' + e.match_id, { class: 'cruce-previo' },
        h('span', { class: 'sub' }, [fecha ? fechaCorta(fecha) + ' ' + fecha.slice(0, 4) : null, e.temporada].filter(Boolean).join(' · ')),
        h('span', { class: 'cruce-previo-linea' },
          h('span', null, e.local), h('strong', null, esJugado(e) ? e.goles_local + ' - ' + e.goles_visitante : '—'), h('span', null, e.visitante)));
    }));
}

async function vistaProximos(cont, token, ruta) {
  cont.appendChild(cargando('Cargando próximos partidos…'));
  let errorPreds = false;
  const [dest, preds, cat] = await Promise.all([cargaDestacados(),
    cargaPredicciones().catch(() => { errorPreds = true; return mapaPredicciones(null); }),
    cargaCatalogo().catch(() => null)]);
  if (token !== tokenRender) return;
  vacia(cont);
  ponTitulo('Próximos partidos — Fondo Popular');
  const params = ruta.params;
  const dias = [7, 14, 30].includes(Number(params.get('dias'))) ? Number(params.get('dias')) : 7;
  const fed = PORTAL ? PORTAL.codigo : params.get('fed') || '';
  const hoy = diaMadrid();
  const hasta = sumaDias(hoy, dias);
  const gruposCat = new Map(((cat && cat.grupos) || []).map((g) => [Number(g.grupo_id), g]));
  const cruces = crucesPorJugar(preds.cruces, dest.proximos, hoy).filter((c) => {
    const g = gruposCat.get(Number(c.grupo_id));
    return g && !esCategoriaSinResultadosGrupo(g) && !esCompeticionSuspendidaCovid(g);
  }).map((c) => {
    const g = gruposCat.get(Number(c.grupo_id));
    return { ...c, edicion: g.edicion, categoria: g.categoria, grupo: g.grupo, temporada: g.temporada, ambito: g.ambito, partidos_con_resultado: g.partidos_con_resultado, resultados_no_publicados: g.resultados_no_publicados, suspendida_covid: g.suspendida_covid, federacion: g.federacion, federacion_nombre: g.federacion_nombre };
  });
  const partidos = [...(dest.proximos || []), ...cruces].sort((a, b) => claveMomento(a).localeCompare(claveMomento(b))).filter((m) => {
    const fecha = fechaIsoCorta(m.fecha);
    if (fecha < hoy || fecha > hasta) return false;
    if (fed && m.federacion !== fed) return false;
    const g = gruposCat.get(Number(m.grupo_id));
    return esPartidoPendiente(m, g);
  });
  const grupos = new Map();
  for (const m of partidos) {
    const key = String(m.grupo_id || m.edicion);
    if (!grupos.has(key)) grupos.set(key, { cab: m, partidos: [] });
    grupos.get(key).partidos.push(m);
  }
  const controles = h('div', { class: 'pila u-gap-10' },
    h('div', { class: 'pastillas' }, [7, 14, 30].map((d) => enlace('/proximos' + qs({ dias: d, fed: PORTAL ? '' : fed }), { class: 'pastilla' + (d === dias ? ' activa' : '') }, d + ' días'))),
    PORTAL ? null : h('div', { class: 'pastillas' },
      enlace('/proximos' + qs({ dias, fed: '' }), { class: 'pastilla' + (!fed ? ' activa' : '') }, 'Todas'),
      Object.entries(FED).map(([k, t]) => enlace('/proximos' + qs({ dias, fed: k }), { class: 'pastilla' + (fed === k ? ' activa' : '') }, t))));
  const lista = grupos.size ? h('div', { class: 'pila' }, [...grupos.values()].map(({ cab, partidos: ps }) => {
    const jPron = jornadaPorFecha(ps.filter((m) => m.cruce || preds.has(Number(m.partido_id))), hoy);
    return h('details', { class: 'grupo-prox', open: true },
      h('summary', null,
        h('span', { class: 'resumen-grupo' },
          h('strong', null, nombreBonito(cab.edicion) + (cab.grupo ? ' · ' + nombreGrupo(cab.grupo, cab) : '')),
          h('span', null, [etiquetaTerritorioPartido(cab), cab.temporada].filter(Boolean).join(' · '))),
        h('span', { class: 'sub' }, plural(ps.length, 'partido', 'partidos'))),
      h('div', { class: 'contenido-grupo' },
        h('div', { class: 'cab-grupo-prox' },
          jPron ? h('h2', null, 'Pronósticos de la jornada ' + jPron) : h('span', null),
          enlace('/competicion/' + cab.grupo_id, { class: 'boton-secundario' }, 'Ver competición')),
        ps.map((m) => tarjetaResumenPartido(m, m.cruce ? m.pred : preds.get(Number(m.partido_id))))));
  })) :
    aviso('No hay próximos partidos publicados para esos filtros.', 'info');
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Próximos partidos')),
    h('div', null, h('h1', null, 'Próximos partidos'),
      h('p', { class: 'sub u-mt-4', 'data-anuncia': '' }, plural(partidos.length, 'partido', 'partidos') + ' en ' + plural(grupos.size, 'grupo', 'grupos') + ' · próximos ' + dias + ' días')),
    controles,
    errorPreds ? aviso('Los pronósticos no se han podido cargar ahora: la lista puede no incluir los cruces que aún no tienen partido publicado.', 'info') : null,
    lista));
}

const MAX_PARTIDOS_ABIERTOS = 40;
/* De viernes a domingo: el fin de semana en curso (o el que viene), el anterior y la semana por delante. */
function rangosRapidos(hoy) {
  const dia = new Date(hoy + 'T12:00:00Z').getUTCDay();
  const sabado = sumaDias(hoy, dia === 0 ? -1 : 6 - dia);
  return [
    { texto: 'Fin de semana pasado', desde: sumaDias(sabado, -8), hasta: sumaDias(sabado, -6) },
    { texto: 'Este fin de semana', desde: sumaDias(sabado, -1), hasta: sumaDias(sabado, 1) },
    { texto: 'Próximos 7 días', desde: hoy, hasta: sumaDias(hoy, 7) },
  ];
}
/* El atajo de «resultados»: de viernes a domingo es el fin de semana en curso; de lunes a jueves, el último jugado. */
function rangoResultados(hoy) {
  const [pasado, este] = rangosRapidos(hoy);
  return [0, 5, 6].includes(new Date(hoy + 'T12:00:00Z').getUTCDay()) ? este : pasado;
}
function filtraCalendario(partidos, fed, temp, texto) {
  return (partidos || []).filter((m) => (!fed || m.federacion === fed) && m.temporada === temp &&
    (!texto || normaliza([m.local, m.visitante, m.edicion, m.grupo].join(' ')).includes(normaliza(texto))));
}
/* Días pedidos a la vez: el servidor atiende pocas consultas al mismo tiempo. */
const DIAS_A_LA_VEZ = 3;
const PAUSA_SEGUNDA_VUELTA = 1500;
async function vistaCalendario(cont, token, ruta) {
  cont.appendChild(cargando('Cargando calendario…'));
  ponTitulo('Calendario — Fondo Popular');
  const vivo = () => token === tokenRender;
  const params = ruta.params;
  const hoy = diaMadrid();
  const desdePedido = params.get('desde');
  const hastaPedido = params.get('hasta');
  const desde = desdePedido === null || desdePedido === '' ? hoy : desdePedido;
  const hasta = hastaPedido === null || hastaPedido === '' ? sumaDias(hoy, 7) : hastaPedido;
  const fed = PORTAL ? PORTAL.codigo : params.get('fed') || '';
  const texto = params.get('texto') || '';
  const pagina = Math.max(1, Number(params.get('pagina') || 1) || 1);
  const tempPedida = params.get('temp') || '';
  await obtenerConfig();
  const fechasMal = errorDeFechas(desde, hasta);
  const dias = [];
  if (!fechasMal) {
    const d0 = new Date(desde + 'T12:00:00Z');
    const d1 = new Date(hasta + 'T12:00:00Z');
    if (Number.isFinite(d0.getTime()) && Number.isFinite(d1.getTime()) && d0 <= d1) {
      const span = Math.round((d1 - d0) / 86400000) + 1;
      if (span >= 1 && span <= 10) {
        for (let i = 0; i < span; i += 1) dias.push(sumaDias(desde, i));
      }
    }
  }
  const filtros = (temporada, d, fin, p) => ({ federacion: fed, temporada, desde: d, hasta: fin, texto, pagina: p, porPagina: 100 });
  const catP = cargaCatalogo().catch(() => ({ temporadas: [] }));
  const predsP = fechasMal ? Promise.resolve(null) : cargaPredicciones().catch(() => false);
  /* Las primeras páginas salen antes que el catálogo sólo cuando la temporada es la de las fechas: una
   * escrita a mano en la dirección se comprueba antes de gastar peticiones en ella. Lo adelantado se
   * aprovecha aunque falle: el día no se vuelve a pedir en el acto, queda para la segunda vuelta. */
  const provisional = fechasMal ? '' : temporadaDe(desde);
  const adelantadas = new Map();
  if (/^\d{4}-\d\d$/.test(provisional) && (!tempPedida || tempPedida === provisional)) {
    for (const d of dias.slice(0, DIAS_A_LA_VEZ)) {
      const promesa = pideCalendario(filtros(provisional, d, d, 1));
      promesa.catch(() => {});
      adelantadas.set(provisional + '|' + d, promesa);
    }
  }
  const cat = await catP;
  if (!vivo()) return;
  const temporadas = Array.isArray(cat.temporadas) && cat.temporadas.length ? cat.temporadas : [temporadaActual()];
  /* Sin temporada en la dirección se deduce de las fechas. */
  const tempFechas = !fechasMal && temporadas.includes(temporadaDe(desde)) ? temporadaDe(desde) : temporadas[0];
  const temp = temporadas.includes(tempPedida) ? tempPedida : tempFechas;
  const avisoTemp = tempPedida && tempPedida !== temp
    ? aviso('La temporada «' + tempPedida + '» no está disponible. Se muestra la ' + temp + '.', 'info') : null;

  const selectFed = h('select', { name: 'fed', id: 'cal-fed' },
    h('option', { value: '' }, 'Todas las federaciones'),
    Object.entries(FED).map(([v, t]) => h('option', { value: v, selected: v === fed }, t)));
  const selectTemp = h('select', { name: 'temp', id: 'cal-temp' },
    temporadas.map((t) => h('option', { value: t, selected: t === temp }, t)));
  const abrirFiltrosCal = Boolean(texto || fechasMal);
  const form = h('form', {
    id: 'filtros-cal',
    class: 'tarjeta tarjeta-pad filtros filtros-cal' + (abrirFiltrosCal ? ' abierto' : ''),
    onsubmit: (ev) => {
      ev.preventDefault();
      navega('/calendario' + qs({
        temp: selectTemp.value, desde: form.elements.desde.value, hasta: form.elements.hasta.value, fed: PORTAL ? '' : selectFed.value, texto: form.elements.texto.value.trim(), pagina: 1,
      }));
    },
  },
  h('div', { class: 'campo' }, h('label', { for: 'cal-desde' }, 'Desde'), h('input', { type: 'date', id: 'cal-desde', name: 'desde', value: desde })),
  h('div', { class: 'campo' }, h('label', { for: 'cal-hasta' }, 'Hasta'), h('input', { type: 'date', id: 'cal-hasta', name: 'hasta', value: hasta })),
  h('div', { class: 'campo' }, h('label', { for: 'cal-temp' }, 'Temporada'), selectTemp),
  PORTAL ? null : h('div', { class: 'campo' }, h('label', { for: 'cal-fed' }, 'Federación'), selectFed),
  h('div', { class: 'campo campo-ancho' }, h('label', { for: 'cal-texto' }, 'Equipo o competición'), h('input', { type: 'search', id: 'cal-texto', name: 'texto', value: texto, placeholder: 'Equipo o competición' })),
  h('div', { class: 'campo' }, h('button', { type: 'submit', class: 'boton', 'data-foco': 'ver-calendario' }, 'Ver calendario')));
  const botonFiltrosCal = h('button', {
    type: 'button', class: 'boton-secundario boton-filtros-cal', 'aria-expanded': abrirFiltrosCal ? 'true' : 'false', 'aria-controls': 'filtros-cal',
    onclick: (ev) => {
      const abierto = form.classList.toggle('abierto');
      ev.currentTarget.setAttribute('aria-expanded', abierto ? 'true' : 'false');
      ev.currentTarget.textContent = abierto ? 'Ocultar filtros' : 'Filtrar fechas / texto';
    },
  }, abrirFiltrosCal ? 'Ocultar filtros' : 'Filtrar fechas / texto');
  const saltoCal = desde === hasta ? 1 : (dias.length || 1);
  const subtituloCal = fechasMal ? ''
    : (desde === hasta
      ? 'Partidos de la temporada ' + temp + ' el ' + fechaCorta(desde)
      : 'Partidos de la temporada ' + temp + ' entre ' + fechaCorta(desde) + ' y ' + fechaCorta(hasta));
  const cabecera = h('div', null,
    h('h1', null, 'Calendario'),
    subtituloCal ? h('p', { class: 'sub u-mt-4' }, subtituloCal) : null,
    h('div', { class: 'pastillas u-mt-12', role: 'group', 'aria-label': 'Fechas rápidas' },
      rangosRapidos(hoy).map((r) => {
        const activo = r.desde === desde && r.hasta === hasta;
        return enlace('/calendario' + qs({ desde: r.desde, hasta: r.hasta, fed: PORTAL ? '' : fed, texto }),
          { class: 'pastilla' + (activo ? ' activa' : ''), 'aria-current': activo ? 'true' : null }, r.texto);
      }),
      !fechasMal ? enlace('/calendario' + qs({ desde: sumaDias(desde, -saltoCal), hasta: sumaDias(hasta, -saltoCal), fed: PORTAL ? '' : fed, texto }),
        { class: 'pastilla', 'aria-label': desde === hasta ? 'Día anterior' : 'Periodo anterior' }, desde === hasta ? '‹ Día anterior' : '‹ Anterior') : null,
      !fechasMal ? enlace('/calendario' + qs({ desde: sumaDias(desde, saltoCal), hasta: sumaDias(hasta, saltoCal), fed: PORTAL ? '' : fed, texto }),
        { class: 'pastilla', 'aria-label': desde === hasta ? 'Día siguiente' : 'Periodo siguiente' }, desde === hasta ? 'Día siguiente ›' : 'Siguiente ›') : null),
    h('div', { class: 'u-mt-10' }, botonFiltrosCal));
  const miga = () => migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Calendario'));
  if (fechasMal) {
    vacia(cont);
    cont.appendChild(h('div', { class: 'pila' }, miga(), cabecera, form, avisoTemp,
      h('div', { class: 'aviso', role: 'alert' }, fechasMal)));
    return;
  }

  /* La página se pinta ya y los partidos entran por días según llegan. */
  let preds = new Map();
  const porDia = new Map();
  const vistos = new Set();
  const incompletos = new Set();
  const secciones = new Map();
  const diasLeidos = new Set();
  const fallos = new Map();
  let muchos = false;
  let terminado = false;
  let frenado = null;
  let pag = {};
  const gruposCal = new Map(((cat && cat.grupos) || []).map((g) => [Number(g.grupo_id), g]));
  const guardados = new Set(guardadosDe(leeGuardados(), fed || null).competiciones.map((g) => Number(g.grupo_id)));
  const tarjeta = (m, conCompeticion) => tarjetaResumenPartido(m, preds.get(Number(m.partido_id)), gruposCal.get(Number(m.grupo_id)), conCompeticion);
  /* Un fin de semana son cientos de partidos: por competición, plegados, y se pintan al abrir. */
  const partidosDelDia = (fecha, delDia, abiertas) => {
    if (!muchos) return h('div', { class: 'tarjeta' }, delDia.map((m) => tarjeta(m, true)));
    const competiciones = new Map();
    for (const m of delDia) {
      const clave = Number(m.grupo_id) || m.edicion || '';
      if (!competiciones.has(clave)) competiciones.set(clave, []);
      competiciones.get(clave).push(m);
    }
    const nombre = (ps) => sinRepetidos(nombreBonito(ps[0].edicion) || 'Competición', nombreGrupo(ps[0].grupo || '', ps[0]));
    const favorita = (ps) => (guardados.has(Number(ps[0].grupo_id)) ? 0 : 1);
    return h('div', { class: 'pila u-gap-10' }, [...competiciones.entries()]
      .sort(([, a], [, b]) => favorita(a) - favorita(b) || nombre(a).localeCompare(nombre(b), 'es', { numeric: true }))
      .map(([clave, ps]) => {
        const id = 'comp-' + fecha + '-' + clave;
        const cuerpo = h('div', { class: 'contenido-comp' });
        const pinta = () => { if (!cuerpo.firstChild) ps.forEach((m) => cuerpo.appendChild(tarjeta(m, false))); };
        const abierta = favorita(ps) === 0 || abiertas.has(id);
        if (abierta) pinta();
        return h('details', { class: 'tarjeta comp-dia', open: abierta, ontoggle: pinta },
          h('summary', { id },
            h('span', { class: 'resumen-grupo' }, h('strong', null, nombre(ps)), h('span', null, etiquetaTerritorioPartido(ps[0]))),
            h('span', { class: 'sub' }, plural(ps.length, 'partido', 'partidos'))),
          cuerpo);
      }));
  };

  const estado = h('p', { class: 'sub', 'data-anuncia': '' });
  const avisos = h('div', { class: 'pila u-gap-10', hidden: true });
  const esperando = cargando('Cargando partidos…');
  const lista = h('div', { class: 'lista-fechas' }, esperando);
  const paginas = h('div', { class: 'pastillas u-center-mt8', hidden: true });
  const avisa = (nodo) => { avisos.hidden = false; avisos.appendChild(nodo); };
  const pintaEstado = () => {
    const resto = (texto ? ' · filtro «' + texto + '»' : '')
      + (incompletos.size ? ' · algunos días no se pudieron cargar completos: ' + [...incompletos].sort().map(fechaCorta).join(', ') : '');
    estado.textContent = !terminado
      ? 'Cargando partidos…' + (vistos.size ? ' ' + plural(vistos.size, 'leído', 'leídos') + ' por ahora' : '')
      : (vistos.size || !incompletos.size ? plural(vistos.size, 'partido mostrado', 'partidos mostrados') : 'Resultado incompleto') + resto;
  };
  const pintaFecha = (fecha) => {
    const vieja = secciones.get(fecha);
    const delDia = (porDia.get(fecha) || []).slice().sort((a, b) => claveMomento(a).localeCompare(claveMomento(b)));
    const falta = incompletos.has(fecha);
    if (!delDia.length && !falta) {
      if (vieja) { vieja.remove(); secciones.delete(fecha); }
      return;
    }
    const abiertas = new Set(vieja ? [...vieja.querySelectorAll('details[open] > summary')].map((x) => x.id) : []);
    const foco = vieja && vieja.contains(document.activeElement) ? claveFoco(document.activeElement) : null;
    const nueva = h('section', null,
      h('div', { class: 'cabecera-fecha' }, h('h2', { class: 'titulo-dia' }, fecha ? fechaLarga(fecha) : 'Fecha por confirmar'),
        h('span', { class: 'sub' }, !falta ? plural(delDia.length, 'partido', 'partidos')
          : delDia.length ? 'al menos ' + plural(delDia.length, 'partido', 'partidos') : 'sin cargar')),
      falta ? h('p', { class: 'sub u-mb-12' }, 'Faltan partidos de este día: no se han podido cargar todos.') : null,
      delDia.length ? partidosDelDia(fecha, delDia, abiertas) : null);
    if (vieja) vieja.replaceWith(nueva);
    else {
      const despues = [...secciones.keys()].filter((k) => k > fecha).sort()[0];
      lista.insertBefore(nueva, despues !== undefined ? secciones.get(despues) : (terminado ? null : esperando));
    }
    secciones.set(fecha, nueva);
    if (foco) ponFoco(foco);
  };
  const incorpora = (r) => {
    const tocadas = new Set();
    for (const m of r.lista) {
      if (vistos.has(m.partido_id)) continue;
      vistos.add(m.partido_id);
      const f = fechaIsoCorta(m.fecha || m.fecha_prevista);
      if (!porDia.has(f)) porDia.set(f, []);
      porDia.get(f).push(m);
      tocadas.add(f);
    }
    if (r.d) {
      if (r.leido) diasLeidos.add(r.d);
      if (r.parcial) incompletos.add(r.d); else incompletos.delete(r.d);
      if (r.falla) fallos.set(r.d, r.falla); else fallos.delete(r.d);
      tocadas.add(r.d);
    }
    /* Con varios días aún en camino se agrupa ya: lo pintado no cambia de forma al llegar el resto. */
    const antes = muchos;
    muchos = vistos.size > MAX_PARTIDOS_ABIERTOS || (!terminado && dias.length > 1);
    if (muchos !== antes) for (const f of secciones.keys()) tocadas.add(f);
    for (const f of tocadas) pintaFecha(f);
    pintaEstado();
  };

  const cargaDia = async (d) => {
    const partidos = [];
    for (let p = 1; p <= 50; p += 1) {
      /* Con la vista abandonada no se sigue pidiendo; con un 429, tampoco. */
      if (!vivo() || frenado) return { d, lista: partidos, leido: p > 1, parcial: true, falla: frenado };
      let sobre;
      try {
        const clave = temp + '|' + d;
        const adelantada = p === 1 ? adelantadas.get(clave) : null;
        adelantadas.delete(clave);
        sobre = await (adelantada || pideCalendario(filtros(temp, d, d, p)));
      } catch (e) {
        if (p === 1 && e && (!e.status || e.status >= 500)) {
          const copia = (await leeInstantanea('/publico/calendario/' + d))?.datos;
          if (copia) return { d, lista: presentaNombres(filtraCalendario(copia.partidos, fed, temp, texto)), leido: true, parcial: Boolean(copia.hayMas), falla: null };
        }
        if (e && e.status === 429) frenado = e;
        return { d, lista: partidos, leido: p > 1, parcial: true, falla: e };
      }
      partidos.push(...sobre.datos);
      if (!(sobre.paginacion && sobre.paginacion.hayMas)) return { d, lista: partidos, leido: true, parcial: false, falla: null };
    }
    return { d, lista: partidos, leido: true, parcial: true, falla: null };
  };

  vacia(cont);
  pintaEstado();
  cont.appendChild(h('div', { class: 'pila' }, miga(), cabecera, form, avisoTemp, estado, avisos, lista, paginas));
  if (cont.avisoCopia) cont.avisoCopia();
  const conPronosticos = predsP.then((p) => {
    if (!vivo()) return;
    if (p === false) { avisa(aviso('Los pronósticos no se han podido cargar ahora.', 'info')); return; }
    if (!p) return;
    preds = p;
    for (const f of [...secciones.keys()]) pintaFecha(f);
  });

  let error = null;
  try {
    if (dias.length) {
      for (const promesa of enTandas(dias, DIAS_A_LA_VEZ, cargaDia)) {
        const r = await promesa;
        if (!vivo()) return;
        incorpora(r);
        if (r.leido && cont.muestra) cont.muestra();
      }
      /* Segunda vuelta, una sola, para lo que falló mientras lo demás respondía. Lo ya leído no se repite. */
      /* Ni lo que el servidor rechazó ni lo que pide esperar más de lo razonable: eso queda para «Reintentar». */
      const repetibles = [...fallos].filter(([, e]) => !(e.status >= 400 && e.status < 500) && !(e.reintentarEn > ESPERA_PEDIDA_MAXIMA));
      const rotos = repetibles.map(([d]) => d);
      if (rotos.length && diasLeidos.size && !frenado) {
        await pausa(Math.max(PAUSA_SEGUNDA_VUELTA, ...repetibles.map(([, e]) => (Number(e.reintentarEn) || 0) * 1000)));
        for (const d of rotos) {
          if (!vivo()) return;
          incorpora(await cargaDia(d));
        }
      }
    } else {
      const sobre = await pideCalendario(filtros(temp, desde, hasta, pagina));
      if (!vivo()) return;
      pag = sobre.paginacion || {};
      incorpora({ d: null, lista: sobre.datos });
      if (cont.muestra) cont.muestra();
    }
  } catch (e) { error = e; }
  const errorDia = [...fallos.values()].pop() || null;
  if (!error && dias.length && !diasLeidos.size) error = errorDia;
  const copiaDel = error ? await fechaDeCopia() : '';
  if (!vivo()) return;
  if (error) {
    vacia(cont);
    cont.appendChild(h('div', { class: 'pila' }, miga(), cabecera, form, avisoTemp,
      cajaError(error, 'No se pudo cargar el calendario: no se sabe qué partidos hay en esas fechas.'),
      (!error.status || error.status >= 500) && copiaDel ? aviso('No hay copia de respaldo de esas fechas (la copia es del ' + copiaDel + ').', 'info') : null));
    return;
  }
  terminado = true;
  esperando.remove();
  /* Han resultado ser pocos: se enseñan sueltos, sin desplegar nada. */
  if (muchos && vistos.size <= MAX_PARTIDOS_ABIERTOS) {
    muchos = false;
    for (const f of [...secciones.keys()]) pintaFecha(f);
  }
  pintaEstado();
  if (!secciones.size) {
    lista.appendChild(incompletos.size
      ? cajaError(errorDia || { status: 503 }, 'Faltan días por cargar: no se sabe si hay partidos en ellos.')
      : aviso('No hay partidos para esos filtros y fechas.', 'info'));
  } else if (incompletos.size) {
    const falta = 'La lista está incompleta: faltan partidos de ' + [...incompletos].sort().map(fechaCorta).join(', ') + '.';
    avisa(errorDia ? cajaError(errorDia, falta) : aviso(falta, 'info'));
  }
  if (!dias.length && (pagina > 1 || pag.hayMas)) {
    paginas.hidden = false;
    for (const nodo of [
      pagina > 1 ? enlace('/calendario' + qs({ temp, desde, hasta, fed: PORTAL ? '' : fed, texto, pagina: pagina - 1 }), { class: 'boton-secundario' }, '‹ Página anterior') : null,
      h('span', { class: 'sub u-self-center' }, 'Página ' + pagina),
      pag.hayMas ? enlace('/calendario' + qs({ temp, desde, hasta, fed: PORTAL ? '' : fed, texto, pagina: pagina + 1 }), { class: 'boton-secundario' }, 'Página siguiente ›') : null,
    ]) if (nodo) paginas.appendChild(nodo);
  }
  /* Los pronósticos pueden tardar o no llegar: la vista ya está completa sin ellos y se añaden cuando lleguen. */
  conPronosticos.catch(() => {});
}

const ETIQUETAS_TIPO = { equipo: 'Equipos', club: 'Clubes', jugador: 'Jugadores', competicion: 'Competiciones', arbitro: 'Árbitros', campo: 'Campos' };
let limiteRechazado = false;
const COMPS_INICIO = 6;
const ORDEN_TIPOS = ['equipo', 'club', 'jugador', 'arbitro', 'campo', 'competicion'];
async function vistaBuscar(cont, token, ruta) {
  const q = (ruta.params.get('q') || '').trim();
  const tipo = TIPOS_BUSQUEDA.includes(ruta.params.get('tipo') || '') ? ruta.params.get('tipo') : '';
  const filtro = (ruta.params.get('filtro') || '').trim();
  const limite = [24, 50].includes(Number(ruta.params.get('limite'))) ? Number(ruta.params.get('limite')) : 0;
  const comps = Math.max(COMPS_INICIO, Math.min(600, Number(ruta.params.get('comps')) || COMPS_INICIO));
  const fed = PORTAL ? PORTAL.codigo : '';
  const señal = controlPeticiones && controlPeticiones.signal;
  cont.appendChild(cargando('Buscando…'));
  const catalogo = cargaCatalogo().catch(() => null);
  ponTitulo((q ? 'Buscar «' + q + '»' : 'Buscar') + ' — Fondo Popular');
  const url = (cambios) => {
    const s = { q, tipo, filtro, limite: limite || '', comps: comps > COMPS_INICIO ? comps : '', ...cambios };
    return '/buscar' + qs(s);
  };
  const input = h('input', { type: 'search', name: 'buscar', value: q, placeholder: 'Equipo, jugador, árbitro o campo…', 'aria-label': 'Buscar', minlength: '2', required: true });
  const form = h('form', {
    class: 'tarjeta tarjeta-pad u-flex-wrap form-busqueda',
    onsubmit: (ev) => { ev.preventDefault(); const t = input.value.trim(); if (t.length >= 2) navega('/buscar' + qs({ q: t, tipo, filtro })); },
  }, input, h('button', { type: 'submit', class: 'boton' }, 'Buscar'));
  const inputFiltro = h('input', {
    type: 'search', name: 'filtro', id: 'acotar', value: filtro, placeholder: PORTAL ? 'Temporada o equipo…' : 'Federación, temporada o equipo…',
  });
  const formFiltro = h('form', {
    class: 'u-flex-wrap form-acotar u-mt-10',
    onsubmit: (ev) => { ev.preventDefault(); navega(url({ filtro: inputFiltro.value.trim() })); },
  }, h('label', { class: 'etiqueta', for: 'acotar' }, 'Acotar la lista'), inputFiltro,
    h('button', { type: 'submit', class: 'boton-secundario' }, 'Acotar'),
    filtro ? enlace(url({ filtro: '' }), { class: 'boton-fantasma' }, 'Quitar') : null,
    h('span', { class: 'sub' }, 'Útil si hay varios con el mismo nombre.'));
  const resultados = [];
  let compsPrimero = false;
  let bloqueComps = null;
  if (q.length < 2) {
    resultados.push(aviso('Escribe al menos dos letras para buscar.', 'info'));
  } else {
    let apiRes = null;
    let apiError = null;
    let sinMas = false;
    try {
      try {
        apiRes = await apiRaiz('/api/buscar' + qs({ q, fed, tipo, limite: limite && !limiteRechazado ? limite : '' }), 60_000, señal);
      } catch (e) {
        if (!((limite || tipo) && e.status === 400)) throw e;
        limiteRechazado = true;
        apiRes = await apiRaiz('/api/buscar' + qs({ q, fed }), 60_000, señal);
      }
    } catch (e) { apiError = e; }
    const cat = await catalogo;
    if (token !== tokenRender) return;
    const filasApi = apiRes && Array.isArray(apiRes.resultados) ? apiRes.resultados : [];
    const estado = estadoBusqueda(apiRes);
    /* Si ya se pidió más y no llega más que antes, el servidor no amplía. */
    if (limite && (limiteRechazado || filasApi.length <= 8)) sinMas = true;
    /* Las competiciones van en su propio bloque: aquí saldrían dos veces. */
    const compsApi = tipo ? 0 : filasApi.filter((x) => x.tipo === 'competicion').length;
    const filas = filtraResultadosBusqueda(filasApi, tipo, filtro)
      .filter((x) => tipo || x.tipo !== 'competicion')
      .sort((a, b) => ORDEN_TIPOS.indexOf(a.tipo) - ORDEN_TIPOS.indexOf(b.tipo));
    if (!tipo || tipo === 'competicion') {
      const grupos = ((cat && cat.grupos) || []).filter((g) => coincideGrupo(g, q))
        .sort((a, b) => String(b.temporada || '').localeCompare(String(a.temporada || '')));
      const vistos = grupos.slice(0, comps);
      /* Si sólo hay competiciones, van delante: «no se ha encontrado nada» no puede ser lo primero. */
      compsPrimero = !apiError && !filasApi.length && grupos.length > 0;
      bloqueComps = h('section', null,
        h('h2', null, 'Competiciones y grupos'),
        h('p', { class: 'sub u-my-4-8' }, !cat ? 'El catálogo de competiciones no está disponible ahora mismo.'
          : !grupos.length ? 'Sin coincidencias en el catálogo'
            : 'Mostrando ' + vistos.length + ' de ' + plural(grupos.length, 'grupo', 'grupos')),
        vistos.length ? seccionesCompeticiones(vistos, grupos) : null,
        grupos.length > vistos.length ? enlace(url({ comps: comps + 24 }), { class: 'boton-secundario u-mt-10 ver-mas' }, 'Ver más competiciones') : null);
    }
    {
      /* Solo se ofrecen los tipos sobre los que el servidor ha contestado algo. */
      const conteo = (t) => filasApi.filter((r) => r.tipo === t).length;
      const tipos = TIPOS_BUSQUEDA.filter((t) => t !== 'competicion' && (tipo || conteo(t) || estado.porTipo[t] !== undefined));
      /* Con un tipo pedido el servidor sólo cuenta ése: los demás van sin cifra, no con un cero falso. */
      const cifra = (t) => (tipo && t !== tipo ? '' : estado.porTipo[t] !== undefined ? estado.porTipo[t] : (estado.hayMas ? '' : conteo(t)));
      const etiqueta = (t) => ETIQUETAS_TIPO[t] + (cifra(t) === '' ? '' : ' (' + cifra(t) + ')');
      const pestanasTipo = h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Tipo de resultado' },
        enlace(url({ tipo: '' }), { class: 'pastilla' + (!tipo ? ' activa' : ''), 'aria-current': !tipo ? 'true' : null }, 'Todos'),
        tipos.map((t) => enlace(url({ tipo: t }), { class: 'pastilla' + (tipo === t ? ' activa' : ''), 'aria-current': tipo === t ? 'true' : null }, etiqueta(t))),
        enlace(url({ tipo: 'competicion' }), { class: 'pastilla' + (tipo === 'competicion' ? ' activa' : ''), 'aria-current': tipo === 'competicion' ? 'true' : null }, 'Competiciones'));
      const compsTotal = parseInt(estado.porTipo.competicion, 10);
      const total = estado.total === null ? null : Math.max(filas.length, estado.total - (Number.isFinite(compsTotal) ? compsTotal : compsApi));
      const mostrando = !filas.length && total === 0 && !filtro ? 'Sin resultados' : 'Mostrando ' + filas.length + (total !== null && !filtro && !tipo ? (estado.acotado ? ' de más de ' : ' de ') + plural(total, 'resultado', 'resultados') : ' ' + (filas.length === 1 ? 'resultado' : 'resultados'))
        + (filtro ? ' con el contexto «' + filtro + '»' : '');
      const puedeMas = !apiError && estado.hayMas && !sinMas && !limiteRechazado && limite < 50;
      const cajaAcotar = apiError || (!filasApi.length && !filtro) ? null
        : (filtro || filasApi.length > 15 ? formFiltro : h('details', { class: 'acotar-caja' }, h('summary', null, 'Acotar la lista por contexto'), formFiltro));
      if (tipo === 'competicion') resultados.push(pestanasTipo);
      else resultados.push(h('section', null,
        h('h2', null, tipo ? ETIQUETAS_TIPO[tipo] : 'Equipos, clubes, jugadores, árbitros y campos'),
        apiError ? cajaError(apiError, 'El buscador de nombres no ha contestado.')
          : h('p', { class: 'sub u-my-4-8', 'data-anuncia': '' }, mostrando),
        apiError ? null : pestanasTipo,
        cajaAcotar,
        apiError ? null : h('div', { class: 'tarjeta u-mt-10' }, listaResultados(tipo ? filasApi : filasApi.filter((x) => x.tipo !== 'competicion'), filas, compsPrimero || compsApi > 0)),
        puedeMas ? enlace(url({ limite: limite ? 50 : 24 }), { class: 'boton-secundario u-mt-10 ver-mas' }, 'Ver más resultados') : null,
        !apiError && estado.hayMas && !puedeMas ? h('p', { class: 'sub u-mt-8' }, 'Hay más coincidencias que no se pueden mostrar aquí: añade apellidos o más palabras para afinar.') : null));
    }
  }
  vacia(cont);
  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Buscar')),
    h('h1', null, PORTAL ? 'Buscar en ' + PORTAL.nombre : 'Buscar'),
    form, ...(compsPrimero ? [bloqueComps, ...resultados] : [...resultados, bloqueComps]),
    PORTAL && q.length >= 2 ? h('p', { class: 'pastillas' }, Object.values(PORTALES).filter((p) => p !== PORTAL).map((p) => h('a', {
      href: urlPortal(p.codigo, '/buscar' + qs({ q, tipo })), class: 'boton-secundario',
    }, 'Buscar «' + q + '» en ' + p.nombre + ' ›'))) : null));
}
/* La federación oficial ocupa media línea y dentro de su portal no dice nada. */
function tramoFederacion(tramo) {
  if (!/^\s*(real\s+)?federaci[oó]n\s.*(castilla|extreme)/i.test(tramo || '')) return tramo || '';
  if (PORTAL) return '';
  return /castilla/i.test(tramo) ? FED['castilla-leon'] : FED.extremadura;
}
function listaResultados(filasApi, filas, hayComps = false) {
  const vacio = (texto) => h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, texto));
  if (!filasApi.length) return vacio(hayComps ? 'Ningún equipo, club, jugador, árbitro o campo se llama así.' : 'No se ha encontrado nada con ese nombre.');
  if (!filas.length) return vacio('Nada con ese tipo y contexto entre los resultados mostrados.');
  const etiquetaTipo = { club: 'Club', jugador: 'Jugador', equipo: 'Equipo', competicion: 'Competición', arbitro: 'Árbitro', campo: 'Campo' };
  const clave = (r) => [r.tipo, r.titulo, r.subtitulo, r.temporada, r.equipo].filter(Boolean).join('|');
  const claves = new Map();
  for (const r of filas) claves.set(clave(r), (claves.get(clave(r)) || 0) + 1);
  return filas.map((r, idx) => {
    const m = /\/(\d+)\s*$/.exec(r.url || '');
    const idRes = parseId(r.entidad_id ?? r.id ?? (m && m[1]));
    const tipoRuta = ['club', 'jugador', 'equipo', 'competicion', 'arbitro', 'campo'].includes(r.tipo) ? r.tipo : null;
    let contexto = sinRepetidos(...[...limpiaSubtitulo(r.subtitulo).split(' · '), r.federacion_nombre || (r.federacion ? FED[r.federacion] : '')].map(tramoFederacion),
      r.temporada, r.tipo === 'jugador' ? nombreBonito(r.equipo) : '');
    if ((claves.get(clave(r)) || 0) > 1) contexto = sinRepetidos(contexto, 'ficha #' + (idRes || (idx + 1)));
    const contenido = [h('span', { class: 'resultado-titulo' }, h('strong', null, ['jugador', 'equipo', 'club', 'arbitro'].includes(r.tipo) ? nombreBonito(r.titulo) : r.titulo),
      contexto ? h('span', { class: 'sub u-block-wrap' }, contexto) : null),
    h('span', { class: 'tipo' }, etiquetaTipo[r.tipo] || r.tipo || '')];
    if (idRes && tipoRuta) return enlace('/' + tipoRuta + '/' + idRes, { class: 'resultado-busqueda' }, contenido);
    return h('div', { class: 'resultado-busqueda' }, contenido);
  });
}

/* ---------- insertar widget ---------- */
const RANGOS_WIDGET = [['proximos', 'Próximos partidos'], ['finde', 'Fin de semana'], ['semana', 'Esta semana'], ['hoy', 'Hoy']];
const TEMAS_WIDGET = [['claro', 'Claro'], ['oscuro', 'Oscuro']];
const PARAMETROS_WIDGET = ['equipos', 'clubes', 'grupos', 'competiciones'];
/* `allow-same-origin` hace falta: sin él el navegador envía `Origin: null` y la API responde 403. */
const SANDBOX_WIDGET = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';
/* La dirección de `/widget/` bajo la raíz de la web (Pages o el servidor). Lo no reconocido vuelve a lo de fábrica. */
function urlWidget(base, parametro, id, { rango, cantidad, tema } = {}) {
  if (!PARAMETROS_WIDGET.includes(parametro) || !parseId(id)) return null;
  const url = new URL('widget/', base);
  const n = Number(cantidad);
  url.searchParams.set(parametro, String(id));
  url.searchParams.set('rango', RANGOS_WIDGET.some(([v]) => v === rango) ? rango : 'proximos');
  url.searchParams.set('cantidad', String(Number.isInteger(n) && n >= 1 && n <= 20 ? n : 5));
  url.searchParams.set('tema', tema === 'oscuro' ? 'oscuro' : 'claro');
  return url.href;
}
/* El código que se pega en otra web. `direccion` sale de `urlWidget`: sólo hay que escapar los «&». */
function codigoWidget(direccion) {
  const titulo = RANGOS_WIDGET.find(([v]) => v === new URL(direccion).searchParams.get('rango'));
  return '<iframe src="' + direccion.replace(/&/g, '&amp;') + '"\n'
    + '        title="' + (titulo ? titulo[1] : RANGOS_WIDGET[0][1]) + ' — Fondo Popular" width="100%" height="420" loading="lazy"\n'
    + '        sandbox="' + SANDBOX_WIDGET + '"\n'
    + '        style="border:0;max-width:640px"></iframe>';
}
async function copiaTexto(texto, caja) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch { /* sin portapapeles o sin permiso */ }
  if (caja.focus) caja.focus();
  if (caja.select) caja.select();
  try { return document.execCommand('copy'); } catch { return false; }
}
function botonWidget(parametro, id, nombre) {
  if (!parseId(id)) return null;
  return h('button', {
    type: 'button', class: 'boton-secundario', 'data-foco': 'insertar-widget', 'aria-haspopup': 'dialog',
    onclick: () => abreDialogoWidget(parametro, id, nombre),
  }, 'Insertar widget');
}
/* Feed ICS público: la raíz de la API incluye /api/v1, igual en Pages que servida por el servidor. */
const TIPOS_ICS = ['equipo', 'competicion', 'campo', 'arbitro'];
function urlIcs(tipo, id, base = API) {
  const n = parseId(id);
  if (!TIPOS_ICS.includes(tipo) || !n || !base) return null;
  return String(base).replace(/\/+$/, '') + '/publico/ics/' + tipo + '/' + n + '.ics';
}
function enlaceIcs(tipo, id, nombre) {
  const href = urlIcs(tipo, id);
  if (!href) return null;
  return h('a', {
    class: 'boton-secundario enlace-ics', 'data-foco': 'anadir-calendario',
    href, target: '_blank', rel: 'noopener noreferrer',
    title: 'Calendario público de ' + (nombre || 'Fondo Popular') + ' sin cuenta: se puede suscribir en Google Calendar, Apple Calendar u Outlook. Se abre en una pestaña nueva.',
  }, 'Añadir a mi calendario');
}
function ayudaIcs() {
  return h('p', { class: 'sub ics-ayuda' },
    'Añadir a mi calendario abre un calendario público sin cuenta: copia la dirección en Google Calendar, Apple Calendar u Outlook para seguir sus partidos en tu agenda.');
}
function abreDialogoWidget(parametro, id, nombre) {
  if (document.getElementById('dialogo-widget')) return;
  const base = new URL(BASE_APP, location.href).href;
  const desplegable = (clave, etiqueta, opciones, valor) => {
    const select = h('select', { id: 'widget-' + clave, onchange: () => actualiza() },
      opciones.map(([v, texto]) => h('option', { value: v }, texto)));
    select.value = valor;
    return { select, campo: h('div', { class: 'campo' }, h('label', { for: 'widget-' + clave }, etiqueta), select) };
  };
  const rango = desplegable('rango', 'Qué partidos', RANGOS_WIDGET, 'proximos');
  const cantidad = desplegable('cantidad', 'Cuántos', Array.from({ length: 20 }, (_, i) => [String(i + 1), String(i + 1)]), '5');
  const tema = desplegable('tema', 'Tema', TEMAS_WIDGET, 'claro');
  const previa = h('div', { class: 'widget-previa' });
  const sinPrevia = h('p', { class: 'aviso', role: 'status', hidden: true },
    'No se ha podido mostrar la vista previa dentro de esta página. Ábrela en otra pestaña para verla.');
  const enOtra = h('a', { class: 'enlace-ver widget-enlace', target: '_blank', rel: 'noopener noreferrer' }, 'Abrir la vista previa en otra pestaña');
  const codigo = h('textarea', { id: 'widget-codigo', class: 'widget-codigo', rows: '6', readonly: true, spellcheck: 'false' });
  const estado = h('p', { class: 'sub widget-estado', role: 'status' });
  const actualiza = () => {
    const direccion = urlWidget(base, parametro, id, { rango: rango.select.value, cantidad: cantidad.select.value, tema: tema.select.value });
    /* Un marco nuevo cada vez: cambiar su `src` añadiría una entrada al historial y «Atrás» se quedaría aquí. */
    const marco = h('iframe', { src: direccion, title: 'Vista previa del widget de ' + nombre, sandbox: SANDBOX_WIDGET });
    /* Si la política de la página o del servidor no deja enmarcarlo, dentro no está el widget. */
    marco.addEventListener('load', () => {
      let dentro = null;
      try { dentro = marco.contentDocument && marco.contentDocument.getElementById('widget'); } catch { /* otro origen */ }
      marco.hidden = !dentro;
      sinPrevia.hidden = Boolean(dentro);
    });
    sinPrevia.hidden = true;
    previa.replaceChildren(marco);
    enOtra.setAttribute('href', direccion);
    codigo.value = codigoWidget(direccion);
    estado.textContent = '';
  };
  const cierra = () => {
    if (!dialogo.parentNode) return;
    window.removeEventListener('hashchange', cierra);
    if (dialogo.open && dialogo.close) dialogo.close();
    dialogo.remove();
    /* La ficha puede haberse repintado mientras tanto: se busca el botón de ahora. */
    const boton = document.querySelector('[data-foco="insertar-widget"]');
    if (boton) boton.focus({ preventScroll: true });
  };
  const dialogo = h('dialog', { id: 'dialogo-widget', class: 'dialogo-widget', 'aria-labelledby': 'widget-titulo' },
    h('div', { class: 'widget-caja' },
      h('div', { class: 'widget-cabecera' },
        h('h2', { id: 'widget-titulo' }, 'Insertar widget'),
        h('button', { type: 'button', class: 'boton-secundario boton-cerrar', 'aria-label': 'Cerrar', onclick: cierra }, '✕')),
      h('p', { class: 'sub' }, 'Los partidos de ' + nombre + ' en tu web. Elige las opciones, copia el código y pégalo en tu página.'),
      h('div', { class: 'widget-opciones' }, rango.campo, cantidad.campo, tema.campo),
      previa, sinPrevia, enOtra,
      h('div', { class: 'campo' }, h('label', { for: 'widget-codigo' }, 'Código para tu web'), codigo),
      h('div', { class: 'widget-pie' },
        h('button', {
          type: 'button', class: 'boton',
          onclick: async () => {
            estado.textContent = '';
            estado.textContent = await copiaTexto(codigo.value, codigo) ? 'Código copiado.'
              : 'No se ha podido copiar solo: el código está seleccionado, cópialo con Ctrl+C o manteniendo pulsado.';
          },
        }, 'Copiar código'),
        estado)));
  /* Escape lo cierra el propio navegador; el fondo, un clic fuera de la caja. */
  dialogo.addEventListener('close', cierra);
  /* Seleccionar el código y soltar fuera no cuenta como clic en el fondo. */
  let pulsado = null;
  dialogo.addEventListener('pointerdown', (ev) => { pulsado = ev.target; });
  dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo && pulsado === dialogo) cierra(); });
  window.addEventListener('hashchange', cierra);
  document.body.appendChild(dialogo);
  actualiza();
  if (dialogo.showModal) dialogo.showModal(); else dialogo.setAttribute('open', '');
}

async function vistaEquipo(cont, token, ruta) {
  cont.appendChild(cargando('Cargando equipo…'));
  const id = ruta.id;
  let d = null; let error = null; let historial = null;
  const fases = pideFases();
  try {
    [d, historial] = await Promise.all([
      apiGet('/ficha/equipo/' + id),
      apiGet('/ficha/equipo/' + id + '/historial', 180_000).catch(() => null),
    ]);
  } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  if (error || !d || !d.equipo) {
    ponTitulo('Equipo no disponible — Fondo Popular');
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', null, 'Equipo')),
      h('h1', null, error && error.status === 404 ? 'No se ha encontrado ese equipo' : 'No se pudo cargar el equipo'),
      cajaError(error || { status: 404 }),
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  const e = d.equipo;
  if (situaEnPortal(e.federacion)) return;
  ponTitulo(e.nombre_en_fuente + ' — Fondo Popular');
  let filaActual = null;
  let errorTabla = null;
  if (e.grupo_id) {
    const [compActual, aux] = await Promise.all([
      apiGet('/publico/competicion/' + e.grupo_id, 120_000).catch((x) => { errorTabla = x; return null; }),
      cargaEquipos(e.grupo_id),
    ]);
    if (token !== tokenRender) return;
    filaActual = filaVigente(compActual, aux.oficial, e.nombre_en_fuente, id);
  }
  /* En la temporada en curso la ficha puede ir atrasada: sin tabla vigente no se enseña. */
  const enCurso = e.temporada === temporadaDe(diaMadrid());
  if (filaActual) {
    Object.assign(e, {
      posicion: filaActual.posicion, puntos: filaActual.puntos, jugados: filaActual.jugados,
      ganados: filaActual.ganados, empatados: filaActual.empatados, perdidos: filaActual.perdidos,
      goles_favor_reconstruidos: filaActual.goles_favor, goles_contra_reconstruidos: filaActual.goles_contra,
      _cuadroComp: true,
    });
  } else if (enCurso) {
    for (const k of ['posicion', 'puntos', 'jugados', 'ganados', 'empatados', 'perdidos', 'goles_favor_reconstruidos',
      'goles_contra_reconstruidos', 'reconstruida_posicion', 'reconstruida_puntos', 'reconstruida_jugados']) e[k] = null;
  }
  const pinta = () => {
    const edicionEq = sinRepetidos(nombreBonito(e.edicion), nombreGrupo(e.grupo, e));
    const escudoEquipo = d.escudo || { club_id: e.club_id, tiene_escudo: false };
    const guardado = estaGuardado('equipos', e.equipo_id);
    const boton = h('button', {
      type: 'button', class: 'boton-secundario', 'data-foco': 'guardar-equipo',
      onclick: () => {
        const nuevo = toggleGuardado('equipos', { equipo_id: e.equipo_id, equipo: e.nombre_en_fuente, grupo_id: e.grupo_id, edicion: e.edicion, federacion: e.federacion, temporada: e.temporada });
        boton.textContent = nuevo ? '★ Guardado' : '☆ Guardar equipo';
      },
    }, guardado ? '★ Guardado' : '☆ Guardar equipo');
    const icsEquipo = enlaceIcs('equipo', e.equipo_id, e.nombre_en_fuente);
    const cabecera = h('section', { class: 'tarjeta' },
      migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed: e.federacion }), null, nombreFederacion(e)), enlace('/competicion/' + e.grupo_id, null, edicionEq), h('span', { 'aria-current': 'page' }, e.nombre_en_fuente)),
      h('div', { class: 'equipo-cabecera' },
        escudo(e.nombre_en_fuente, 'escudo-grande-xl', escudoEquipo),
        h('div', { class: 'u-flex-grow' },
          h('h1', null, e.nombre_en_fuente),
          h('p', { class: 'sub u-mt-4' },
            enlace('/club/' + e.club_id, null, (e.club && normaliza(e.club) === normaliza(e.nombre_en_fuente) ? 'Club: ' + e.club : e.club) || 'Club'),
            ' · ', enlace('/competicion/' + e.grupo_id, null, edicionEq),
            ' · ' + [e.temporada, nombreFederacion(e)].filter(Boolean).join(' · '))),
        h('div', { class: 'acciones-ficha' }, boton, botonWidget('equipos', e.equipo_id, e.nombre_en_fuente), icsEquipo)),
      icsEquipo ? ayudaIcs() : null);
    const partidosBase = Array.isArray(d.partidos) ? d.partidos : [];
    const jugadosBase = partidosBase.filter((p) => p.goles_propios !== null && p.goles_propios !== undefined
      && p.goles_rival !== null && p.goles_rival !== undefined);
    const gfBase = jugadosBase.reduce((n, p) => n + Number(p.goles_propios || 0), 0);
    const gcBase = jugadosBase.reduce((n, p) => n + Number(p.goles_rival || 0), 0);
    const gBase = jugadosBase.filter((p) => Number(p.goles_propios) > Number(p.goles_rival)).length;
    const eBase = jugadosBase.filter((p) => Number(p.goles_propios) === Number(p.goles_rival)).length;
    const pBase = jugadosBase.length - gBase - eBase;
    const usaOficial = e._cuadroComp || (e.posicion ?? e.puntos ?? e.jugados) != null;
    const esReconstruida = !e._cuadroComp && e.clasificacion_origen === 'reconstruida';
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
    const consta = hechosDePlantilla(plantilla, numeroFinito(e.goles_favor_reconstruidos) ?? gfBase);
    const filasHist = (Array.isArray(historial) ? historial : []).map((f) => {
      if (Number(f.equipo_id) !== Number(id) || f.temporada !== e.temporada) return f;
      if (!filaActual) {
        return enCurso ? { ...f, posicion_linea: null, posicion_oficial: null, jugados: null, ganados: null, empatados: null,
          perdidos: null, goles_favor: null, goles_contra: null, puntos: null } : f;
      }
      return { ...f, posicion_linea: filaActual.posicion, posicion_oficial: filaActual.posicion,
        jugados: filaActual.jugados, ganados: filaActual.ganados, empatados: filaActual.empatados,
        perdidos: filaActual.perdidos, goles_favor: filaActual.goles_favor, goles_contra: filaActual.goles_contra,
        puntos: filaActual.puntos };
    }).sort((a, b) => (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0));
    const bloqueHistorial = filasHist.length ? h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Historial de temporadas')),
      h('div', CAJA_TABLA, h('table', { class: 'tabla tabla-clasificacion' },
        h('thead', null, h('tr', null,
          h('th', { scope: 'col', class: 'eq' }, 'Temporada'),
          h('th', { scope: 'col', class: 'eq' }, 'Competición'),
          h('th', { scope: 'col', class: 'eq col-ancha' }, 'Grupo'),
          h('th', { scope: 'col' }, 'Puesto'),
          h('th', { scope: 'col', class: 'col-ancha' }, 'PJ'), h('th', { scope: 'col', class: 'col-ancha' }, 'G-E-P'),
          h('th', { scope: 'col', class: 'col-ancha' }, 'Goles'), h('th', { scope: 'col' }, 'Pts'))),
        h('tbody', null, filasHist.map((f) => h('tr', null,
          h('td', { class: 'eq' }, enlace('/equipo/' + f.equipo_id, null, f.temporada + (f.letra ? ' · ' + f.equipo : ''))),
          h('td', { class: 'eq' }, h('div', { class: 'equipo-pila' }, enlace('/competicion/' + f.grupo_id, null, nombreBonito(f.edicion)),
            h('span', { class: 'detalle-movil' }, filaHistorialMovil({ grupo: f.grupo, edicion: f.edicion, temporada: f.temporada }, f, false)))),
          h('td', { class: 'eq col-ancha' }, nombreGrupo(f.grupo, f)),
          h('td', null, f.posicion_oficial ?? f.posicion_linea ?? '—'),
          h('td', { class: 'col-ancha' }, f.jugados ?? '—'),
          h('td', { class: 'u-sin-partir col-ancha' }, [f.ganados ?? '—', f.empatados ?? '—', f.perdidos ?? '—'].join('-')),
          h('td', { class: 'col-ancha' }, golesTexto(f.goles_favor, f.goles_contra, f.ganados, f.perdidos)),
          h('td', { class: 'pts' }, f.puntos ?? '—'))))))) : null;

    const fechaDe = (p) => fechaIsoCorta(p.fecha_prevista || p.fecha);
    const ultimos5 = jugadosBase.slice().sort((a, b) => fechaDe(a).localeCompare(fechaDe(b))).slice(-5).map((p) => {
      const gp = Number(p.goles_propios); const gr = Number(p.goles_rival);
      const res = gp > gr ? 'V' : gp === gr ? 'E' : 'D';
      return { r: res, title: [p.rival, gp + '-' + gr, fechaIsoCorta(p.fecha) ? fechaCorta(fechaIsoCorta(p.fecha)) : ''].filter(Boolean).join(' · ') };
    });
    const ctxEq = { ...e };
    const sinResultadosCatEq = esCategoriaSinResultadosGrupo(ctxEq);
    const proximoEquipo = resumenEquipo(partidosBase, diaMadrid(), ctxEq).proximo;
    cont.appendChild(h('div', { class: 'pila' },
      cabecera,
      h('section', { class: 'tarjeta tarjeta-pad' }, h('h2', null, 'Temporada'),
        !filaActual && enCurso && errorTabla ? cajaError(errorTabla, 'No se pudo consultar la clasificación vigente.') : null,
        sinResultadosCatEq ? h('p', { class: 'sub u-mt-4' }, TEXTO_CATEGORIA_SIN_RESULTADOS + '.') : null,
        !sinResultadosCatEq && !filaActual && enCurso && !errorTabla ? h('p', { class: 'sub u-mt-4' }, 'Este equipo no figura todavía en una clasificación vigente publicada.') : null,
        sinResultadosCatEq ? null
          : e._cuadroComp
          ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados de la clasificación publicada en la competición.')
          : (usaOficial && !esReconstruida
          ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados de la clasificación oficial publicada; si hay empate, manda la oficial.')
          : (usaReconstruida || esReconstruida
            ? h('p', { class: 'sub u-mt-4' }, 'Puesto, puntos y jugados reconstruidos desde los resultados publicados; no sustituyen a la clasificación oficial.')
            : null)),
        h('div', { class: 'u-mt-10' }, datos),
        (ultimos5.length || proximoEquipo) ? h('div', { class: 'equipo-contexto' },
          ultimos5.length ? h('span', { class: 'equipo-contexto-item' },
            h('span', { class: 'etiqueta' }, 'Últimos 5'), h('span', { class: 'forma' }, ultimos5.map(chipForma))) : null,
          proximoEquipo ? h('span', { class: 'equipo-contexto-item' },
            h('span', { class: 'etiqueta' }, 'Próximo partido'),
            proximoEquipo.partido_id ? enlace('/partido/' + proximoEquipo.partido_id, null, h('strong', null, 'vs ' + (proximoEquipo.rival || '—')))
              : h('strong', null, 'vs ' + (proximoEquipo.rival || '—')),
            h('span', { class: 'sub' }, [fechaIsoCorta(proximoEquipo.fecha_prevista || proximoEquipo.fecha) ? fechaCorta(fechaIsoCorta(proximoEquipo.fecha_prevista || proximoEquipo.fecha)) : 'Sin fecha',
              horaValida(proximoEquipo.hora), proximoEquipo.condicion === 'casa' ? 'Local' : 'Visitante',
              empezado(proximoEquipo) ? 'sin resultado publicado' : ''].filter(Boolean).join(' · '))) : null) : null),
      h('div', { class: 'rejilla-2' },
        h('div', { class: 'pila' },
          !partidos.length ? h('section', { class: 'tarjeta tarjeta-pad' }, h('h2', null, 'Partidos'), h('p', { class: 'muted u-mt-6' }, 'Sin partidos publicados.')) : null,
          listaPartidosEquipo('Resultados', partidos.filter(conMarcador), ctxEq, 6),
          listaPartidosEquipo('Por jugar o sin marcador', partidos.filter((p) => !conMarcador(p)), ctxEq, 4)),
        h('section', { class: 'tarjeta' },
          h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Plantilla'), h('span', { class: 'sub' }, plural(plantilla.length, 'jugador', 'jugadores'))),
          plantilla.length ? h('div', CAJA_TABLA, h('table', { class: 'tabla' },
            h('caption', null, 'PJ: partidos en los que consta que jugó · Amar.: amarillas' + (consta.goles ? '' : '. Las actas publicadas no dicen quién marcó.')),
            h('thead', null, h('tr', null, h('th', { scope: 'col', class: 'eq' }, 'Jugador'), h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col', title: 'Tarjetas amarillas' }, 'Amar.'), h('th', { scope: 'col', title: 'Tarjetas rojas' }, 'Rojas'))),
            h('tbody', null, plantilla.map((j) => h('tr', null,
              h('td', { class: 'eq' }, enlace('/jugador/' + j.persona_id, null, j.nombre_mostrado || j.identidad_nominal || '—')),
              h('td', null, j.partidos_demostrados ?? '—'),
              h('td', { class: 'pts' }, (consta.goles ? j.goles : null) ?? '—',
                enPropia(j.propias ?? j.propias_puerta) ? h('span', { class: 'sub u-block' }, enPropia(j.propias ?? j.propias_puerta)) : null),
              h('td', null, (consta.tarjetas ? j.amarillas : null) ?? '—'),
              h('td', null, (consta.tarjetas ? j.rojas : null) ?? '—')))))) :
            h('div', { class: 'tarjeta-pad' }, h('p', { class: 'muted' }, 'Sin plantilla publicada.')))), bloqueHistorial));
  };
  pinta();
  if (cont.muestra) cont.muestra();
  await completaFases(fases, cont, token, pinta);
}

function conMarcador(p) {
  return p.goles_propios !== null && p.goles_propios !== undefined && p.goles_rival !== null && p.goles_rival !== undefined;
}
/* Los primeros a la vista; el resto, plegado. El marcador es siempre «este equipo - rival» y la V/E/D lo dice. */
function listaPartidosEquipo(titulo, lista, ctx, visibles) {
  if (!lista.length) return null;
  const fila = (p) => {
    const conRes = conMarcador(p);
    const motivo = conRes ? null : textoMotivoSinResultado(p, ctx);
    const codigoMotivo = motivo ? motivoSinResultado(p, ctx) : null;
    const dia = fechaIsoCorta(p.fecha_prevista || p.fecha);
    const res = conRes ? (Number(p.goles_propios) > Number(p.goles_rival) ? 'V' : Number(p.goles_propios) === Number(p.goles_rival) ? 'E' : 'D') : null;
    const contenido = [
      h('span', { class: 'partido-mini-meta' }, [dia ? fechaCorta(dia) : 'Fecha por confirmar', horaValida(p.hora), p.jornada_numero ? 'J' + p.jornada_numero : null, p.condicion === 'casa' ? 'Local' : 'Visitante'].filter(Boolean).join(' · ')),
      h('span', { class: 'partido-mini-linea' },
        res ? chipForma(res) : null,
        h('span', { class: 'partido-mini-nombre' }, p.rival || '—'),
        conRes ? h('span', { class: 'marcador' }, p.goles_propios + ' - ' + p.goles_rival)
          : h('span', { class: 'partido-mini-estado' }, motivo ? (codigoMotivo === 'suspendida_covid' ? 'No disputado' : 'Sin marcador') : (empezado(p) ? 'Sin resultado todavía' : 'Por jugar'))),
      motivo ? h('span', { class: 'sub nota-motivo' }, motivo) : null,
      avisosMarcador(p),
    ];
    if (p.partido_id) return enlace('/partido/' + p.partido_id, { class: 'partido-mini' }, contenido);
    return h('div', { class: 'partido-mini' }, contenido);
  };
  const resto = lista.slice(visibles);
  return h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' }, h('h2', null, titulo), h('span', { class: 'sub' }, plural(lista.length, 'partido', 'partidos'))),
    h('div', null, lista.slice(0, visibles).map(fila)),
    resto.length ? h('details', { class: 'ver-resto' }, h('summary', null, 'Ver ' + plural(resto.length, 'partido más', 'partidos más')), h('div', null, resto.map(fila))) : null);
}
/* Lo que en móvil no cabe en columnas: competición, grupo, balance y goles bajo el nombre. */
function filaHistorialMovil(f, v, conCompeticion = true) {
  const jugados = v.jugados ?? null;
  const goles = golesTexto(v.goles_favor, v.goles_contra, v.ganados, v.perdidos);
  return [conCompeticion ? nombreBonito(f.edicion) : '', nombreGrupo(f.grupo, f),
    jugados === null ? '' : jugados + ' PJ',
    [v.ganados, v.empatados, v.perdidos].every((x) => x !== null && x !== undefined) ? v.ganados + '-' + v.empatados + '-' + v.perdidos : '',
    goles === '—' ? '' : 'goles ' + goles].filter(Boolean).join(' · ');
}
async function vistaClub(cont, token, ruta) {
  cont.appendChild(cargando('Cargando club…'));
  const id = ruta.id;
  let d = null; let error = null;
  const fases = pideFases();
  try { d = await apiGet('/ficha/club/' + id); } catch (e) { error = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  const club = d && d.club;
  if (error || !club) {
    cont.appendChild(h('div', { class: 'pila' },
      (ponTitulo('Club no disponible — Fondo Popular'), migas(enlace('/', null, 'Inicio'), h('span', null, 'Club'))),
      h('h1', null, error && error.status === 404 ? 'No se ha encontrado ese club' : 'No se pudo cargar el club'),
      cajaError(error || { status: 404 }),
      enlace('/competiciones', { class: 'boton-secundario u-self-start' }, 'Volver a competiciones')));
    return;
  }
  if (situaEnPortal(club.federacion || (d.equipos || []).map((x) => x.federacion))) return;
  const equiposClub = (Array.isArray(d.equipos) ? d.equipos : []).slice().sort((a, b) =>
    (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0)
    || String(a.edicion || '').localeCompare(String(b.edicion || ''), 'es')
    || String(a.grupo || '').localeCompare(String(b.grupo || ''), 'es'));
  const escudoClub = { club_id: (d.escudo && d.escudo.club_id) ?? id, tiene_escudo: Boolean(d.escudo && d.escudo.tiene_escudo) };
  const nombreClub = club.nombre_canonico || 'Club';
  ponTitulo(nombreClub + ' — Fondo Popular');
  const tempRecienteClub = equiposClub.length ? equiposClub[0].temporada : null;
  const nRecienteClub = tempRecienteClub ? equiposClub.filter((f) => f.temporada === tempRecienteClub).length : 0;
  /* La ficha ya trae la fila vigente de cada competición (con sus goles): no se pide nada más.
   * Sólo una respuesta anterior a ese campo (copia de respaldo o API sin actualizar) se contrasta
   * grupo a grupo: siempre la temporada en curso y las anteriores si el club tiene pocos grupos. */
  const enCurso = temporadaDe(diaMadrid());
  const unicos = (lista) => [...new Set(lista.map((f) => f.grupo_id).filter(Boolean))];
  const gruposVivos = new Set(unicos(equiposClub.filter((f) => f.temporada === enCurso && !traeFilaVigente(f))));
  const todosGruposClub = unicos(equiposClub.filter((f) => !traeFilaVigente(f)));
  const gruposClub = todosGruposClub.length <= 25 ? todosGruposClub : [...gruposVivos];
  const tablasClub = new Map();
  let errorTablas = null;
  for (let i = 0; i < gruposClub.length; i += 4) {
    await Promise.all(gruposClub.slice(i, i + 4).map(async (gid) => {
      try {
        const [comp, aux] = await Promise.all([
          apiGet('/publico/competicion/' + gid, 180_000),
          gruposVivos.has(gid) ? cargaEquipos(gid) : { oficial: {} },
        ]);
        tablasClub.set(gid, { comp, oficial: aux.oficial });
        if (aux.error) errorTablas = aux.error;
      } catch (x) { if (gruposVivos.has(gid) && x.status !== 404) errorTablas = x; }
    }));
    if (token !== tokenRender) return;
  }
  const pinta = () => {
    const cabecera = h('section', { class: 'tarjeta' },
      migas(enlace('/', null, 'Inicio'), enlace('/competiciones' + qs({ fed: club.federacion }), null, nombreFederacion(club)), h('span', { 'aria-current': 'page' }, nombreClub)),
      h('div', { class: 'equipo-cabecera' },
        escudo(nombreClub, 'escudo-grande-xl', escudoClub),
        h('div', { class: 'u-flex-grow' },
          h('h1', null, nombreClub),
          h('p', { class: 'sub u-mt-4' }, ([club.municipio, club.provincia, nombreFederacion(club)].filter(Boolean).join(' · ') || 'Club')
            + (tempRecienteClub ? ' · Última temporada ' + tempRecienteClub + ' con ' + plural(nRecienteClub, 'equipo', 'equipos') : ''))),
        botonWidget('clubes', id, nombreClub)));
    const porTemporada = [];
    const mapaTemps = new Map();
    for (const f of equiposClub) {
      const clave = f.temporada ?? 'Sin temporada';
      if (!mapaTemps.has(clave)) {
        const grupo = { temporada: clave, filas: [] };
        mapaTemps.set(clave, grupo);
        porTemporada.push(grupo);
      }
      mapaTemps.get(clave).filas.push(f);
    }
    const tablaTemporada = (filasTemp) => h('div', CAJA_TABLA, h('table', { class: 'tabla tabla-clasificacion' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col', class: 'eq col-ancha' }, 'Temporada'),
        h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
        h('th', { scope: 'col', class: 'eq col-ancha' }, 'Competición'),
        h('th', { scope: 'col', class: 'eq col-ancha' }, 'Grupo'),
        h('th', { scope: 'col' }, 'Puesto'),
        h('th', { scope: 'col', class: 'col-ancha' }, 'PJ'), h('th', { scope: 'col', class: 'col-ancha' }, 'G-E-P'),
        h('th', { scope: 'col', class: 'col-ancha' }, 'Goles'), h('th', { scope: 'col' }, 'Pts'))),
      h('tbody', null, filasTemp.map((f) => {
        const t = tablasClub.get(f.grupo_id);
        const actual = t ? filaVigente(t.comp, t.oficial, f.nombre_en_fuente, f.equipo_id) : null;
        const ficha = f.temporada === enCurso ? {} : { ...f, goles_favor: f.goles_favor_reconstruidos, goles_contra: f.goles_contra_reconstruidos };
        const v = traeFilaVigente(f) ? f : (actual || ficha);
        return h('tr', null,
          h('td', { class: 'eq col-ancha' }, f.temporada ?? '—'),
          h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
            h('div', { class: 'equipo-pila' },
              f.equipo_id ? enlace('/equipo/' + f.equipo_id, null, f.nombre_en_fuente || nombreClub) : h('span', null, f.nombre_en_fuente || nombreClub),
              h('span', { class: 'detalle-movil' },
                f.grupo_id ? enlace('/competicion/' + f.grupo_id, null, nombreBonito(f.edicion) || 'Competición') : null,
                filaHistorialMovil(f, v, !f.grupo_id))))),
          h('td', { class: 'eq col-ancha' }, f.grupo_id ? enlace('/competicion/' + f.grupo_id, null, nombreBonito(f.edicion) || 'Competición') : (nombreBonito(f.edicion) || '—')),
          h('td', { class: 'eq col-ancha' }, nombreGrupo(f.grupo, f) || '—'),
          h('td', null, v.posicion ?? '—'),
          h('td', { class: 'col-ancha' }, v.jugados ?? '—'),
          h('td', { class: 'col-ancha' }, [v.ganados ?? '—', v.empatados ?? '—', v.perdidos ?? '—'].join('-')),
          h('td', { class: 'col-ancha' }, golesTexto(v.goles_favor, v.goles_contra, v.ganados, v.perdidos)),
          h('td', { class: 'pts' }, v.puntos ?? '—'));
      }))));
    const bloquesTemp = porTemporada.map((g, idx) => h('details', { class: 'club-temporada', open: idx === 0 },
      h('summary', null,
        h('span', { class: 'club-temporada-cab' },
          h('span', null, 'Temporada ' + g.temporada),
          h('span', { class: 'sub' }, plural(g.filas.length, 'equipo', 'equipos')))),
      tablaTemporada(g.filas)));
    const selectorTemp = porTemporada.length > 1 ? h('div', { class: 'club-filtro-temp' },
      h('label', { class: 'etiqueta', for: 'club-sel-temp' }, 'Temporada'),
      h('select', {
        id: 'club-sel-temp', 'aria-label': 'Filtrar por temporada',
        onchange: (ev) => {
          const val = ev.target.value;
          bloquesTemp.forEach((b, idx) => {
            const t = porTemporada[idx].temporada;
            const visible = !val || val === '__todas__' || t === val;
            b.hidden = !visible;
            b.open = val === '__todas__' ? true : (val ? t === val : idx === 0);
          });
        },
      },
      h('option', { value: '' }, 'Última abierta (' + porTemporada[0].temporada + ')'),
      h('option', { value: '__todas__' }, 'Todas abiertas (' + porTemporada.length + ')'),
      porTemporada.map((g) => h('option', { value: g.temporada }, g.temporada + ' (' + g.filas.length + ')')))) : null;
    const tabla = equiposClub.length ? h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' }, h('h2', null, 'Equipos por temporada'), h('span', { class: 'sub' }, plural(equiposClub.length, 'inscripción', 'inscripciones'))),
      h('p', { class: 'sub u-nota-pad' }, 'Un club puede tener varios equipos en una temporada: cada fila es una inscripción. En la temporada en curso se muestra la clasificación vigente de cada competición; «—» significa que no consta o no se ha podido consultar.'),
      errorTablas ? h('div', { class: 'u-nota-pad' }, cajaError(errorTablas, 'No se pudo consultar alguna clasificación vigente.')) : null,
      selectorTemp,
      ...bloquesTemp)
      : h('section', { class: 'tarjeta tarjeta-pad' }, h('h2', null, 'Equipos por temporada'),
          h('p', { class: 'muted u-mt-6' }, 'Este club no tiene equipos publicados.'));
    cont.appendChild(h('div', { class: 'pila' }, cabecera, tabla));
  };
  pinta();
  if (cont.muestra) cont.muestra();
  await completaFases(fases, cont, token, pinta);
}

async function vistaJugador(cont, token, ruta) {
  cont.appendChild(cargando('Cargando ficha…'));
  const id = ruta.id;
  const catalogo = cargaCatalogo().catch(() => null);
  const grupo = await cargaGrupoPersona(id);
  const personas = grupo.length ? grupo : [{ persona_id: id, nombre: '', partidos: 0, staff: [] }];
  let idsHist = personas.filter((p) => Number(p.partidos) > 0).map((p) => Number(p.persona_id));
  if (!grupo.length) idsHist = [id];
  let errorHist = null;
  const historiales = await Promise.all(idsHist.slice(0, 6).map((pid) =>
    apiGet('/ficha/jugador/' + pid + '/historial', 180_000).catch((e) => { errorHist = e; return null; })));
  await catalogo;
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
      h('h1', null, errorHist && errorHist.status !== 404 ? 'No se pudo cargar la ficha' : 'No se ha encontrado esa ficha'),
      cajaError(errorHist || { status: 404 })));
    ponTitulo('Ficha no disponible — Fondo Popular');
    return;
  }
  if (situaEnPortal([...validos.flatMap((x) => x.apariciones), ...staffTodos].map((x) => x.federacion))) return;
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
  const jugoPartido = (a) => participacion(a) === 'si';
  const partidosJugados = apariciones.filter(jugoPartido).length;
  const sinEntrar = apariciones.filter((a) => participacion(a) === 'no').length;
  const sinDatoEntrada = apariciones.length - partidosJugados - sinEntrar;
  const totalPropias = sumaSabida(apariciones, 'propias');
  const temporadas = new Map();
  for (const a of apariciones) {
    const clave = a.temporada;
    if (!temporadas.has(clave)) temporadas.set(clave, { temporada: clave, orden: Number(a.temporada_orden) || 0, apariciones: [] });
    temporadas.get(clave).apariciones.push(a);
  }
  const listaTemporadas = [...temporadas.values()].sort((a, b) => b.orden - a.orden);
  const totalGoles = sumaSabida(apariciones, 'goles');
  const totalAmarillas = sumaSabida(apariciones, 'amarillas');
  const totalRojas = sumaSabida(apariciones, 'rojas');
  const sinGoleador = apariciones.filter((a) => a.goles === null).length;
  const equiposDistintos = new Set(apariciones.map((a) => a.team_entry_id)).size;

  const tarjetasStaff = (titulo, filas) => {
    if (!filas.length) return null;
    const ordenadas = filas.slice().sort((a, b) =>
      (Number(b.temporada_orden) || 0) - (Number(a.temporada_orden) || 0)
      || String(a.edicion || '').localeCompare(String(b.edicion || ''))
      || String(a.equipo || '').localeCompare(String(b.equipo || '')));
    return h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' }, h('h2', null, titulo), h('span', { class: 'sub' }, plural(ordenadas.length, 'etapa', 'etapas'))),
      h('div', CAJA_TABLA,
        h('table', { class: 'tabla' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col', class: 'eq' }, 'Temporada'),
            h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
            h('th', { scope: 'col', class: 'eq col-ancha' }, 'Competición'),
            h('th', { scope: 'col', class: 'eq col-ancha' }, 'Rol'),
            h('th', { scope: 'col' }, 'Partidos'))),
          h('tbody', null, ordenadas.map((s) => h('tr', null,
            h('td', { class: 'eq' }, s.temporada),
            h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
              escudo(s.equipo, '', { club_id: s.club_id, tiene_escudo: Boolean(s.tiene_escudo) }),
              h('div', { class: 'equipo-pila' },
                enlace('/equipo/' + s.equipo_id, null, s.equipo),
                h('span', { class: 'detalle-movil' }, [etiquetaRol(s.rol), nombreBonito(s.edicion), nombreGrupo(s.grupo, s)].filter(Boolean).join(' · '))))),
            h('td', { class: 'eq col-ancha' }, enlace('/competicion/' + s.grupo_id, null, nombreBonito(s.edicion) + ' · ' + nombreGrupo(s.grupo, s))),
            h('td', { class: 'eq col-ancha' }, etiquetaRol(s.rol)),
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
          tieneEscudo: Boolean(a.tiene_escudo),
          edicion: a.edicion, grupo: a.grupo, grupoId: a.grupo_id, temporada: a.temporada,
          partidos: new Set(), jugados: new Set(), sinDato: 0, titulares: 0, apariciones: [],
          minutos: null, minutosFiables: null,
        });
      }
      const tr = tramosMap.get(clave);
      if (a.tiene_escudo) tr.tieneEscudo = true;
      tr.partidos.add(a.match_id);
      if (jugoPartido(a)) tr.jugados.add(a.match_id);
      if (participacion(a) === 'sin-dato') tr.sinDato += 1;
      tr.apariciones.push(a);
      if (a.condicion === 'starter') tr.titulares += 1;
      if (tr.minutos === null && a.minutos_exactos !== null && a.minutos_exactos !== undefined) {
        tr.minutos = Number(a.minutos_exactos);
        tr.minutosFiables = a.minutos_fiables;
      }
    }
    const tramos = [...tramosMap.values()].map((tr) => ({ ...tr, goles: sumaSabida(tr.apariciones, 'goles'), propias: sumaSabida(tr.apariciones, 'propias'),
      amarillas: sumaSabida(tr.apariciones, 'amarillas'), rojas: sumaSabida(tr.apariciones, 'rojas') })).sort((a, b) => b.partidos.size - a.partidos.size);
    const filas = tramos.map((tr) => {
      const minTxt = tr.minutos !== null && tr.minutosFiables !== false ? tr.minutos + "'" : '';
      return h('tr', null,
        h('td', { class: 'eq' }, h('div', { class: 'equipo-celda' },
          escudo(tr.equipo, '', { club_id: tr.clubId, tiene_escudo: tr.tieneEscudo }),
          h('div', { class: 'equipo-pila' },
            enlace('/equipo/' + tr.equipoId, null, tr.equipo),
            h('span', { class: 'detalle-movil' },
              enlace('/competicion/' + tr.grupoId, null, nombreBonito(tr.edicion) + ' · ' + nombreGrupo(tr.grupo, tr)),
              [tr.titulares ? tr.titulares + ' tit.' : '', minTxt, tr.amarillas != null || tr.rojas != null ? 'A/R ' + (tr.amarillas ?? '—') + '/' + (tr.rojas ?? '—') : ''].filter(Boolean).join(' · '))))),
        h('td', { class: 'eq col-ancha' }, enlace('/competicion/' + tr.grupoId, null, nombreBonito(tr.edicion) + ' · ' + nombreGrupo(tr.grupo, tr))),
        h('td', null, tr.jugados.size || (tr.sinDato ? '—' : 0)),
        h('td', { class: 'col-ancha' }, tr.titulares),
        h('td', { class: 'col-ancha' }, minTxt || '—'),
        h('td', { class: 'pts' }, tr.goles ?? '—', tr.propias ? h('span', { class: 'sub u-block' }, enPropia(tr.propias)) : null),
        h('td', { class: 'col-ancha' }, (tr.amarillas ?? '—') + ' / ' + (tr.rojas ?? '—')));
    });
    const totales = tramos.reduce((acc, tr) => {
      acc.partidos += tr.jugados.size; acc.sinDato += tr.sinDato;
      return acc;
    }, { partidos: 0, sinDato: 0 });
    for (const c of ['goles', 'amarillas', 'rojas']) totales[c] = sumaSabida(t.apariciones, c);
    const detallePartidos = t.apariciones.slice().sort((a, b) => String(a.fecha || '').localeCompare(String(b.fecha || ''))).map((a) => {
      const rolTxt = (a.condicion === 'starter' ? 'Titular' : a.condicion === 'substitute' ? 'Suplente' : 'Convocado')
        + (a.condicion === 'starter' ? '' : ({ si: ' · entró', no: ' · no entró', 'sin-dato': ' · no consta si jugó' })[participacion(a)]);
      const rivalTxt = a.rival ? 'vs ' + a.rival + (a.goles_propios != null && a.goles_rival != null ? ' (' + a.goles_propios + '-' + a.goles_rival + ')' : '') : '';
      const golesTxt = (a.goles ?? '—') + (enPropia(a.propias) ? ' · ' + enPropia(a.propias) : '');
      return h('tr', null,
        h('td', { class: 'eq' }, fechaCorta(a.fecha || '')),
        h('td', { class: 'eq' }, h('div', { class: 'equipo-pila' },
          enlace('/equipo/' + a.team_entry_id, null, a.equipo),
          h('span', { class: 'detalle-movil' }, [rivalTxt, rolTxt, a.goles ? plural(a.goles, 'gol', 'goles') : '', enPropia(a.propias)].filter(Boolean).join(' · ')))),
        h('td', { class: 'col-ancha' }, rolTxt),
        h('td', { class: 'col-ancha' }, golesTxt),
        h('td', { class: 'col-ancha' }, (a.amarillas ?? '—') + ' / ' + (a.rojas ?? '—')),
        h('td', { class: 'eq' }, enlace('/partido/' + a.match_id, { class: 'enlace-ver' }, 'Ver partido')));
    });
    return h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' },
        h('h2', null, 'Temporada ' + t.temporada),
        h('span', { class: 'sub' }, [totales.partidos || !totales.sinDato ? plural(totales.partidos, 'partido jugado', 'partidos jugados') : null,
          totales.sinDato ? totales.sinDato + ' sin dato de si jugó' : null, ...[[totales.goles, 'gol', 'goles'], [totales.amarillas, 'amarilla', 'amarillas'], [totales.rojas, 'roja', 'rojas']].map(([n, uno, varios]) => n === null ? null : plural(n, uno, varios))].filter(Boolean).join(' · '))),
      h('div', CAJA_TABLA,
        h('table', { class: 'tabla' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
            h('th', { scope: 'col', class: 'eq col-ancha' }, 'Competición'),
            h('th', { scope: 'col' }, 'PJ'), h('th', { scope: 'col', class: 'col-ancha' }, 'Titular'),
            h('th', { scope: 'col', class: 'col-ancha' }, 'Minutos'), h('th', { scope: 'col' }, 'Goles'), h('th', { scope: 'col', class: 'col-ancha' }, 'A / R'))),
          h('tbody', null, filas))),
      h('details', { class: 'temporada-partidos' },
        h('summary', null, 'Convocatorias de la temporada (' + t.apariciones.length + ')'),
        h('div', CAJA_TABLA,
          h('table', { class: 'tabla' },
            h('thead', null, h('tr', null,
              h('th', { scope: 'col', class: 'eq' }, 'Fecha'),
              h('th', { scope: 'col', class: 'eq' }, 'Equipo'),
              h('th', { scope: 'col', class: 'eq col-ancha' }, 'Rol'),
              h('th', { scope: 'col', class: 'col-ancha' }, 'Goles'),
              h('th', { scope: 'col', class: 'col-ancha' }, 'A / R'),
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
              listaTemporadas.length ? plural(listaTemporadas.length, 'temporada', 'temporadas') + ' como jugador' : null,
              equiposDistintos ? plural(equiposDistintos, 'equipo', 'equipos') : null,
              partidosJugados ? plural(partidosJugados, 'partido jugado', 'partidos jugados') : null,
              sinEntrar ? plural(sinEntrar, 'suplencia', 'suplencias') + ' sin entrar' : null,
              sinDatoEntrada ? plural(sinDatoEntrada, 'convocatoria', 'convocatorias') + ' sin dato de si jugó' : null,
              totalPropias ? plural(totalPropias, 'gol', 'goles') + ' en propia' : null,
              staffEntrenador.length ? plural(staffEntrenador.length, 'etapa', 'etapas') + ' como entrenador' : null,
              staffDelegado.length ? plural(staffDelegado.length, 'etapa', 'etapas') + ' como delegado' : null,
            ].filter(Boolean).join(' · '))))),
  ];
  if (apariciones.length) {
    bloques.push(h('div', { class: 'dato-rejilla' },
      [['Temporadas', listaTemporadas.length], ['Equipos', equiposDistintos], ['Partidos jugados', partidosJugados || (sinDatoEntrada ? '—' : 0)], ['Convocatorias', apariciones.length],
        ['Goles', totalGoles ?? '—'], ...(totalPropias ? [['En propia', totalPropias]] : []), ['Amarillas', totalAmarillas ?? '—'], ['Rojas', totalRojas ?? '—']]
        .map(([k, v]) => h('div', { class: 'dato' }, h('strong', null, v), h('span', null, k)))));
    if (sinGoleador) bloques.push(h('p', { class: 'sub' }, 'En ' + plural(sinGoleador, 'partido', 'partidos') + ' el acta no atribuye todos los goles: si marcó en ellos, no consta.'));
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
/* ---------- avisos push sin cuenta (sólo Pages) ---------- */
function avisosEnEsteOrigen() {
  return typeof location !== 'undefined' && location.origin === ORIGEN_PUSH;
}
function avisosSoportados() {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}
function equiposParaAvisos(g) {
  return sinEquiposRepetidos(g && g.equipos).map((x) => equipoEfectivo(x))
    .filter((id) => Number.isInteger(id) && id > 0).slice(0, 12);
}
function bytesBase64Url(texto) {
  const limpio = String(texto || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(limpio + '='.repeat((4 - (limpio.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function textoErrorAvisos(e) {
  const codigo = e && e.codigo;
  if (codigo === 'avisos_apagados') return 'Los avisos todavía están apagados en el servidor. Inténtalo cuando estén activados.';
  if (codigo === 'avisos_completos') return 'Se ha alcanzado el límite de suscripciones del piloto.';
  if (e && e.status === 429) return 'Demasiados intentos seguidos. Espera un poco y vuelve a probar.';
  if (e && e.status === 403) return 'Los avisos solo se pueden activar desde la web pública de Pages.';
  return 'No se han podido activar los avisos. Comprueba la conexión e inténtalo de nuevo.';
}
async function pideAvisos(ruta, cuerpo) {
  await obtenerConfig();
  const url = ORIGIN + '/api/v1/publico/avisos' + (ruta || '');
  let r;
  try {
    r = await fetch(url, {
      method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    const err = new Error('sin respuesta'); err.status = 0; throw err;
  }
  if (r.ok) return;
  let codigo = '';
  try { const obj = await r.json(); codigo = obj && obj.error && obj.error.codigo || ''; } catch { /* sin cuerpo */ }
  const err = new Error(codigo || ('error ' + r.status));
  err.status = r.status; err.codigo = codigo;
  throw err;
}
async function registraAvisos(equipos) {
  if (!avisosEnEsteOrigen() || !avisosSoportados()) throw Object.assign(new Error('no soportado'), { codigo: 'no_soportado' });
  if (!equipos.length) throw Object.assign(new Error('sin equipos'), { codigo: 'sin_equipos' });
  if (Notification.permission !== 'granted') {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') throw Object.assign(new Error('permiso'), { codigo: 'permiso' });
  }
  await navigator.serviceWorker.register(enBase('sw.js'), { scope: enBase('') });
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesBase64Url(VAPID_PUBLICA_AVISOS) });
  }
  await pideAvisos('', { suscripcion: sub.toJSON(), equipos, tipos: ['resultado', 'horario'] });
  try { localStorage.setItem('fp:avisos:equipos', equipos.slice().sort((a, b) => a - b).join(',')); } catch { /* sin almacenamiento */ }
  return sub;
}
async function quitaAvisos() {
  if (!avisosSoportados()) return;
  const reg = await navigator.serviceWorker.getRegistration(enBase(''));
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    await pideAvisos('/baja', { endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
  try { localStorage.removeItem('fp:avisos:equipos'); } catch { /* sin almacenamiento */ }
}
function bloqueAvisosPush(g, token) {
  if (!avisosEnEsteOrigen()) return null;
  const caja = h('div', { class: 'pila u-gap-10' });
  const pintar = (nodo) => {
    if (token !== tokenRender) return;
    vacia(caja); caja.appendChild(nodo);
  };
  const pintarError = (texto) => {
    vacia(caja);
    caja.appendChild(h('p', { class: 'aviso aviso-error', role: 'alert' }, texto));
    pintarBoton(caja);
  };
  const pintarBoton = (destino, texto = 'Avisarme de resultados y horarios') => {
    const equipos = equiposParaAvisos(g);
    const boton = h('button', {
      type: 'button', class: 'boton', 'data-foco': 'guardados-avisos',
      disabled: !equipos.length,
      onclick: async () => {
        boton.disabled = true; boton.textContent = 'Activando avisos…';
        try {
          await registraAvisos(equipos);
          anuncia('Avisos activados.');
          await pintaEstado();
        } catch (e) {
          if (e && e.codigo === 'permiso') pintar(h('p', { class: 'sub' }, 'No se ha dado permiso para mostrar notificaciones. Puedes cambiar el permiso en los ajustes del navegador.'));
          else if (e && e.codigo === 'sin_equipos') pintar(h('p', { class: 'sub' }, 'Guarda primero algún equipo para recibir sus avisos.'));
          else pintarError(textoErrorAvisos(e));
        }
      },
    }, texto);
    destino.appendChild(h('div', { class: 'avisos-push-acciones' }, boton,
      h('span', { class: 'sub' }, equipos.length ? plural(equipos.length, 'equipo guardado', 'equipos guardados') + ' en este portal' : 'Guarda un equipo para activar los avisos.')));
  };
  const pintarEstado = async () => {
    if (!avisosSoportados()) {
      pintar(h('p', { class: 'sub' }, 'Este navegador no permite avisos push. En iPhone o iPad, añade la web a la pantalla de inicio (iOS 16.4 o posterior).'));
      return;
    }
    const equipos = equiposParaAvisos(g);
    if (Notification.permission === 'denied') {
      pintar(h('p', { class: 'sub' }, 'Los avisos están bloqueados en este navegador. Puedes permitirlos en los ajustes del sitio y volver a intentarlo.'));
      return;
    }
    let reg = null;
    try { reg = await navigator.serviceWorker.getRegistration(enBase('')); } catch { reg = null; }
    let sub = reg ? await reg.pushManager.getSubscription() : null;
    if (sub) {
      const firma = equipos.slice().sort((a, b) => a - b).join(',');
      let guardada = '';
      try { guardada = localStorage.getItem('fp:avisos:equipos') || ''; } catch { /* sin almacenamiento */ }
      if (equipos.length && guardada !== firma) {
        try { await registraAvisos(equipos); } catch { /* se reintentará al pulsar actualizar */ }
      }
      const estado = h('span', { class: 'sub' },
        equipos.length
          ? 'Avisos activados para ' + plural(equipos.length, 'equipo', 'equipos') + '. Te avisaremos del resultado y de los cambios de hora; no se envían de 22:00 a 09:00.'
          : 'Avisos activados, pero no tienes equipos guardados en este portal.');
      const actualizar = h('button', {
        type: 'button', class: 'boton-secundario', 'data-foco': 'guardados-avisos-actualizar',
        disabled: !equipos.length,
        onclick: async (ev) => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = 'Actualizando…';
          try { await registraAvisos(equipos); anuncia('Avisos actualizados.'); await pintaEstado(); }
          catch (e) { pintarError(textoErrorAvisos(e)); }
        },
      }, 'Actualizar equipos de los avisos');
      const quitar = h('button', {
        type: 'button', class: 'boton-fantasma', 'data-foco': 'guardados-avisos-quitar',
        onclick: async (ev) => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = 'Quitando…';
          try { await quitaAvisos(); anuncia('Avisos desactivados.'); await pintaEstado(); }
          catch (e) { pintarError(textoErrorAvisos(e)); }
        },
      }, 'Quitar avisos');
      pintar(h('div', { class: 'pila u-gap-8' }, estado, h('div', { class: 'avisos-push-acciones' }, actualizar, quitar)));
      return;
    }
    if (!equipos.length) {
      pintar(h('p', { class: 'sub' }, 'Guarda algún equipo y podrás activar avisos de resultado y cambio de hora, sin cuenta y sin cookies.'));
      return;
    }
    pintar(h('p', { class: 'sub' }, 'Avisos de resultado y cambio de hora de tus equipos guardados, sin cuenta. El permiso solo se pide al pulsar; no se envían de 22:00 a 09:00.'));
    pintarBoton(caja);
  };
  const nodo = h('section', null,
    h('h2', null, 'Avisos de tus equipos'),
    h('div', { class: 'tarjeta tarjeta-pad u-mt-8 pila u-gap-10', 'data-foco': 'guardados-avisos-zona' }, caja));
  pintarEstado().catch(() => pintar(h('p', { class: 'sub' }, 'No se pudo consultar el estado de los avisos.')));
  return nodo;
}
async function vistaGuardados(cont, token, avisoCambio = null, ruta = null) {
  ponTitulo('Guardados — Fondo Popular');
  const params = ruta && ruta.params ? ruta.params : null;
  const codigoUrl = params && typeof params.get === 'function' ? params.get('importa') : null;
  if (codigoUrl !== null) limpiaParametroImporta();
  const todo = await guardadosConFederacion();
  if (token !== tokenRender) return;
  vacia(cont);
  const g = guardadosDe(todo, PORTAL && PORTAL.codigo);
  const fuera = todo.equipos.length + todo.competiciones.length - g.equipos.length - g.competiciones.length;
  const quitar = (tipo, item, nombre) => {
    toggleGuardado(tipo, item);
    vistaGuardados(cont, token, { tipo, item, nombre, restaurado: false });
  };
  const deshacer = (cambio) => {
    toggleGuardado(cambio.tipo, cambio.item);
    vistaGuardados(cont, token, { tipo: cambio.tipo, item: cambio.item, nombre: cambio.nombre, restaurado: true });
  };
  const bloque = (titulo, tipo, lista, crearEnlace) => {
    const visibles = tipo === 'equipos' ? sinEquiposRepetidos(lista) : lista;
    return h('section', null,
      h('h2', null, titulo),
      visibles.length ? h('div', { class: 'tarjeta u-mt-8' }, visibles.map((item) => {
        const id = tipo === 'competiciones' ? item.grupo_id : equipoEfectivo(item);
        const nombre = crearEnlace.texto(item);
        const contenido = [h('span', null, h('strong', null, nombre), crearEnlace.contexto(item)),
          h('button', {
            type: 'button', class: 'boton-fantasma', 'data-foco': 'quitar-' + tipo + '-' + id,
            'aria-label': 'Quitar ' + nombre + ' de guardados',
            onclick: () => quitar(tipo, item, nombre),
          }, 'Quitar')];
        return h('div', { class: 'resultado-busqueda' },
          enlaceEn(item.federacion, crearEnlace.ruta(item), { class: 'u-flex-col', 'data-foco': 'guardados-' + tipo + '-' + id }, contenido.slice(0, 1)),
          contenido[1]);
      })) : h('div', { class: 'tarjeta tarjeta-pad u-mt-8' }, h('p', { class: 'muted' }, 'No hay nada guardado todavía.')));
  };
  const textoAviso = avisoCambio
    ? (avisoCambio.importado
      ? avisoCambio.texto
      : (avisoCambio.restaurado
        ? '«' + avisoCambio.nombre + '» vuelve a estar en Guardados.'
        : 'Se ha quitado «' + avisoCambio.nombre + '» de Guardados.'))
    : '';
  const cajaAviso = avisoCambio ? h('div', { class: 'aviso aviso-info' },
    h('span', null, textoAviso),
    avisoCambio.restaurado || avisoCambio.importado ? null : h('button', {
      type: 'button', class: 'boton-secundario', 'data-foco': 'guardados-deshacer',
      onclick: () => deshacer(avisoCambio),
    }, 'Deshacer')) : null;

  const cajaCompartir = h('div', { class: 'traspaso' });
  const pintarCompartir = () => {
    const codigo = codificaTraspaso(todo);
    vacia(cajaCompartir);
    if (!codigo) {
      cajaCompartir.appendChild(h('p', { class: 'sub', role: 'status' }, 'No hay nada guardado que compartir todavía.'));
      return;
    }
    const enlace = enlaceTraspaso(codigo);
    const cajaCodigo = h('textarea', { id: 'guardados-codigo-generado', class: 'traspaso-codigo', rows: '2', readonly: true, spellcheck: 'false' });
    cajaCodigo.value = codigo;
    const cajaEnlace = h('textarea', { id: 'guardados-enlace-generado', class: 'traspaso-codigo', rows: '3', readonly: true, spellcheck: 'false' });
    cajaEnlace.value = enlace;
    const estado = h('p', { class: 'sub', role: 'status' });
    const copiar = async (valor, caja) => {
      estado.textContent = (await copiaTexto(valor, caja))
        ? 'Copiado.' : 'No se ha podido copiar solo: el texto está seleccionado, cópialo con Ctrl+C o manteniendo pulsado.';
    };
    cajaCompartir.appendChild(h('div', { class: 'campo' },
      h('label', { for: 'guardados-codigo-generado' }, 'Código para pegar en otro dispositivo'),
      cajaCodigo));
    cajaCompartir.appendChild(h('div', { class: 'campo' },
      h('label', { for: 'guardados-enlace-generado' }, 'Enlace para abrir Guardados con estos guardados'),
      cajaEnlace));
    cajaCompartir.appendChild(h('div', { class: 'traspaso-acciones' },
      h('button', { type: 'button', class: 'boton', onclick: () => copiar(codigo, cajaCodigo) }, 'Copiar código'),
      h('button', { type: 'button', class: 'boton-secundario', onclick: () => copiar(enlace, cajaEnlace) }, 'Copiar enlace'),
      estado));
  };
  const compartirBoton = h('button', {
    type: 'button', class: 'boton-secundario', 'data-foco': 'guardados-compartir',
    disabled: !todo.equipos.length && !todo.competiciones.length,
    onclick: pintarCompartir,
  }, 'Compartir/Traspasar guardados');

  const cajaConfirmacion = h('div', { class: 'traspaso-confirmacion', 'aria-live': 'polite' });
  const pintarError = (texto) => {
    vacia(cajaConfirmacion);
    cajaConfirmacion.appendChild(h('div', { class: 'aviso aviso-error', role: 'alert' }, texto));
  };
  const pintarPrevia = (datos) => {
    const previa = preparaImportacion(leeGuardados(), datos);
    const total = previa.equipos.length + previa.competiciones.length;
    vacia(cajaConfirmacion);
    if (!total) {
      cajaConfirmacion.appendChild(h('p', { class: 'sub', role: 'status' },
        'Todo lo de este código ya está en tus guardados. No se ha cambiado nada.'));
      return;
    }
    const items = [
      ...previa.equipos.map((id) => 'Equipo (id ' + id + ')'),
      ...previa.competiciones.map((id) => 'Competición (id ' + id + ')'),
    ];
    const lista = h('ul', { class: 'traspaso-lista' }, items.map((t) => h('li', null, t)));
    const confirmar = () => {
      const fusion = fusionaGuardados(leeGuardados(), datos);
      if (fusion.total > 0) guardaGuardados(fusion.guardados);
      const texto = fusion.total > 0
        ? (fusion.total === 1 ? 'Se ha añadido ' : 'Se han añadido ') + plural(fusion.total, 'guardado', 'guardados') + ' a Guardados.'
        : 'No había nada nuevo que añadir.';
      anuncia(texto);
      vistaGuardados(cont, token, { importado: true, texto });
    };
    const cancelar = () => {
      vacia(cajaConfirmacion);
      campoCodigo.value = '';
      if (campoCodigo.focus) campoCodigo.focus({ preventScroll: true });
    };
    cajaConfirmacion.appendChild(h('div', { class: 'aviso aviso-info', role: 'status' },
      h('strong', null, (total === 1 ? 'Se añadirá ' : 'Se añadirán ') + plural(total, 'guardado', 'guardados') + ':'),
      lista,
      previa.yaEstaban > 0 ? h('p', { class: 'sub' }, 'Ya tenías ' + plural(previa.yaEstaban, 'guardado', 'guardados') + ' de este código y no se duplican.') : null,
      h('p', { class: 'sub' }, 'Solo se añaden a lo que ya tengas; no se borra nada.'),
      h('div', { class: 'traspaso-acciones' },
        h('button', { type: 'button', class: 'boton', 'data-foco': 'guardados-anadir', onclick: confirmar }, 'Añadir a mis guardados'),
        h('button', { type: 'button', class: 'boton-secundario', onclick: cancelar }, 'Cancelar'))));
  };
  const campoCodigo = h('textarea', {
    id: 'guardados-codigo', class: 'traspaso-codigo', rows: '2', spellcheck: 'false',
    placeholder: 'Pega aquí el código o el enlace', 'data-foco': 'guardados-codigo',
    oninput: () => {
      const datos = decodificaTraspaso(campoCodigo.value);
      if (datos) pintarPrevia(datos);
      else if (campoCodigo.value.trim()) vacia(cajaConfirmacion);
    },
  });
  const comprobarCodigo = () => {
    const datos = decodificaTraspaso(campoCodigo.value);
    if (!datos) {
      pintarError('El código no es válido o está incompleto. No se ha cambiado nada.');
      return;
    }
    pintarPrevia(datos);
  };
  const formImportar = h('form', {
    class: 'traspaso',
    onsubmit: (ev) => { ev.preventDefault(); comprobarCodigo(); },
  },
    h('div', { class: 'campo' },
      h('label', { for: 'guardados-codigo' }, 'Pegar código o enlace'),
      campoCodigo),
    h('div', { class: 'traspaso-acciones' },
      h('button', { type: 'submit', class: 'boton-secundario', 'data-foco': 'guardados-comprobar' }, 'Comprobar código')));

  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Guardados')),
    h('h1', null, 'Guardados'),
    h('p', { class: 'sub' }, 'Se guardan en este navegador, sin cuenta ni cookies.'),
    fuera > 0 ? h('p', { class: 'sub' }, 'Tienes ' + plural(fuera, 'guardado', 'guardados') + ' de otra federación. ', h('a', { href: urlPortal('', '/guardados') }, 'Ver todos ›')) : null,
    cajaAviso,
    bloque('Competiciones', 'competiciones', g.competiciones, {
      texto: (x) => nombreBonito(x.edicion) || 'Competición',
      contexto: (x) => [h('span', { class: 'sub u-block' },
        [nombreGrupo(x.grupo, x), x.federacion ? (FED[x.federacion] || x.federacion) : '', x.temporada].filter(Boolean).join(' · '))],
      ruta: (x) => '/competicion/' + x.grupo_id,
    }),
    bloque('Equipos', 'equipos', g.equipos, {
      texto: (x) => {
        const ins = inscripcionesDe(x);
        return x.equipo || (ins[0] && ins[0].nombre) || 'Equipo';
      },
      contexto: (x) => {
        const estado = estadoVigenteDe(x);
        const ins = inscripcionesDe(x);
        const base = [nombreBonito((estado === 'vigente' && ins[0] && ins[0].edicion) || x.edicion),
          x.federacion ? (FED[x.federacion] || x.federacion) : '',
          (estado === 'vigente' && ins[0] && ins[0].temporada) || x.temporada].filter(Boolean).join(' · ');
        const salida = [h('span', { class: 'sub u-block' }, base)];
        if (estado === 'vigente' && ins.length > 1) salida.push(h('span', { class: 'guardados-estado' }, 'Tiene varias inscripciones esta temporada; se enlaza la primera.'));
        else if (estado === 'sin_equipo_esta_temporada') salida.push(h('span', { class: 'guardados-estado' }, 'Aún sin equipo en ' + temporadaActual()));
        else if (estado === 'por_revisar') salida.push(h('span', { class: 'guardados-estado' }, 'Hay que elegir el equipo de esta temporada.'));
        else if (estado === 'no_disponible') salida.push(h('span', { class: 'guardados-estado' }, 'No disponible ahora.'));
        return salida;
      },
      ruta: (x) => '/equipo/' + equipoEfectivo(x),
    }),
    bloqueAvisosPush(g, token),
    h('section', null,
      h('h2', null, 'Compartir o traspasar guardados'),
      h('div', { class: 'tarjeta tarjeta-pad u-mt-8 traspaso' },
        h('p', { class: 'sub' }, 'Pasa tus equipos y competiciones a otro navegador o compártelos con otra persona sin crear cuenta. Solo se añaden a lo que ya haya; nunca se borra nada.'),
        h('div', { class: 'traspaso-acciones' }, compartirBoton),
        cajaCompartir,
        formImportar,
        cajaConfirmacion))));

  if (codigoUrl !== null) {
    const datosUrl = decodificaTraspaso(codigoUrl);
    if (datosUrl) pintarPrevia(datosUrl);
    else pintarError('El código no es válido o está incompleto. No se ha cambiado nada.');
  }
  if (avisoCambio) {
    if (avisoCambio.importado) {
      const campo = cont.querySelectorAll
        ? [...cont.querySelectorAll('textarea')].find((x) => x.getAttribute('data-foco') === 'guardados-codigo')
        : null;
      if (campo) campo.focus({ preventScroll: true });
      anuncia(textoAviso);
    } else if (avisoCambio.restaurado) {
      const id = avisoCambio.tipo === 'competiciones' ? avisoCambio.item.grupo_id : equipoEfectivo(avisoCambio.item);
      const destino = cont.querySelectorAll
        ? [...cont.querySelectorAll('a')].find((x) => x.getAttribute('data-foco') === 'guardados-' + avisoCambio.tipo + '-' + id)
        : null;
      if (destino) destino.focus({ preventScroll: true });
      anuncia(textoAviso);
    } else {
      const botonDeshacer = cont.querySelectorAll
        ? [...cont.querySelectorAll('button')].find((x) => x.getAttribute('data-foco') === 'guardados-deshacer')
        : null;
      if (botonDeshacer) botonDeshacer.focus({ preventScroll: true });
      anuncia(textoAviso + ' Puedes deshacerlo con el botón Deshacer.');
    }
  }
}

/* ---------- vistas de árbitros, campos y mapa ---------- */

function rangoSemanaTexto(sem) {
  return 'Del ' + fechaCorta(sem.lunes) + ' al ' + fechaCorta(sem.domingo) + ' ' + sem.domingo.slice(0, 4);
}
function mediaPorActa(valor, conActa) {
  const v = numeroFinito(valor);
  const c = numeroFinito(conActa);
  if (v === null || c === null || c <= 0) return '—';
  return (v / c).toFixed(2).replace('.', ',');
}
function barraSemana({ baseRuta, semana, vista = 'semana', hoy = diaMadrid(), compacto = false, alCambiar = null }) {
  const sem = normalizaSemana(semana, hoy);
  const semHoy = normalizaSemana(hoy, hoy);
  const esActual = sem.lunes === semHoy.lunes;
  const ant = semanaAnterior(sem.lunes);
  const sig = semanaSiguiente(sem.lunes);
  /* `foco` identifica el control al repintar: su destino cambia con cada semana y no sirve para reconocerlo. */
  const control = (foco, texto, nuevaSemana, nuevaVista, { activo = false, aria = '' } = {}) => {
    const attrs = {
      'data-foco': foco,
      class: 'pastilla' + (activo ? ' activa' : ''),
      'aria-current': activo ? 'true' : null,
      'aria-label': aria || null,
    };
    if (alCambiar) {
      return h('button', { type: 'button', ...attrs, onclick: () => alCambiar(nuevaSemana, nuevaVista) }, texto);
    }
    return enlace(baseRuta + qs({ semana: nuevaSemana, vista: nuevaVista === 'finde' ? 'finde' : '' }), attrs, texto);
  };
  const saltoFecha = !compacto ? h('form', {
    class: 'agenda-salto',
    onsubmit: (ev) => {
      ev.preventDefault();
      const val = ev.currentTarget.elements.fecha.value;
      if (!esFechaIsoValida(val)) return;
      const destino = normalizaSemana(val, hoy).lunes;
      if (alCambiar) alCambiar(destino, vista);
      else navega(baseRuta + qs({ semana: destino, vista: vista === 'finde' ? 'finde' : '' }));
    },
  },
  h('label', { class: 'solo-lector', for: 'agenda-fecha-salto' }, 'Elegir fecha de la semana'),
  h('input', { type: 'date', id: 'agenda-fecha-salto', name: 'fecha', value: sem.lunes }),
  h('button', { type: 'submit', class: 'boton-secundario', 'data-foco': 'sem-ir' }, 'Ir')) : null;
  return h('div', { class: 'agenda-controles' + (compacto ? ' agenda-controles-compacto' : '') },
    h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Navegación de semanas' },
      control('sem-ant', compacto ? '‹ Ant.' : '‹ Semana anterior', ant, vista, { aria: 'Semana anterior' }),
      control('sem-hoy', 'Esta semana', semHoy.lunes, vista, { activo: esActual }),
      control('sem-sig', compacto ? 'Sig. ›' : 'Semana siguiente ›', sig, vista, { aria: 'Semana siguiente' })),
    h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Alcance de días' },
      control('alc-semana', compacto ? 'Semana' : 'Toda la semana (lun–dom)', sem.lunes, 'semana', { activo: vista !== 'finde' }),
      control('alc-finde', compacto ? 'Finde' : 'Fin de semana (sáb–dom)', sem.lunes, 'finde', { activo: vista === 'finde' })),
    saltoFecha);
}
function tarjetaPartidoAgenda(p, { modo = 'arbitro', solapado = false, compacto = false } = {}) {
  const conRes = esJugado(p);
  const estado = estadoPartidoAgenda(p);
  const horaTxt = p.hora ? p.hora.slice(0, 5) : 'Hora sin confirmar';
  const eqNodo = (nombre, eqId, clubId, tieneEscudo) => {
    const id = parseId(eqId);
    const txt = nombre || 'Por confirmar';
    const club = parseId(clubId);
    const contenido = [
      escudo(txt, 'escudo-agenda', { club_id: club, tiene_escudo: Boolean(tieneEscudo) && Boolean(club) }),
      h('span', { class: 'agenda-equipo-nombre' }, txt),
    ];
    return id ? enlace('/equipo/' + id, { class: 'agenda-equipo' }, ...contenido) : h('span', { class: 'agenda-equipo' }, ...contenido);
  };
  const compTxt = sinRepetidos(nombreBonito(p.edicion), nombreGrupo(p.grupo, p));
  const compNodo = parseId(p.grupo_id) && compTxt
    ? enlace('/competicion/' + p.grupo_id + qs({ tab: 'jornada', jornada: p.jornada || '' }), null, compTxt)
    : (compTxt ? h('span', null, compTxt) : null);
  const catTxt = textoCategoria(p.categoria);
  const metaComp = [
    compNodo,
    catTxt && !normaliza(compTxt).includes(normaliza(catTxt)) ? h('span', null, catTxt) : null,
    p.jornada ? h('span', null, 'Jornada ' + p.jornada) : null,
  ].filter(Boolean);
  let pieIzq = null;
  if (modo === 'arbitro') {
    const campoTxt = p.campo ? nombreBonito(p.campo) : 'Campo sin confirmar';
    pieIzq = h('span', { class: 'agenda-detalle-item' },
      h('span', { class: 'muted' }, 'Campo: '),
      p.campo_id && p.campo ? enlace('/campo/' + p.campo_id, null, campoTxt) : h('span', null, campoTxt));
  } else {
    const lista = p.arbitrosLista || [];
    if (lista.length) {
      const nodos = lista.map((a) => {
        const rolSufijo = a.rol && (lista.length > 1 || normaliza(a.rol) !== 'principal') ? ' (' + etiquetaRolArbitro(a.rol) + ')' : '';
        return h('span', { class: 'agenda-arb-item' },
          a.id ? enlace('/arbitro/' + a.id, null, a.nombre) : h('span', null, a.nombre),
          rolSufijo ? h('span', { class: 'muted' }, rolSufijo) : null);
      });
      pieIzq = h('span', { class: 'agenda-detalle-item' },
        h('span', { class: 'muted' }, lista.length > 1 ? 'Árbitros: ' : 'Árbitro: '),
        nodos.flatMap((n, idx) => (idx ? [', ', n] : [n])));
    } else {
      pieIzq = h('span', { class: 'agenda-detalle-item muted' }, 'Árbitro sin designar');
    }
  }
  const enlacePartido = p.match_id
    ? enlace('/partido/' + p.match_id, { class: 'enlace-ver' }, p.tiene_acta ? 'Ver acta' : 'Ver partido')
    : null;
  return h('article', { class: 'agenda-partido' + (compacto ? ' agenda-partido-compacto' : '') + (solapado ? ' agenda-solapado' : '') },
    h('div', { class: 'agenda-partido-cab' },
      h('div', { class: 'agenda-badges' },
        h('span', { class: 'agenda-hora' + (p.hora ? '' : ' sin-hora') }, horaTxt),
        modo === 'arbitro' && p.rol ? h('span', { class: 'agenda-rol' }, etiquetaRolArbitro(p.rol)) : null,
        solapado ? h('span', { class: 'etiqueta-aviso', title: 'Coincide en hora con otro partido en este campo' }, 'Misma hora') : null),
      h('div', { class: 'agenda-resultado' },
        conRes ? h('strong', { class: 'agenda-marcador' }, p.goles_local + ' - ' + p.goles_visitante) : null,
        (!conRes || estado !== 'Final') ? h('span', { class: 'agenda-estado' }, estado) : null)),
    h('div', { class: 'agenda-equipos' },
      eqNodo(p.local, p.local_id, p.local_club_id, p.local_tiene_escudo),
      h('span', { class: 'agenda-vs', 'aria-hidden': 'true' }, '—'),
      eqNodo(p.visitante, p.visitante_id, p.visitante_club_id, p.visitante_tiene_escudo)),
    metaComp.length ? h('div', { class: 'agenda-comp sub' }, metaComp.flatMap((n, idx) => (idx ? [' · ', n] : [n]))) : null,
    h('div', { class: 'agenda-pie sub' }, pieIzq, enlacePartido));
}
function bloquesAgendaPorDia(gruposDia, { modo = 'arbitro', solapamientos = new Set(), soloFinde = false, compacto = false } = {}) {
  const nivelTitulo = compacto ? 'h3' : 'h2';
  return h('div', { class: 'pila u-gap-12' }, gruposDia.map((dia) =>
    h('section', { class: 'tarjeta agenda-dia' + (dia.esFinde && !soloFinde ? ' agenda-dia-finde' : '') },
      h('div', { class: 'tarjeta-cabecera' },
        h('div', { class: 'agenda-dia-titulo' },
          h(nivelTitulo, { class: 'titulo-dia' }, dia.fecha ? fechaLarga(dia.fecha) : 'Fecha por confirmar'),
          dia.esFinde && !soloFinde ? h('span', { class: 'agenda-badge-finde' }, 'Fin de semana') : null),
        h('span', { class: 'sub' }, plural(dia.partidos.length, 'partido', 'partidos'))),
      h('div', { class: 'agenda-lista' }, dia.partidos.map((p) => {
        const clave = p.fecha && p.hora ? p.fecha + '|' + p.hora.slice(0, 5) : '';
        return tarjetaPartidoAgenda(p, { modo, solapado: Boolean(clave && solapamientos.has(clave)), compacto });
      })))));
}
function resumenHistoricoArbitro(ficha, fichasAgrupadas = 1) {
  if (!ficha || typeof ficha !== 'object') return null;
  const partidos = numeroFinito(ficha.partidos);
  const conActa = numeroFinito(ficha.con_acta) ?? 0;
  if (partidos === null && conActa === 0) return null;
  const sinActas = conActa <= 0;
  const totalTxt = (v) => (sinActas || numeroFinito(v) === null ? '—' : Number(v).toLocaleString('es-ES'));
  const notaMedia = (v) => (sinActas ? 'Sin actas para calcular media' : mediaPorActa(v, conActa) + ' por partido con acta');
  const dobles = numeroFinito(ficha.dobles_amarillas) ?? 0;
  const notaRojas = !sinActas && dobles > 0
    ? mediaPorActa(ficha.rojas, conActa) + ' por acta · ' + plural(dobles, 'doble amarilla', 'dobles amarillas')
    : notaMedia(ficha.rojas);
  const tarjetas = [
    ['Partidos como principal', partidos === null ? '—' : partidos.toLocaleString('es-ES'), plural(conActa, 'partido con acta', 'partidos con acta')],
    ['Amarillas', totalTxt(ficha.amarillas), notaMedia(ficha.amarillas)],
    ['Rojas', totalTxt(ficha.rojas), notaRojas],
    ['Goles de penalti', totalTxt(ficha.penaltis), notaMedia(ficha.penaltis)],
  ];
  const competiciones = Array.isArray(ficha.competiciones) ? ficha.competiciones : [];
  const ultimos = Array.isArray(ficha.ultimos) ? ficha.ultimos : [];
  const bloqueComp = competiciones.length ? h('details', { class: 'club-temporada' },
    h('summary', null,
      h('span', { class: 'club-temporada-cab' },
        h('span', null, 'Resumen histórico por competición'),
        h('span', { class: 'sub' }, plural(competiciones.length, 'competición', 'competiciones')))),
    h('div', CAJA_TABLA, h('table', { class: 'tabla' },
      h('thead', null, h('tr', null,
        h('th', { scope: 'col', class: 'eq' }, 'Competición'),
        h('th', { scope: 'col' }, 'Partidos'),
        h('th', { scope: 'col', class: 'col-ancha' }, 'Con acta'),
        h('th', { scope: 'col' }, 'Amarillas / acta'),
        h('th', { scope: 'col' }, 'Rojas / acta'))),
      h('tbody', null, competiciones.map((c) => h('tr', null,
        h('td', { class: 'eq' }, sinRepetidos(nombreBonito(c.edicion), c.temporada)),
        h('td', null, c.partidos ?? '—'),
        h('td', { class: 'col-ancha' }, c.con_acta ?? '—'),
        h('td', null, mediaPorActa(c.amarillas, c.con_acta)),
        h('td', null, mediaPorActa(c.rojas, c.con_acta)))))))) : null;
  const bloqueUltimos = ultimos.length ? h('details', { class: 'club-temporada' },
    h('summary', null,
      h('span', { class: 'club-temporada-cab' },
        h('span', null, 'Últimos partidos con ficha histórica'),
        h('span', { class: 'sub' }, plural(ultimos.length, 'partido', 'partidos')))),
    h('div', { class: 'agenda-lista' }, ultimos.slice(0, 12).map((u) => {
      const p = normalizaPartidoAgenda(u);
      return tarjetaPartidoAgenda(p, { modo: 'arbitro', compacto: true });
    }))) : null;
  return h('section', { class: 'tarjeta' },
    h('div', { class: 'tarjeta-cabecera' },
      h('h2', null, 'Ficha individual como árbitro principal'),
      h('span', { class: 'sub' }, 'Solo una ficha/edición · medias sobre partidos con acta')),
    fichasAgrupadas > 1
      ? h('p', { class: 'sub u-nota-pad' }, 'La agenda y la trayectoria agrupan ' + fichasAgrupadas
        + ' fichas con este mismo nombre en la federación; este registro es sólo de una de ellas.')
      : null,
    h('div', { class: 'dato-rejilla u-nota-pad' }, tarjetas.map(([etiq, val, nota]) =>
      h('div', { class: 'dato' }, h('strong', null, val), h('span', null, etiq), h('span', { class: 'sub u-mt-3' }, nota)))),
    bloqueComp,
    bloqueUltimos);
}

function ultimaFechaFicha(ficha) {
  const fechas = (ficha && Array.isArray(ficha.ultimos) ? ficha.ultimos : [])
    .map((u) => fechaIsoCorta(u && u.fecha)).filter(esFechaIsoValida).sort();
  return fechas.length ? fechas[fechas.length - 1] : '';
}
function fechaCalendarioCorta(iso) {
  try {
    const t = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(iso + 'T12:00:00Z'));
    return t.charAt(0).toUpperCase() + t.slice(1);
  } catch {
    return fechaCorta(iso);
  }
}
function equipoCalendario(nombre, eqId, clubId, tieneEscudo) {
  const id = parseId(eqId);
  const txt = nombre || 'Por confirmar';
  const club = parseId(clubId);
  const contenido = [
    escudo(txt, 'escudo-agenda', { club_id: club, tiene_escudo: Boolean(tieneEscudo) && Boolean(club) }),
    h('span', { class: 'cal-equipo-nombre' }, txt),
  ];
  return id ? enlace('/equipo/' + id, { class: 'cal-equipo' }, ...contenido) : h('span', { class: 'cal-equipo' }, ...contenido);
}
function tarjetaPartidoCalendario(p, { modo = 'arbitro', solapado = false } = {}) {
  const conRes = esJugado(p);
  const estado = estadoPartidoAgenda(p);
  const horaTxt = p.hora ? p.hora.slice(0, 5) : 'Sin hora';
  const catTxt = textoCategoria(p.categoria);
  const compTxt = sinRepetidos(nombreBonito(p.edicion), nombreGrupo(p.grupo, p));
  const compNodo = parseId(p.grupo_id) && compTxt
    ? enlace('/competicion/' + p.grupo_id + qs({ tab: 'jornada', jornada: p.jornada || '' }), null, compTxt)
    : (compTxt ? h('span', null, compTxt) : null);
  const filaEquipo = (nombre, eqId, clubId, escudoSi, goles) => h('div', { class: 'cal-equipo-fila' },
    equipoCalendario(nombre, eqId, clubId, escudoSi),
    conRes && goles !== null && goles !== undefined ? h('strong', { class: 'cal-goles' }, goles) : null);
  let pie;
  if (modo === 'arbitro') {
    const campoTxt = p.campo ? nombreBonito(p.campo) : 'Campo sin confirmar';
    pie = p.campo_id && p.campo ? enlace('/campo/' + p.campo_id, null, campoTxt) : h('span', null, campoTxt);
  } else {
    const lista = p.arbitrosLista || [];
    pie = lista.length
      ? h('span', null, (lista.length > 1 ? 'Árbitros: ' : 'Árbitro: '), lista.slice(0, 2).map((a, i) => h('span', null,
        i ? ', ' : '',
        a.id ? enlace('/arbitro/' + a.id, null, a.nombre) : a.nombre)))
      : h('span', { class: 'muted' }, 'Árbitro sin designar');
  }
  return h('article', { class: 'cal-partido' + (solapado ? ' agenda-solapado' : '') },
    h('div', { class: 'cal-cab' },
      h('span', { class: 'agenda-hora' + (p.hora ? '' : ' sin-hora') }, horaTxt),
      catTxt ? h('span', { class: 'cal-cat' }, catTxt) : null,
      modo === 'arbitro' && p.rol ? h('span', { class: 'agenda-rol' }, etiquetaRolArbitro(p.rol)) : null,
      solapado ? h('span', { class: 'etiqueta-aviso', title: 'Coincide en hora con otro partido en este campo' }, 'Misma hora') : null),
    h('div', { class: 'cal-marcador-linea' },
      conRes ? h('strong', { class: 'agenda-marcador' }, p.goles_local + ' - ' + p.goles_visitante) : null,
      (!conRes || estado !== 'Final') ? h('span', { class: 'agenda-estado' }, estado) : null),
    h('div', { class: 'cal-equipos' },
      filaEquipo(p.local, p.local_id, p.local_club_id, p.local_tiene_escudo, p.goles_local),
      filaEquipo(p.visitante, p.visitante_id, p.visitante_club_id, p.visitante_tiene_escudo, p.goles_visitante)),
    compNodo ? h('div', { class: 'cal-comp sub' }, compNodo, p.jornada ? ' · Jornada ' + p.jornada : '') : null,
    h('div', { class: 'cal-pie sub' }, pie,
      p.match_id ? enlace('/partido/' + p.match_id, { class: 'enlace-ver' }, p.tiene_acta ? 'Acta' : 'Partido') : null));
}
function calendarioSemanalAgenda(gruposDia, { semana, hoy = diaMadrid(), soloFinde = false, modo = 'arbitro', solapamientos = new Set() } = {}) {
  const porFecha = new Map((gruposDia || []).map((g) => [g.fecha, g.partidos || []]));
  const offsets = soloFinde ? [5, 6] : [0, 1, 2, 3, 4, 5, 6];
  const dias = offsets.map((offset) => {
    const fecha = sumaDias(semana, offset);
    return { fecha, finde: esFinDeSemana(fecha, true), hoy: fecha === hoy, partidos: porFecha.get(fecha) || [] };
  });
  return h('div', { class: 'agenda-semana' + (soloFinde ? ' agenda-semana-finde' : ''), role: 'list', 'aria-label': 'Calendario semanal' },
    dias.map((d) => h('section', {
      class: 'agenda-semana-dia' + (d.finde ? ' agenda-semana-finde-dia' : '') + (d.hoy ? ' agenda-semana-hoy' : ''),
      role: 'listitem',
    },
      h('div', { class: 'agenda-semana-dia-cab' },
        h('h3', null, h('span', { class: 'solo-lector' }, fechaLarga(d.fecha) + ': '), fechaCalendarioCorta(d.fecha)),
        d.hoy ? h('span', { class: 'agenda-badge-finde' }, 'Hoy') : null),
      d.partidos.length
        ? h('div', { class: 'agenda-semana-partidos' }, d.partidos.map((p) => {
          const clave = p.fecha && p.hora ? p.fecha + '|' + p.hora.slice(0, 5) : '';
          return tarjetaPartidoCalendario(p, { modo, solapado: Boolean(clave && solapamientos.has(clave)) });
        }))
        : h('p', { class: 'agenda-semana-vacio' }, 'Sin partidos'))));
}
function filaEquipoHistorial(nombre, eqId, clubId, tieneEscudo) {
  return equipoCalendario(nombre, eqId, clubId, tieneEscudo);
}
function filaHistorialArbitro(p) {
  const n = normalizaPartidoAgenda(p);
  if (!n) return null;
  const conRes = esJugado(n);
  const estado = estadoPartidoAgenda(n);
  const catTxt = textoCategoria(n.categoria) || 'Sin categoría';
  const compTxt = sinRepetidos(nombreBonito(n.edicion), nombreGrupo(n.grupo, n));
  const campoTxt = n.campo ? nombreBonito(n.campo) : '';
  return h('tr', null,
    h('td', { class: 'eq hist-fecha' }, fechaCorta(n.fecha || ''), h('span', { class: 'sub u-block' }, n.hora ? n.hora.slice(0, 5) : 'Sin hora')),
    h('td', { class: 'eq' }, h('div', { class: 'hist-partido' },
      h('div', { class: 'hist-equipo' }, filaEquipoHistorial(n.local, n.local_id, n.local_club_id, n.local_tiene_escudo)),
      h('div', { class: 'hist-equipo' }, filaEquipoHistorial(n.visitante, n.visitante_id, n.visitante_club_id, n.visitante_tiene_escudo)))),
    h('td', { class: 'eq' }, h('span', { class: 'cal-cat' }, catTxt), compTxt ? h('span', { class: 'sub u-block' }, compTxt) : null),
    h('td', { class: 'eq' }, campoTxt
      ? (n.campo_id ? enlace('/campo/' + n.campo_id, null, campoTxt) : campoTxt)
      : '—'),
    h('td', { class: 'eq' }, n.rol ? h('span', { class: 'agenda-rol' }, etiquetaRolArbitro(n.rol)) : '—'),
    h('td', { class: 'eq hist-res' },
      conRes ? h('strong', { class: 'agenda-marcador' }, n.goles_local + ' - ' + n.goles_visitante) : h('span', { class: 'agenda-estado' }, estado),
      n.match_id ? h('div', null, enlace('/partido/' + n.match_id, { class: 'enlace-ver' }, n.tiene_acta ? 'Acta' : 'Ver')) : null));
}
async function vistaArbitro(cont, token, ruta) {
  cont.appendChild(cargando('Cargando agenda del árbitro…'));
  const id = ruta.id;
  const hoy = diaMadrid();
  const sem = normalizaSemana(ruta.semana, hoy);
  const vista = ruta.vista === 'finde' ? 'finde' : 'semana';
  const soloFinde = vista === 'finde';
  const baseRuta = '/arbitro/' + id;
  const temporadaPedida = (ruta.params && ruta.params.get('temporada')) || '';
  let agenda = null, errorAgenda = null, ficha = null, historial = null, errorHist = null;
  const [resAgenda, resFicha, resHist] = await Promise.all([
    apiGet('/publico/arbitro/' + id + '/agenda' + qs({ semana: sem.lunes })).catch((e) => { errorAgenda = e; return null; }),
    apiGet('/oficiales/arbitro/' + id, 180_000).catch(() => null),
    apiGet('/publico/arbitro/' + id + '/historial' + qs({ temporada: temporadaPedida, pagina: 1, porPagina: 50 }))
      .catch((e) => { errorHist = e; return null; }),
  ]);
  agenda = resAgenda; ficha = resFicha; historial = resHist;
  if (token !== tokenRender) return;
  vacia(cont);
  if (!agenda && !ficha) {
    ponTitulo('Árbitro no disponible — Fondo Popular');
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Árbitro')),
      h('h1', null, errorAgenda && errorAgenda.status === 404 ? 'No se ha encontrado ese árbitro' : 'No se pudo cargar la agenda del árbitro'),
      cajaError(errorAgenda || { status: 404 }),
      enlace('/buscar', { class: 'boton-secundario u-self-start' }, 'Volver al buscador')));
    return;
  }
  const nombreCrudo = (agenda && agenda.nombre) || (historial && historial.nombre) || (ficha && ficha.nombre) || 'Árbitro';
  const nombre = nombreBonito(nombreCrudo);
  const semanaEfectiva = agenda && agenda.semana && esFechaIsoValida(agenda.semana.lunes)
    ? normalizaSemana(agenda.semana.lunes, hoy) : sem;
  const partidosSemana = Array.isArray(agenda && agenda.partidos) ? agenda.partidos : [];
  const todosNorm = partidosSemana.map(normalizaPartidoAgenda).filter(Boolean);
  const gruposDia = agrupaAgendaPorDia(todosNorm, { soloFinde });
  const mostrados = gruposDia.reduce((acc, g) => acc + g.partidos.length, 0);
  const resumenAgenda = agenda && agenda.resumen && typeof agenda.resumen === 'object' ? agenda.resumen : null;
  const histPartidosInicial = Array.isArray(historial && historial.partidos) ? historial.partidos : [];
  const totalRegistro = numeroFinito(historial && historial.resumen && historial.resumen.partidos_historico)
    ?? numeroFinito(resumenAgenda && resumenAgenda.partidos_historico);
  ponTitulo(nombre + ' · Árbitro — Fondo Popular');

  const icsArbitro = enlaceIcs('arbitro', id, nombre);
  const subCabecera = [
    rangoSemanaTexto(semanaEfectiva),
    plural(mostrados, 'partido', 'partidos') + (soloFinde ? ' en fin de semana' : ''),
    totalRegistro !== null ? totalRegistro.toLocaleString('es-ES') + ' partidos en su registro histórico' : null,
  ].filter(Boolean).join(' · ');
  const cabecera = h('section', { class: 'tarjeta' },
    migas(enlace('/', null, 'Inicio'), enlace('/buscar' + qs({ tipo: 'arbitro' }), null, 'Árbitros'), h('span', { 'aria-current': 'page' }, nombre)),
    h('div', { class: 'equipo-cabecera' },
      escudo(nombre, 'escudo-grande-xl'),
      h('div', { class: 'u-flex-grow' },
        h('span', { class: 'etiqueta' }, 'Árbitro'),
        h('h1', null, nombre),
        h('p', { class: 'sub u-mt-4', 'data-anuncia': '' }, subCabecera)),
      h('div', { class: 'acciones-ficha' }, icsArbitro)),
    icsArbitro ? ayudaIcs() : null);

  const barra = barraSemana({ baseRuta, semana: semanaEfectiva.lunes, vista, hoy });

  let cuerpoAgenda;
  if (errorAgenda) {
    cuerpoAgenda = cajaError(errorAgenda, 'No se pudo cargar la agenda semanal de este árbitro.');
  } else if (soloFinde ? gruposDia.length > 0 : todosNorm.length > 0) {
    cuerpoAgenda = calendarioSemanalAgenda(gruposDia, {
      semana: semanaEfectiva.lunes, hoy, soloFinde, modo: 'arbitro',
    });
  } else if (soloFinde && todosNorm.length) {
    cuerpoAgenda = h('section', { class: 'tarjeta tarjeta-pad agenda-vacio' },
      h('p', { class: 'muted' }, 'No hay partidos en sábado o domingo esta semana, pero sí ' + plural(todosNorm.length, 'partido', 'partidos') + ' ' + (todosNorm.length === 1 ? 'entre semana' : 'entre semana') + '.'),
      enlace(baseRuta + qs({ semana: semanaEfectiva.lunes }), { class: 'boton-secundario u-self-start u-mt-10' }, 'Ver toda la semana'));
  } else {
    const fechasHist = histPartidosInicial.map((p) => fechaIsoCorta(p && p.fecha)).filter(esFechaIsoValida).sort();
    const ultima = fechasHist[fechasHist.length - 1] || ultimaFechaFicha(ficha);
    const semanaUltima = ultima ? normalizaSemana(ultima, hoy).lunes : '';
    cuerpoAgenda = h('section', { class: 'tarjeta tarjeta-pad agenda-vacio' },
      h('p', { class: 'muted' }, 'No hay partidos publicados para este árbitro en la semana del ' + fechaCorta(semanaEfectiva.lunes) + ' al ' + fechaCorta(semanaEfectiva.domingo) + '.' + (totalRegistro > 0 ? ' Puede deberse a un parón del calendario; su registro histórico tiene ' + totalRegistro.toLocaleString('es-ES') + ' partidos.' : '')),
      h('div', { class: 'pastillas u-mt-12' },
        enlace(baseRuta + qs({ semana: semanaAnterior(semanaEfectiva.lunes), vista: soloFinde ? 'finde' : '' }), { class: 'boton-secundario' }, '‹ Semana anterior'),
        enlace(baseRuta + qs({ semana: semanaSiguiente(semanaEfectiva.lunes), vista: soloFinde ? 'finde' : '' }), { class: 'boton-secundario' }, 'Semana siguiente ›')),
      semanaUltima && semanaUltima !== semanaEfectiva.lunes
        ? enlace(baseRuta + qs({ semana: semanaUltima, vista: soloFinde ? 'finde' : '' }), { class: 'boton u-self-start u-mt-10' },
          'Ir a la última semana con partidos (' + fechaCorta(ultima) + ' ' + ultima.slice(0, 4) + ')')
        : null);
  }
  const avisoSemana = !errorAgenda && mostrados === 1 && totalRegistro !== null && totalRegistro > mostrados
    ? h('div', { class: 'aviso aviso-info' }, 'Esta semana solo hay 1 partido publicado en el calendario. En su registro histórico hay ' + totalRegistro.toLocaleString('es-ES') + ' partidos: puedes consultarlos completos en el historial de abajo o cambiar de semana.')
    : null;

  const bloqueResumenAgenda = resumenAgenda && (numeroFinito(resumenAgenda.partidos_historico) !== null || (Array.isArray(resumenAgenda.por_categoria) && resumenAgenda.por_categoria.length))
    ? h('section', { class: 'tarjeta tarjeta-pad' },
      h('div', { class: 'fila-titulo' },
        h('h2', null, 'Registro histórico'),
        h('span', { class: 'sub' }, numeroFinito(resumenAgenda.partidos_historico) !== null
          ? plural(resumenAgenda.partidos_historico, 'partido jugado registrado', 'partidos jugados registrados')
          : 'Partidos por categoría')),
      Array.isArray(resumenAgenda.por_categoria) && resumenAgenda.por_categoria.length
        ? h('div', { class: 'pastillas u-mt-10' }, resumenAgenda.por_categoria.slice(0, 12).map((c) =>
          h('span', { class: 'etiqueta-neutra' }, (textoCategoria(c.categoria) || c.categoria || 'Otra') + ': ' + c.partidos)))
        : null,
      h('p', { class: 'sub u-mt-10' }, 'Incluye todos los partidos visibles con designación de este árbitro, en cualquier rol. La ficha de «árbitro principal» de más abajo es solo de una edición.'))
    : null;

  let bloqueHistorial = null;
  if (historial) {
    const histTemporada = historial.temporada || temporadaPedida || '';
    const histTotal = numeroFinito(historial.total) ?? histPartidosInicial.length;
    let histPagina = numeroFinito(historial.pagina) ? Number(historial.pagina) : 1;
    let histHayMas = Boolean(historial.hayMas);
    let histMostrados = histPartidosInicial.length;
    const tbodyHist = h('tbody');
    let filasPuestas = 0;
    const ponHistorial = (lista) => {
      for (const p of lista) {
        const tr = filaHistorialArbitro(p);
        if (tr) { tbodyHist.appendChild(tr); filasPuestas += 1; }
      }
      histMostrados = filasPuestas;
    };
    ponHistorial(histPartidosInicial);
    const infoHist = h('span', { class: 'sub' }, 'Mostrando ' + histMostrados.toLocaleString('es-ES') + ' de ' + histTotal.toLocaleString('es-ES') + ' partidos');
    const botonMas = histHayMas ? h('button', { type: 'button', class: 'boton-secundario' }, 'Ver más partidos (' + Math.max(0, histTotal - histMostrados) + ')') : null;
    if (botonMas) {
      botonMas.addEventListener('click', async () => {
        botonMas.disabled = true;
        const textoPrevio = botonMas.textContent;
        botonMas.textContent = 'Cargando más partidos…';
        try {
          const res = await apiGet('/publico/arbitro/' + id + '/historial' + qs({ temporada: histTemporada, pagina: histPagina + 1, porPagina: 50 }), 120_000);
          if (token !== tokenRender) return;
          const nuevos = Array.isArray(res && res.partidos) ? res.partidos : [];
          histPagina = numeroFinito(res && res.pagina) ? Number(res.pagina) : histPagina + 1;
          histHayMas = Boolean(res && res.hayMas);
          ponHistorial(nuevos);
          infoHist.textContent = 'Mostrando ' + histMostrados.toLocaleString('es-ES') + ' de ' + histTotal.toLocaleString('es-ES') + ' partidos';
          if (!histHayMas) botonMas.remove();
          else {
            botonMas.disabled = false;
            botonMas.textContent = 'Ver más partidos (' + Math.max(0, histTotal - histMostrados) + ')';
          }
        } catch {
          if (token !== tokenRender) return;
          botonMas.disabled = false;
          botonMas.textContent = 'Reintentar cargar más';
        }
      });
    }
    const temporadasHist = Array.isArray(historial.temporadas) ? historial.temporadas : [];
    const chipsTemp = temporadasHist.length > 1
      ? h('div', { class: 'pastillas', role: 'group', 'aria-label': 'Elegir temporada del historial' }, temporadasHist.map((t) =>
        enlace(baseRuta + qs({ semana: semanaEfectiva.lunes, vista: soloFinde ? 'finde' : '', temporada: t.temporada }), {
          class: 'pastilla' + (String(t.temporada) === String(histTemporada) ? ' activa' : ''),
          'aria-current': String(t.temporada) === String(histTemporada) ? 'true' : null,
        }, t.temporada + ' (' + t.partidos + ')')))
      : null;
    bloqueHistorial = h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' },
        h('h2', null, 'Historial de partidos'),
        h('span', { class: 'sub' }, (histTemporada ? 'Temporada ' + histTemporada + ' · ' : '') + plural(histTotal, 'partido', 'partidos'))),
      h('p', { class: 'sub u-nota-pad' }, 'Todos los partidos publicados con designación de este árbitro, en cualquier rol. Elige una temporada para ver su registro completo.'),
      chipsTemp ? h('div', { class: 'u-nota-pad' }, chipsTemp) : null,
      histPartidosInicial.length
        ? h('div', CAJA_TABLA, h('table', { class: 'tabla tabla-historial' },
          h('thead', null, h('tr', null,
            h('th', { scope: 'col', class: 'eq' }, 'Fecha'),
            h('th', { scope: 'col', class: 'eq' }, 'Partido'),
            h('th', { scope: 'col', class: 'eq' }, 'Categoría y competición'),
            h('th', { scope: 'col', class: 'eq' }, 'Campo'),
            h('th', { scope: 'col', class: 'eq' }, 'Rol'),
            h('th', { scope: 'col', class: 'eq' }, 'Resultado'))),
          tbodyHist))
        : h('div', { class: 'tarjeta-pad' }, aviso('No hay partidos en esta temporada.', 'info')),
      h('div', { class: 'tarjeta-pad hist-pie' }, infoHist, botonMas));
  } else if (errorHist && errorHist.status !== 404) {
    bloqueHistorial = h('section', { class: 'tarjeta tarjeta-pad' }, aviso('No se pudo cargar el historial completo de este árbitro. La agenda semanal sigue disponible; vuelve a intentarlo en unos minutos.', 'info'));
  }
  const bloqueUltimosFicha = !historial && ficha && Array.isArray(ficha.ultimos) && ficha.ultimos.length
    ? h('details', { class: 'club-temporada tarjeta' },
      h('summary', { class: 'tarjeta-pad' }, 'Últimos partidos con ficha histórica (' + ficha.ultimos.length + ')'),
      h('div', { class: 'agenda-lista' }, ficha.ultimos.slice(0, 12).map((u) => tarjetaPartidoAgenda(normalizaPartidoAgenda(u), { modo: 'arbitro', compacto: true }))))
    : null;

  const fichasAgrupadas = numeroFinito(agenda && agenda.identidad && agenda.identidad.fichas)
    || numeroFinito(historial && historial.identidad && historial.identidad.fichas) || 1;
  const fichaDetalle = resumenHistoricoArbitro(ficha, fichasAgrupadas);
  const bloqueFichaIndividual = fichaDetalle && fichasAgrupadas > 1
    ? h('details', { class: 'tarjeta club-temporada' },
      h('summary', { class: 'tarjeta-pad' }, 'Ficha individual como árbitro principal (una de ' + fichasAgrupadas + ' fichas agrupadas)'),
      fichaDetalle)
    : fichaDetalle;

  cont.appendChild(h('div', { class: 'pila' },
    cabecera,
    barra,
    avisoSemana,
    cuerpoAgenda,
    bloqueResumenAgenda,
    bloqueHistorial,
    bloqueUltimosFicha,
    bloqueFichaIndividual));
}

function iconoCampo() {
  const caja = h('span', { class: 'escudo escudo-grande-xl icono-comp icono-campo', 'aria-hidden': 'true' });
  if (typeof document !== 'undefined' && document.createElementNS) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const campoRect = document.createElementNS(ns, 'rect');
    campoRect.setAttribute('x', '2.5'); campoRect.setAttribute('y', '5');
    campoRect.setAttribute('width', '19'); campoRect.setAttribute('height', '14'); campoRect.setAttribute('rx', '2');
    const linea = document.createElementNS(ns, 'line');
    linea.setAttribute('x1', '12'); linea.setAttribute('y1', '5'); linea.setAttribute('x2', '12'); linea.setAttribute('y2', '19');
    const circulo = document.createElementNS(ns, 'circle');
    circulo.setAttribute('cx', '12'); circulo.setAttribute('cy', '12'); circulo.setAttribute('r', '2.6');
    const areaI = document.createElementNS(ns, 'rect');
    areaI.setAttribute('x', '2.5'); areaI.setAttribute('y', '9'); areaI.setAttribute('width', '3.5'); areaI.setAttribute('height', '6');
    const areaD = document.createElementNS(ns, 'rect');
    areaD.setAttribute('x', '18'); areaD.setAttribute('y', '9'); areaD.setAttribute('width', '3.5'); areaD.setAttribute('height', '6');
    svg.appendChild(campoRect); svg.appendChild(linea); svg.appendChild(circulo); svg.appendChild(areaI); svg.appendChild(areaD);
    caja.appendChild(svg);
  } else {
    caja.textContent = 'C';
  }
  return caja;
}
function normalizaEquipoCampo(e) {
  if (!e || typeof e !== 'object') return null;
  const id = parseId(e.equipo_id ?? e.team_entry_id ?? e.id);
  if (!id) return null;
  return {
    id,
    nombre: String(e.nombre || e.equipo || 'Equipo').trim(),
    club_id: parseId(e.club_id),
    club: e.club ? String(e.club).trim() : '',
    categoria: e.categoria ? String(e.categoria) : '',
    edicion: e.edicion ? String(e.edicion) : '',
    grupo: e.grupo ? String(e.grupo) : '',
    grupo_id: parseId(e.grupo_id),
    tiene_escudo: Boolean(e.tiene_escudo),
    partidos: numeroFinito(e.partidos),
  };
}
async function cargaEquiposDeCampo(id, agenda) {
  const enAgenda = agenda && (Array.isArray(agenda.equipos) ? agenda.equipos : (Array.isArray(agenda.equipos_locales) ? agenda.equipos_locales : null));
  if (enAgenda) return enAgenda.map(normalizaEquipoCampo).filter(Boolean);
  try {
    const res = await apiGet('/publico/campo/' + id + '/equipos', 120_000);
    const lista = Array.isArray(res) ? res
      : (res && Array.isArray(res.equipos) ? res.equipos
        : (res && Array.isArray(res.equipos_locales) ? res.equipos_locales
          : (res && Array.isArray(res.datos) ? res.datos : null)));
    return lista ? lista.map(normalizaEquipoCampo).filter(Boolean) : null;
  } catch { return null; }
}
async function vistaCampo(cont, token, ruta) {
  cont.appendChild(cargando('Cargando horarios del campo…'));
  const id = ruta.id;
  const hoy = diaMadrid();
  const sem = normalizaSemana(ruta.semana, hoy);
  const vista = ruta.vista === 'finde' ? 'finde' : 'semana';
  const soloFinde = vista === 'finde';
  const baseRuta = '/campo/' + id;
  let agenda = null;
  let errorAgenda = null;
  let equiposCampo = null;
  try {
    agenda = await apiGet('/publico/campo/' + id + '/agenda' + qs({ semana: sem.lunes }));
    if (agenda) equiposCampo = await cargaEquiposDeCampo(id, agenda);
  } catch (e) { errorAgenda = e; }
  if (token !== tokenRender) return;
  vacia(cont);
  if (errorAgenda || !agenda) {
    ponTitulo('Campo no disponible — Fondo Popular');
    cont.appendChild(h('div', { class: 'pila' },
      migas(enlace('/', null, 'Inicio'), enlace('/campos', null, 'Campos'), h('span', { 'aria-current': 'page' }, 'Campo')),
      h('h1', null, errorAgenda && errorAgenda.status === 404 ? 'No se ha encontrado ese campo' : 'No se pudieron cargar los horarios del campo'),
      cajaError(errorAgenda || { status: 404 }),
      enlace('/campos', { class: 'boton-secundario u-self-start' }, 'Ir al mapa de campos')));
    return;
  }
  const nombre = nombreBonito(String(agenda.nombre || 'Campo').trim());
  const ubicacion = sinRepetidos(agenda.municipio, agenda.provincia);
  const semanaEfectiva = agenda.semana && esFechaIsoValida(agenda.semana.lunes)
    ? normalizaSemana(agenda.semana.lunes, hoy) : sem;
  const partidosSemana = Array.isArray(agenda.partidos) ? agenda.partidos : [];
  const todosNorm = partidosSemana.map(normalizaPartidoAgenda).filter(Boolean);
  const gruposDia = agrupaAgendaPorDia(todosNorm, { soloFinde });
  const partidosVisibles = gruposDia.flatMap((g) => g.partidos);
  const solapamientos = detectaSolapamientosCampo(partidosVisibles);
  ponTitulo(nombre + ' · Campo — Fondo Popular');

  const icsCampo = enlaceIcs('campo', id, nombre);
  const cabecera = h('section', { class: 'tarjeta' },
    migas(enlace('/', null, 'Inicio'), enlace('/campos', null, 'Campos'), h('span', { 'aria-current': 'page' }, nombre)),
    h('div', { class: 'equipo-cabecera' },
      iconoCampo(),
      h('div', { class: 'u-flex-grow' },
        h('span', { class: 'etiqueta' }, 'Campo'),
        h('h1', null, nombre),
        h('p', { class: 'sub u-mt-4', 'data-anuncia': '' },
          [ubicacion, rangoSemanaTexto(semanaEfectiva), plural(partidosVisibles.length, 'partido', 'partidos') + (soloFinde ? ' en fin de semana' : '')].filter(Boolean).join(' · '))),
      h('div', { class: 'acciones-ficha' },
        enlace('/campos' + qs({ campo: id, semana: semanaEfectiva.lunes }), { class: 'boton-secundario' }, 'Ver en el mapa'),
        icsCampo)),
    icsCampo ? ayudaIcs() : null);

  const barra = barraSemana({ baseRuta, semana: semanaEfectiva.lunes, vista, hoy });
  const avisoSolape = solapamientos.size
    ? aviso('Posible solapamiento de horarios: hay ' + plural(solapamientos.size, 'franja', 'franjas') + ' con dos o más partidos a la misma hora (puede tratarse de campos anexos o distintos terrenos de juego).', 'info')
    : null;

  let cuerpo;
  if (gruposDia.length) {
    cuerpo = bloquesAgendaPorDia(gruposDia, { modo: 'campo', solapamientos, soloFinde });
  } else if (soloFinde && todosNorm.length) {
    cuerpo = h('section', { class: 'tarjeta tarjeta-pad agenda-vacio' },
      h('p', { class: 'muted' }, 'No hay partidos en sábado o domingo esta semana, pero sí ' + plural(todosNorm.length, 'partido', 'partidos') + ' entre semana.'),
      enlace(baseRuta + qs({ semana: semanaEfectiva.lunes }), { class: 'boton-secundario u-self-start u-mt-10' }, 'Ver toda la semana'));
  } else {
    cuerpo = h('section', { class: 'tarjeta tarjeta-pad agenda-vacio' },
      h('p', { class: 'muted' }, 'No hay partidos publicados en este campo la semana del ' + fechaCorta(semanaEfectiva.lunes) + ' al ' + fechaCorta(semanaEfectiva.domingo) + '.'),
      h('div', { class: 'pastillas u-mt-12' },
        enlace(baseRuta + qs({ semana: semanaAnterior(semanaEfectiva.lunes), vista: soloFinde ? 'finde' : '' }), { class: 'boton-secundario' }, '‹ Semana anterior'),
        enlace(baseRuta + qs({ semana: semanaSiguiente(semanaEfectiva.lunes), vista: soloFinde ? 'finde' : '' }), { class: 'boton-secundario' }, 'Semana siguiente ›')));
  }

  const filaEquipoCampo = (e) => {
    const meta = [
      e.categoria ? textoCategoria(e.categoria) || e.categoria : '',
      sinRepetidos(nombreBonito(e.edicion), nombreGrupo(e.grupo, e)),
    ].filter(Boolean).join(' · ');
    return h('div', { class: 'campo-equipo' },
      h('div', { class: 'campo-equipo-principal' },
        escudo(e.nombre, 'escudo-agenda escudo-campo-equipo', { club_id: e.club_id, tiene_escudo: e.tiene_escudo && Boolean(e.club_id) }),
        h('div', { class: 'campo-equipo-texto' },
          enlace('/equipo/' + e.id, { class: 'campo-equipo-nombre' }, e.nombre),
          meta ? h('span', { class: 'sub' }, meta) : null)),
      e.partidos ? h('span', { class: 'sub campo-equipo-partidos' }, plural(e.partidos, 'partido', 'partidos')) : null);
  };
  const bloqueEquipos = equiposCampo && equiposCampo.length
    ? h('section', { class: 'tarjeta' },
      h('div', { class: 'tarjeta-cabecera' },
        h('h2', null, 'Equipos que juegan en este campo'),
        h('span', { class: 'sub' }, plural(equiposCampo.length, 'equipo', 'equipos'))),
      h('div', { class: 'campo-equipos' }, equiposCampo.map(filaEquipoCampo)))
    : null;

  cont.appendChild(h('div', { class: 'pila' }, cabecera, barra, avisoSolape, cuerpo, bloqueEquipos));
}

/* Carga bajo demanda de Leaflet 1.9.4 vendorizado (sin CDN externo) y del catálogo geográfico local. */
let promesaLeaflet = null;
function cargaLeaflet() {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.head) return Promise.resolve(null);
  if (window.L) return Promise.resolve(window.L);
  if (!promesaLeaflet) {
    promesaLeaflet = new Promise((resolve) => {
      if (!document.querySelector('link[data-leaflet-css]')) {
        const css = h('link', { rel: 'stylesheet', href: enBase('vendor/leaflet/leaflet.css'), 'data-leaflet-css': '1' });
        document.head.appendChild(css);
      }
      const script = h('script', { src: enBase('vendor/leaflet/leaflet.js'), 'data-leaflet-js': '1' });
      script.addEventListener('load', () => resolve(window.L || null), { once: true });
      script.addEventListener('error', () => { promesaLeaflet = null; resolve(null); }, { once: true });
      document.head.appendChild(script);
    });
  }
  return promesaLeaflet;
}
let cacheCamposMapa = null;
async function cargaCamposMapa() {
  const ahora = Date.now();
  if (cacheCamposMapa && ahora - cacheCamposMapa.t < 300_000) return cacheCamposMapa.v;
  try {
    const r = await fetch(enBase('campos-mapa.json'), { credentials: 'omit' });
    if (!r.ok) {
      return { ok: false, campos: [], motivo: r.status === 404 ? 'no-publicado' : 'error' };
    }
    const bruto = await r.json();
    const listaCruda = Array.isArray(bruto) ? bruto : (bruto && Array.isArray(bruto.campos) ? bruto.campos : null);
    if (!listaCruda) return { ok: false, campos: [], motivo: 'formato' };
    const campos = listaCruda.map((c) => {
      if (!c || typeof c !== 'object') return null;
      const id = parseId(c.id ?? c.campo_id ?? c.venue_id);
      if (!id) return null;
      const lat = numeroFinito(c.lat);
      const lon = numeroFinito(c.lon ?? c.lng);
      const coordValida = lat !== null && lon !== null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
      return {
        id,
        nombre: nombreBonito(String(c.nombre || 'Campo #' + id).trim()),
        municipio: c.municipio ? String(c.municipio).trim() : '',
        provincia: c.provincia ? String(c.provincia).trim() : '',
        federacion: c.federacion ? String(c.federacion).trim() : '',
        lat: coordValida ? lat : null,
        lon: coordValida ? lon : null,
        partidos: numeroFinito(c.partidos),
        aproximada: Boolean(c.aproximada),
      };
    }).filter(Boolean).sort((a, b) => (b.partidos ?? -1) - (a.partidos ?? -1) || a.nombre.localeCompare(b.nombre, 'es'));
    const v = { ok: true, campos, motivo: '' };
    cacheCamposMapa = { t: ahora, v };
    return v;
  } catch {
    return { ok: false, campos: [], motivo: 'error' };
  }
}

async function vistaCampos(cont, token, ruta) {
  cont.appendChild(cargando('Cargando mapa de campos…'));
  ponTitulo('Campos y mapa — Fondo Popular');
  const vivo = () => token === tokenRender;
  const hoy = diaMadrid();
  const portalCodigo = PORTAL ? PORTAL.codigo : '';
  let consulta = (ruta.params.get('q') || '').trim();
  let provinciaSel = (ruta.params.get('prov') || '').trim();
  let campoSelId = ruta.campo || null;
  let semanaSel = normalizaSemana(ruta.semana, hoy).lunes;
  let vistaSel = ruta.vista === 'finde' ? 'finde' : 'semana';

  const [datosMapa, L] = await Promise.all([cargaCamposMapa(), cargaLeaflet()]);
  if (!vivo()) return;
  vacia(cont);

  const camposBase = datosMapa.ok ? datosMapa.campos : [];
  const camposPortal = filtraCamposMapa(camposBase, '', { portalCodigo });
  const provinciasDisp = [...new Set(camposPortal.map((c) => c.provincia).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  if (provinciaSel && !provinciasDisp.some((p) => normaliza(p) === normaliza(provinciaSel))) provinciaSel = '';

  const actualizaHashSilencioso = () => {
    if (typeof history === 'undefined' || !history.replaceState || typeof location === 'undefined') return;
    const destino = '#/campos' + qs({
      q: consulta,
      prov: provinciaSel,
      campo: campoSelId || '',
      semana: campoSelId ? semanaSel : '',
      vista: campoSelId && vistaSel === 'finde' ? 'finde' : '',
    });
    if (location.hash !== destino) history.replaceState(history.state, '', destino);
  };

  const inputBuscar = h('input', {
    type: 'search', id: 'campos-q', name: 'q', value: consulta,
    placeholder: 'Campo, municipio, club o equipo…', 'aria-label': 'Buscar campo o club/equipo',
  });
  const selectProv = provinciasDisp.length > 1 ? h('select', {
    id: 'campos-prov', name: 'prov', 'aria-label': 'Filtrar por provincia',
    onchange: (ev) => {
      provinciaSel = ev.target.value;
      if (consulta.length >= 2) buscaCamposEnApi(consulta);
      else actualizaListaYMapa(true);
      actualizaHashSilencioso();
      anuncia(estadoMapa.textContent);
    },
  }, h('option', { value: '' }, 'Todas las provincias'),
  provinciasDisp.map((p) => h('option', { value: p, selected: normaliza(p) === normaliza(provinciaSel) }, p))) : null;

  const estadoMapa = h('p', { class: 'sub', 'data-anuncia': '' });
  const avisoDatos = !datosMapa.ok
    ? aviso(datosMapa.motivo === 'no-publicado'
      ? 'El mapa de coordenadas (campos-mapa.json) todavía no está publicado en este entorno. Puedes buscar cualquier campo por nombre abajo y consultar sus horarios.'
      : 'No se ha podido cargar el listado de coordenadas de campos. Puedes buscar campos por nombre en el buscador.', 'info')
    : null;
  const cajaResultadosApi = h('div', { class: 'campos-busqueda-api', hidden: true });
  const lienzo = h('div', { id: 'mapa-campos', 'data-foco': 'mapa', class: 'campos-mapa-lienzo', role: 'region', 'aria-label': 'Mapa interactivo de campos de fútbol' });
  const pieOsm = h('p', { class: 'sub campos-atribucion' },
    'Mapa interactivo · teselas ',
    h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener noreferrer' }, '© OpenStreetMap contributors'),
    '. Los campos sin coordenada fiable no aparecen en el mapa, pero sí en el buscador y en su ficha.');
  const cajaMapa = h('div', { class: 'tarjeta campos-mapa-caja' },
    L ? lienzo : h('div', { class: 'tarjeta-pad' }, aviso('El mapa interactivo no está disponible en este momento. Usa el buscador para consultar los horarios de cada campo.', 'info')),
    pieOsm);
  const panel = h('aside', { class: 'tarjeta campos-panel', 'aria-label': 'Horarios del campo seleccionado' });

  let mapa = null;
  let capaMarcadores = null;
  const marcadoresPorClave = new Map();
  const ubicacionesPorClave = new Map();
  const claveUbicacionPorCampo = new Map();
  for (const c of camposPortal) {
    const k = claveUbicacionCampo(c);
    if (k) claveUbicacionPorCampo.set(c.id, k);
  }
  const camposPorUbicacionGlobal = new Map();
  for (const g of agrupaCamposPorUbicacion(camposPortal)) camposPorUbicacionGlobal.set(g.clave, g.campos);
  let claveMarcadorActivo = '';
  let claveFiltroMapa = null;
  let tokenPanel = 0;
  let tokenApiCampos = 0;
  let idsResultadoApi = null;
  let totalApiResultado = null;

  const colorNormal = portalCodigo === 'castilla-leon' ? '#84244A' : (portalCodigo === 'extremadura' ? '#00664F' : '#0B7285');
  const radioUbicacion = (cantidad) => (cantidad > 1 ? Math.min(12, 7 + Math.floor(Math.log2(cantidad) * 2)) : 6);
  const opcionesMarcador = (seleccionado, cantidad = 1) => {
    const base = radioUbicacion(cantidad);
    return seleccionado
      ? { radius: base + 2, color: '#11181F', fillColor: '#E3B34E', fillOpacity: 0.96, weight: 2.5 }
      : { radius: base, color: cantidad > 1 ? '#FFFFFF' : colorNormal, fillColor: colorNormal, fillOpacity: cantidad > 1 ? 0.88 : 0.74, weight: cantidad > 1 ? 2 : 1.5 };
  };

  const camposDeUbicacion = (campoMeta) => {
    const k = claveUbicacionCampo(campoMeta) || claveUbicacionPorCampo.get(campoMeta && campoMeta.id) || '';
    if (!k) return [];
    return (ubicacionesPorClave.get(k) && ubicacionesPorClave.get(k).campos) || camposPorUbicacionGlobal.get(k) || [];
  };

  /* El panel se repinta entero: el foco que estuviera dentro vuelve al mismo control, o al título. */
  const focoEnPanel = () => {
    const activo = document.activeElement;
    return activo && panel.contains(activo) ? activo.getAttribute('data-foco') || 'panel-titulo' : '';
  };
  const enfoca = (clave) => {
    const marcados = [...cont.querySelectorAll('[data-foco]')];
    const destino = marcados.find((x) => x.getAttribute('data-foco') === clave);
    if (destino) destino.focus({ preventScroll: true });
    return Boolean(destino);
  };
  const repintaPanel = (nodo, clave) => {
    vacia(panel);
    panel.appendChild(nodo);
    if (clave && !enfoca(clave)) enfoca('panel-titulo');
  };
  const tituloPanel = (texto) => h('h2', { tabindex: '-1', 'data-foco': 'panel-titulo' }, texto);
  let origenFoco = '';
  const cierraPanel = () => {
    const id = campoSelId;
    campoSelId = null;
    tokenPanel += 1; /* una respuesta que llegue tarde no reabre el panel */
    refrescaEstilosMarcadores();
    actualizaHashSilencioso();
    pintaPanelVacio();
    const destino = [...cont.querySelectorAll('[data-foco]'), inputBuscar]
      .find((x) => x === inputBuscar || x.getAttribute('data-foco') === origenFoco);
    if (destino) destino.focus();
  };
  const botonCerrar = () => h('button', {
    type: 'button', class: 'boton-fantasma boton-cerrar', 'data-foco': 'panel-cerrar', 'aria-label': 'Cerrar panel de campo', onclick: cierraPanel,
  }, '✕');
  panel.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && campoSelId) { ev.preventDefault(); cierraPanel(); } });

  const pintaPanelVacio = () => {
    vacia(panel);
    /* En pantallas estrechas el panel vacío se oculta: el buscador y el mapa ya ofrecen lo mismo. */
    panel.className = 'tarjeta campos-panel campos-panel-vacio';
    const destacados = camposPortal.slice(0, 8);
    panel.appendChild(h('div', { class: 'tarjeta-pad pila u-gap-12' },
      h('h2', null, 'Horarios del campo'),
      h('p', { class: 'sub' }, 'Pulsa un marcador en el mapa o busca un campo, club o equipo para ver sus partidos del fin de semana o de toda la semana. Los complejos con varios terrenos se agrupan en un único punto.'),
      destacados.length ? h('div', { class: 'pila u-gap-8' },
        h('span', { class: 'etiqueta' }, 'Campos con más partidos'),
        h('div', { class: 'campos-rapidos' }, destacados.map((c) => h('button', {
          type: 'button', class: 'campo-boton-lista', 'data-foco': 'rapido-' + c.id,
          onclick: () => seleccionaCampo(c, true),
        },
        h('strong', null, c.nombre),
        h('span', { class: 'sub' }, sinRepetidos(c.municipio, c.provincia)))))) : null));
  };

  const bloqueHermanosUbicacion = (campoActivo) => {
    const hermanos = camposDeUbicacion(campoActivo);
    if (hermanos.length <= 1) return null;
    return h('div', { class: 'campos-ubicacion', role: 'group', 'aria-label': 'Campos en esta ubicación' },
      h('span', { class: 'etiqueta' }, plural(hermanos.length, 'campo', 'campos') + ' en esta ubicación'),
      h('div', { class: 'campos-ubicacion-lista' }, hermanos.map((c) =>
        h('div', { class: 'campo-ubicacion-item' + (c.id === campoActivo.id ? ' activo' : '') },
          h('button', {
            type: 'button', 'data-foco': 'chip-' + c.id,
            class: 'campo-chip' + (c.id === campoActivo.id ? ' activo' : ''),
            'aria-pressed': c.id === campoActivo.id ? 'true' : 'false',
            onclick: () => seleccionaCampo(c, false),
          },
          h('span', null, c.nombre),
          c.partidos ? h('span', { class: 'campo-chip-n' }, plural(c.partidos, 'partido', 'partidos')) : null)))));
  };

  const cargaPanelCampo = async (campoMeta) => {
    const miToken = ++tokenPanel;
    const id = parseId(campoMeta && campoMeta.id);
    if (!id) { pintaPanelVacio(); return; }
    const sem = normalizaSemana(semanaSel, hoy);
    const soloFinde = vistaSel === 'finde';
    const nombreMeta = nombreBonito(String((campoMeta && campoMeta.nombre) || 'Campo #' + id).trim());
    const ubicacionMeta = sinRepetidos(campoMeta && campoMeta.municipio, campoMeta && campoMeta.provincia);
    const bloqueUbicacion = bloqueHermanosUbicacion(campoMeta);
    const previo = focoEnPanel();
    panel.className = 'tarjeta campos-panel';
    repintaPanel(h('div', { class: 'tarjeta-pad pila u-gap-10' },
      h('div', { class: 'campos-panel-cab' },
        h('div', null,
          tituloPanel(nombreMeta),
          ubicacionMeta ? h('p', { class: 'sub u-mt-3' }, ubicacionMeta) : null),
        botonCerrar()),
      bloqueUbicacion,
      cargando('Cargando horarios de la semana…')), previo && 'panel-titulo');

    let agenda = null;
    let error = null;
    try {
      agenda = await apiGet('/publico/campo/' + id + '/agenda' + qs({ semana: sem.lunes }));
    } catch (e) { error = e; }
    if (!vivo() || miToken !== tokenPanel) return;

    const nombre = nombreBonito(String((agenda && agenda.nombre) || nombreMeta).trim());
    const ubicacion = sinRepetidos(
      (agenda && agenda.municipio) || (campoMeta && campoMeta.municipio),
      (agenda && agenda.provincia) || (campoMeta && campoMeta.provincia),
    );
    const semanaEfectiva = agenda && agenda.semana && esFechaIsoValida(agenda.semana.lunes)
      ? normalizaSemana(agenda.semana.lunes, hoy) : sem;
    const partidosSemana = Array.isArray(agenda && agenda.partidos) ? agenda.partidos : [];
    const todosNorm = partidosSemana.map(normalizaPartidoAgenda).filter(Boolean);
    const gruposDia = agrupaAgendaPorDia(todosNorm, { soloFinde });
    const visibles = gruposDia.flatMap((g) => g.partidos);
    const solapamientos = detectaSolapamientosCampo(visibles);

    const barra = barraSemana({
      baseRuta: '/campo/' + id,
      semana: semanaEfectiva.lunes,
      vista: vistaSel,
      hoy,
      compacto: true,
      alCambiar: (nuevaSem, nuevaVista) => {
        semanaSel = nuevaSem;
        vistaSel = nuevaVista;
        actualizaHashSilencioso();
        cargaPanelCampo({ ...campoMeta, id, nombre });
      },
    });

    let cuerpo;
    if (error) {
      cuerpo = cajaError(error, 'No se pudieron cargar los horarios de este campo.');
    } else if (gruposDia.length) {
      cuerpo = bloquesAgendaPorDia(gruposDia, { modo: 'campo', solapamientos, soloFinde, compacto: true });
    } else if (soloFinde && todosNorm.length) {
      cuerpo = h('div', { class: 'aviso aviso-info' },
        h('span', null, 'Sin partidos en sábado o domingo; hay ' + plural(todosNorm.length, 'partido', 'partidos') + ' entre semana.'),
        h('button', {
          type: 'button', class: 'boton-secundario aviso-boton',
          onclick: () => { vistaSel = 'semana'; actualizaHashSilencioso(); cargaPanelCampo({ ...campoMeta, id, nombre }); },
        }, 'Ver semana completa'));
    } else {
      cuerpo = aviso('Sin partidos programados del ' + fechaCorta(semanaEfectiva.lunes) + ' al ' + fechaCorta(semanaEfectiva.domingo) + '.', 'info');
    }

    const ahoraDentro = focoEnPanel();
    repintaPanel(h('div', { class: 'tarjeta-pad pila u-gap-12' },
      h('div', { class: 'campos-panel-cab' },
        h('div', null,
          tituloPanel(nombre),
          ubicacion ? h('p', { class: 'sub u-mt-3' }, ubicacion) : null,
          campoMeta && campoMeta.aproximada ? h('span', { class: 'etiqueta-neutra u-mt-4' }, 'Ubicación aproximada') : null),
        botonCerrar()),
      bloqueUbicacion,
      h('div', { class: 'campos-panel-acciones' },
        h('span', { class: 'sub' }, rangoSemanaTexto(semanaEfectiva) + ' · ' + plural(visibles.length, 'partido', 'partidos')),
        enlace('/campo/' + id + qs({ semana: semanaEfectiva.lunes, vista: soloFinde ? 'finde' : '' }), { class: 'enlace-ver', 'data-foco': 'panel-ficha' }, 'Ficha completa ›')),
      barra,
      solapamientos.size ? aviso('Hay ' + plural(solapamientos.size, 'franja', 'franjas') + ' con varios partidos a la misma hora.', 'info') : null,
      cuerpo), ahoraDentro === 'panel-titulo' && previo ? previo : ahoraDentro);
  };

  /* Actualización O(1): sólo repinta el marcador anterior y el nuevo. */
  const refrescaEstilosMarcadores = () => {
    const nuevaClave = campoSelId ? (claveUbicacionPorCampo.get(campoSelId) || '') : '';
    if (claveMarcadorActivo && claveMarcadorActivo !== nuevaClave) {
      const prevM = marcadoresPorClave.get(claveMarcadorActivo);
      const prevG = ubicacionesPorClave.get(claveMarcadorActivo);
      if (prevM && prevM.setStyle) prevM.setStyle(opcionesMarcador(false, prevG ? prevG.campos.length : 1));
    }
    if (nuevaClave) {
      const actM = marcadoresPorClave.get(nuevaClave);
      const actG = ubicacionesPorClave.get(nuevaClave);
      if (actM && actM.setStyle) actM.setStyle(opcionesMarcador(true, actG ? actG.campos.length : 1));
      if (actM && actM.bringToFront) actM.bringToFront();
    }
    claveMarcadorActivo = nuevaClave;
  };

  /* `abrir` es una elección de fuera del panel (mapa, lista o buscador): se lleva allí el foco. */
  const seleccionaCampo = (campo, abrir = false) => {
    if (abrir) {
      const activo = document.activeElement;
      origenFoco = (activo && activo.getAttribute && activo.getAttribute('data-foco')) || '';
    }
    campoSelId = campo.id;
    refrescaEstilosMarcadores();
    if (mapa && campo.lat !== null && campo.lon !== null) {
      const zoom = Math.max(mapa.getZoom(), 13);
      mapa.setView([campo.lat, campo.lon], zoom, { animate: true });
    }
    actualizaHashSilencioso();
    cargaPanelCampo(campo);
    if (!abrir) return;
    panel.scrollTop = 0;
    enfoca('panel-titulo');
    const medios = typeof window !== 'undefined' && window.matchMedia;
    if (medios && window.matchMedia('(max-width: 940px)').matches && panel.scrollIntoView) {
      const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      panel.scrollIntoView({ behavior: quieto ? 'instant' : 'smooth', block: 'start' });
    }
  };

  const normalizaCampoApi = (r) => {
    if (!r || typeof r !== 'object') return null;
    const m = /\/(\d+)\s*$/.exec(r.url || '');
    const id = parseId(r.campo_id ?? r.id ?? r.entidad_id ?? (m && m[1]));
    if (!id) return null;
    const equipos = Array.isArray(r.equipos)
      ? r.equipos.map((e) => (typeof e === 'string' ? e : (e && (e.nombre || e.equipo)) || '')).map((s) => String(s).trim()).filter(Boolean)
      : [];
    return {
      id,
      nombre: nombreBonito(String(r.nombre || r.titulo || 'Campo #' + id).trim()),
      municipio: String(r.municipio || '').trim(),
      equipos,
      partidos: numeroFinito(r.partidos),
    };
  };
  const buscaCamposEnApi = async (qTexto) => {
    const miToken = ++tokenApiCampos;
    const texto = qTexto.trim();
    if (texto.length < 2) {
      idsResultadoApi = null; totalApiResultado = null;
      cajaResultadosApi.hidden = true; vacia(cajaResultadosApi);
      return;
    }
    idsResultadoApi = null; totalApiResultado = null;
    cajaResultadosApi.hidden = false;
    vacia(cajaResultadosApi);
    cajaResultadosApi.appendChild(cargando('Buscando campos por nombre, club o equipo…'));
    try {
      let filas = [];
      try {
        const res = await apiGet('/publico/campos/buscar' + qs({ q: texto, limite: 12 }), 60_000);
        const lista = res && Array.isArray(res.campos) ? res.campos : (res && Array.isArray(res.resultados) ? res.resultados : (Array.isArray(res) ? res : []));
        filas = lista.map(normalizaCampoApi).filter(Boolean);
        totalApiResultado = numeroFinito(res && res.total) ?? filas.length;
      } catch (eNuevo) {
        if (eNuevo && eNuevo.name === 'AbortError') throw eNuevo;
        const res = await apiRaiz('/api/buscar' + qs({ q: texto, fed: portalCodigo, tipo: 'campo' }), 60_000, controlPeticiones && controlPeticiones.signal);
        const lista = (res && Array.isArray(res.resultados) ? res.resultados : []).filter((r) => r.tipo === 'campo');
        filas = lista.map(normalizaCampoApi).filter(Boolean);
        totalApiResultado = filas.length;
      }
      if (!vivo() || miToken !== tokenApiCampos) return;
      const visibles = filas.filter((f) => {
        const local = camposBase.find((c) => c.id === f.id);
        return !local || campoEnPortal(local, portalCodigo);
      });
      idsResultadoApi = new Set(visibles.map((f) => f.id));
      vacia(cajaResultadosApi);
      if (!visibles.length) {
        cajaResultadosApi.appendChild(aviso('No se encontraron campos ni equipos con «' + texto + '». Prueba con otro nombre o escribe solo una parte.', 'info'));
      } else {
        cajaResultadosApi.appendChild(h('section', { class: 'tarjeta' },
          h('div', { class: 'tarjeta-cabecera' },
            h('h2', null, 'Campos encontrados'),
            h('span', { class: 'sub' }, plural(totalApiResultado ?? visibles.length, 'resultado', 'resultados') + ' para «' + texto + '»')),
          h('div', { class: 'campos-resultado' }, visibles.map((f) => {
            const local = camposBase.find((c) => c.id === f.id);
            const ubic = sinRepetidos(f.municipio, local && local.provincia);
            const campoMapa = local || { id: f.id, nombre: f.nombre, municipio: f.municipio, provincia: '', lat: null, lon: null };
            const detalle = [ubic, f.partidos ? plural(f.partidos, 'partido', 'partidos') : ''].filter(Boolean).join(' · ');
            return h('div', { class: 'campos-resultado-item' },
              h('div', { class: 'campos-resultado-info' },
                h('strong', null, f.nombre),
                detalle ? h('span', { class: 'sub' }, detalle) : null,
                f.equipos.length ? h('span', { class: 'campos-resultado-equipos' }, 'Equipos: ' + f.equipos.slice(0, 6).join(', ') + (f.equipos.length > 6 ? '…' : '')) : null),
              h('div', { class: 'campos-resultado-acciones' },
                h('button', { type: 'button', class: 'boton-secundario', 'data-foco': 'api-' + f.id, onclick: () => seleccionaCampo(campoMapa, true) }, 'Ver horarios'),
                enlace('/campo/' + f.id + qs({ semana: semanaSel }), { class: 'enlace-ver' }, 'Ficha del campo ›')));
          }))));
      }
      actualizaListaYMapa(true);
    } catch (e) {
      if (!vivo() || miToken !== tokenApiCampos || (e && e.name === 'AbortError')) return;
      idsResultadoApi = null; totalApiResultado = null;
      vacia(cajaResultadosApi);
      cajaResultadosApi.appendChild(cajaError(e, 'No se pudo consultar el buscador de campos.'));
      actualizaListaYMapa(false);
    }
  };

  const actualizaListaYMapa = (ajustarVista = false) => {
    const camposProv = provinciaSel
      ? camposPortal.filter((c) => normaliza(c.provincia) === normaliza(provinciaSel))
      : camposPortal;
    const locales = filtraCamposMapa(camposBase, consulta, { provincia: provinciaSel, portalCodigo });
    let filtrados;
    if (consulta.length >= 2) {
      if (idsResultadoApi !== null) {
        filtrados = idsResultadoApi.size ? camposProv.filter((c) => idsResultadoApi.has(c.id)) : [];
        if (!filtrados.length && idsResultadoApi.size) filtrados = camposProv;
      } else {
        filtrados = locales.length ? locales : camposProv;
      }
    } else {
      filtrados = camposProv;
    }
    const ubicaciones = agrupaCamposPorUbicacion(filtrados);
    const situados = ubicaciones.reduce((n, g) => n + g.campos.length, 0);
    if (!datosMapa.ok) {
      estadoMapa.textContent = consulta.length >= 2 ? 'Buscando campos por nombre, club o equipo…' : 'Mapa de coordenadas no disponible';
    } else if (consulta.length >= 2) {
      if (idsResultadoApi !== null) {
        const n = totalApiResultado ?? filtrados.length;
        estadoMapa.textContent = plural(n, 'campo', 'campos') + ' encontrado' + (n === 1 ? '' : 's') + ' para «' + consulta + '»'
          + (situados ? ' · ' + plural(situados, 'situado', 'situados') + ' en el mapa' : '');
      } else {
        estadoMapa.textContent = locales.length
          ? plural(locales.length, 'campo', 'campos') + ' por nombre · buscando también por club o equipo…'
          : 'Buscando campos por club o equipo…';
      }
    } else {
      estadoMapa.textContent = plural(filtrados.length, 'campo', 'campos')
        + ' · ' + plural(ubicaciones.length, 'ubicación', 'ubicaciones') + ' en el mapa'
        + (situados !== filtrados.length ? ' (' + plural(situados, 'situado', 'situados') + ')' : '');
    }

    const nuevaClaveFiltro = provinciaSel + '|' + consulta + '|' + (idsResultadoApi ? [...idsResultadoApi].sort().join(',') : '');
    const encuadra = ajustarVista && mapa && !(campoSelId && filtrados.some((c) => c.id === campoSelId));
    if (capaMarcadores && nuevaClaveFiltro !== claveFiltroMapa) {
      claveFiltroMapa = nuevaClaveFiltro;
      capaMarcadores.clearLayers();
      marcadoresPorClave.clear();
      ubicacionesPorClave.clear();
      const puntos = [];
      for (const g of ubicaciones) {
        ubicacionesPorClave.set(g.clave, g);
        const activo = Boolean(campoSelId && g.campos.some((c) => c.id === campoSelId));
        if (activo) claveMarcadorActivo = g.clave;
        const m = L.circleMarker([g.lat, g.lon], opcionesMarcador(activo, g.campos.length));
        m.bindTooltip(g.etiqueta, { direction: 'top' });
        m.on('click', () => {
          const elegido = g.campos.find((c) => c.id === campoSelId) || g.campos[0];
          seleccionaCampo(elegido, true);
        });
        m.addTo(capaMarcadores);
        marcadoresPorClave.set(g.clave, m);
        puntos.push([g.lat, g.lon]);
      }
      if (encuadra && puntos.length) {
        try { mapa.fitBounds(puntos, { maxZoom: 12, padding: [24, 24] }); } catch { /* límites triviales */ }
      }
    } else if (encuadra && ubicaciones.length) {
      try { mapa.fitBounds(ubicaciones.map((g) => [g.lat, g.lon]), { maxZoom: 12, padding: [24, 24] }); } catch { /* límites triviales */ }
    }
  };

  let temporizadorInput = null;
  inputBuscar.addEventListener('input', () => {
    consulta = inputBuscar.value.trim();
    clearTimeout(temporizadorInput);
    temporizadorInput = setTimeout(() => {
      if (!vivo()) return;
      if (consulta.length >= 2) {
        buscaCamposEnApi(consulta);
      } else {
        idsResultadoApi = null; totalApiResultado = null;
        cajaResultadosApi.hidden = true; vacia(cajaResultadosApi);
        actualizaListaYMapa(false);
      }
      actualizaHashSilencioso();
      anuncia(estadoMapa.textContent);
    }, 180);
  });

  const formBuscar = h('form', {
    class: 'tarjeta tarjeta-pad campos-barra',
    role: 'search',
    'aria-label': 'Buscar campos',
    onsubmit: (ev) => {
      ev.preventDefault();
      consulta = inputBuscar.value.trim();
      actualizaHashSilencioso();
      if (consulta.length >= 2) buscaCamposEnApi(consulta);
      else { idsResultadoApi = null; totalApiResultado = null; cajaResultadosApi.hidden = true; vacia(cajaResultadosApi); actualizaListaYMapa(true); }
    },
  }, inputBuscar, selectProv, h('button', { type: 'submit', class: 'boton' }, 'Buscar'));

  const layout = h('div', { class: 'campos-layout' },
    h('div', { class: 'pila u-gap-12 campos-col-mapa' }, cajaMapa, cajaResultadosApi),
    panel);

  cont.appendChild(h('div', { class: 'pila' },
    migas(enlace('/', null, 'Inicio'), h('span', { 'aria-current': 'page' }, 'Campos')),
    h('div', null,
      h('h1', null, PORTAL ? 'Campos de ' + PORTAL.nombre : 'Campos y horarios'),
      h('p', { class: 'sub u-mt-4' }, 'Busca un campo por su nombre o un club/equipo (por ejemplo, «Deportivo Salamanca») y pulsa un punto en el mapa para ver sus partidos.')),
    avisoDatos,
    formBuscar,
    estadoMapa,
    layout));

  /* Al cambiar de filtro la vista nueva aún no está puesta: se pone antes de medir el mapa. */
  if (cont.muestra) cont.muestra();
  if (L) {
    const centroInicial = portalCodigo === 'castilla-leon' ? [41.65, -4.72]
      : (portalCodigo === 'extremadura' ? [39.15, -6.15] : [40.6, -5.3]);
    const zoomInicial = portalCodigo === 'extremadura' ? 8 : 7;
    try {
      mapa = L.map(lienzo, { scrollWheelZoom: true }).setView(centroInicial, zoomInicial);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        referrerPolicy: 'strict-origin-when-cross-origin',
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(mapa);
      capaMarcadores = L.layerGroup().addTo(mapa);
      alDesmontarVista = () => { try { mapa.remove(); } catch { /* ya desmontado */ } };
    } catch {
      mapa = null;
    }
  }

  actualizaListaYMapa(true);
  const tareasIniciales = [];
  if (campoSelId) {
    const encontrado = camposBase.find((c) => c.id === campoSelId) || { id: campoSelId, nombre: '', municipio: '', provincia: '', lat: null, lon: null };
    if (mapa && encontrado.lat !== null && encontrado.lon !== null) mapa.setView([encontrado.lat, encontrado.lon], 14);
    tareasIniciales.push(cargaPanelCampo(encontrado));
  } else {
    pintaPanelVacio();
  }
  if (consulta.length >= 2) tareasIniciales.push(buscaCamposEnApi(consulta));
  if (mapa && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (!vivo() || !mapa) return;
      const antes = mapa.getSize ? mapa.getSize() : null;
      mapa.invalidateSize();
      const despues = mapa.getSize ? mapa.getSize() : null;
      if (!campoSelId && ubicacionesPorClave.size && (!antes || !despues || antes.x !== despues.x || antes.y !== despues.y)) {
        const puntos = [...ubicacionesPorClave.values()].map((g) => [g.lat, g.lon]);
        try { mapa.fitBounds(puntos, { maxZoom: 12, padding: [24, 24] }); } catch { /* límites triviales */ }
      }
    });
  }
  if (tareasIniciales.length) await Promise.all(tareasIniciales);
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
  if (ruta.tipo === 'arbitro') return vistaArbitro(cont, token, ruta);
  if (ruta.tipo === 'campo') return vistaCampo(cont, token, ruta);
  if (ruta.tipo === 'campos') return vistaCampos(cont, token, ruta);
  if (ruta.tipo === 'guardados') return vistaGuardados(cont, token, null, ruta);
  ponTitulo('Página no encontrada — Fondo Popular');
  cont.appendChild(h('div', { class: 'pila' },
    h('h1', null, 'Página no encontrada'),
    h('p', { class: 'muted' }, 'La dirección no existe o el enlace está roto.'),
    enlace('/', { class: 'boton u-self-start' }, 'Volver al inicio')));
}

let tokenRender = 0;
let rutaPintada = null;
let irArriba = false;
let controlPeticiones = null;
let alDesmontarVista = null;
/* «Atrás» devuelve la posición: se anota por entrada del historial y se repone cuando la vista ya está pintada. */
const posiciones = new Map();
let entrada = '';
let contadorEntradas = 0;
let porRestaurar = null;
let pintado = false;
function nuevaEntrada() {
  contadorEntradas += 1;
  entrada = 'e' + Date.now().toString(36) + '-' + contadorEntradas;
  history.replaceState({ fp: entrada }, '');
}
function cambiaDeEntrada(ev) {
  if (entrada && pintado) posiciones.set(entrada, window.scrollY);
  const vuelve = ev.state && ev.state.fp;
  if (vuelve) {
    entrada = vuelve;
    porRestaurar = posiciones.has(vuelve) ? posiciones.get(vuelve) : null;
  } else {
    porRestaurar = null;
    nuevaEntrada();
  }
}
const TITULOS = {
  competiciones: 'Competiciones', competicion: 'Competición', partido: 'Partido', proximos: 'Próximos partidos',
  calendario: 'Calendario', buscar: 'Buscar', equipo: 'Equipo', jugador: 'Jugador', club: 'Club',
  arbitro: 'Árbitro', campo: 'Campo', campos: 'Campos y mapa', guardados: 'Guardados',
};
/* Lo necesario para devolver el foco al mismo control tras repintar. */
function claveFoco(el) {
  if (!el || !el.closest || !el.closest('#app')) return null;
  for (const a of ['id', 'data-foco', 'href', 'name', 'aria-label']) {
    const v = el.getAttribute(a);
    if (v) return { tag: el.tagName, a, v };
  }
  /* Un control sin atributos propios (un botón, un desplegable) se reconoce por lo que dice y su turno. */
  const v = (el.textContent || '').trim();
  if (!v) return null;
  const i = [...document.querySelectorAll('#app ' + el.tagName)].filter((x) => (x.textContent || '').trim() === v).indexOf(el);
  return { tag: el.tagName, a: null, v, i: Math.max(0, i) };
}
function ponFoco(clave) {
  if (!clave) return;
  const todos = [...document.querySelectorAll('#app ' + clave.tag)];
  const el = clave.a ? todos.find((x) => x.getAttribute(clave.a) === clave.v)
    : todos.filter((x) => (x.textContent || '').trim() === clave.v)[clave.i];
  const destino = el || document.getElementById('contenido');
  const enfocable = el && (/^(A|BUTTON|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(el.tagName) || el.getAttribute('tabindex') !== null);
  if (!enfocable) destino.setAttribute('tabindex', '-1');
  destino.focus({ preventScroll: true });
}
/* Repintar la misma vista sin cerrar lo que se abrió, ni perder el foco, ni mover la página. */
function repinta(cont, pinta) {
  const abiertos = [...cont.querySelectorAll('details')].map((d) => d.open);
  const foco = cont.contains(document.activeElement) ? claveFoco(document.activeElement) : null;
  const y = window.scrollY;
  vacia(cont);
  pinta();
  if (cont.avisoCopia) cont.avisoCopia();
  cont.querySelectorAll('details').forEach((d, i) => { if (abiertos[i]) d.open = true; });
  if (window.scrollY !== y) window.scrollTo({ top: y, behavior: 'instant' });
  if (foco) ponFoco(foco);
}
/* Sólo sale cuando de verdad no llegan los datos en directo; se quita sola al volver (ver `compruebaDirecto`). */
function bandaCopia(sello) {
  const sinRed = sinInternet();
  return h('div', { class: 'aviso aviso-info u-mb-12', role: 'status' },
    h('span', null, (sinRed ? 'Parece que no tienes conexión.' : 'Ahora mismo no llegan los datos en directo.')
      + ' Te enseñamos los datos guardados' + sello + '; la página se actualizará sola.'),
    h('button', { type: 'button', class: 'boton-secundario aviso-boton', onclick: () => compruebaDirecto() }, 'Reintentar ahora'),
    sinRed ? null : enlaceDirecto());
}
/* La posición de «Atrás» se pone en cuanto hay contenido y una sola vez. Si la página aún era corta se
 * vuelve a intentar, pero en cuanto el lector se mueve por su cuenta ya no se le corrige. */
function restauraScroll(objetivo, ventana) {
  let pendiente = objetivo;
  let puesto = ventana.scrollY;
  return () => {
    if (pendiente === null) return;
    if (Math.abs(ventana.scrollY - puesto) > 2) { pendiente = null; return; }
    ventana.scrollTo({ top: pendiente, behavior: 'instant' });
    puesto = ventana.scrollY;
    if (Math.abs(puesto - pendiente) <= 2) pendiente = null;
  };
}
/* El catálogo sólo decide si «Primera - …» es una fase: se pide a la vez que la ficha y no la detiene.
 * Mientras no llega, la fase no se enseña; nunca se supone. */
function pideFases() { return FASES.size ? null : cargaCatalogo().catch(() => null); }
async function completaFases(fases, cont, token, pinta) {
  if (!fases) return;
  await fases;
  if (token === tokenRender && FASES.size) repinta(cont, pinta);
}
function anuncia(texto) {
  const zona = document.getElementById('anuncios');
  if (zona) zona.textContent = texto;
}
async function render() {
  const app = document.getElementById('app');
  if (!app) return;
  const ruta = parseHash();
  const token = ++tokenRender;
  if (!PORTAL && ruta.tipo === 'inicio') {
    const fed = ruta.params && ruta.params.get('fed');
    location.replace(PORTALES[fed] ? urlPortal(fed) : enBase('castilla-y-leon/'));
    return;
  }
  if (controlPeticiones) controlPeticiones.abort();
  controlPeticiones = new AbortController();
  if (typeof alDesmontarVista === 'function') { const fn = alDesmontarVista; alDesmontarVista = null; try { fn(); } catch { /* sin efecto */ } }
  MODO_INSTANTANEA = null;
  const otra = PORTAL ? null : rutaConPortal(ruta);
  if (otra) { location.replace(urlPortal(otra.fed, otra.ruta)); return; }
  const main = h('main', { id: 'contenido', class: 'pagina' });
  const activo = ruta.tipo === 'competicion' ? 'competiciones' : (ruta.tipo === 'campo' ? 'campos' : ruta.tipo);
  const cabecera = crearCabecera(activo, ruta.tipo === 'buscar' ? (ruta.params.get('q') || '') : '');
  const pie = crearPie();
  const anterior = document.getElementById('contenido');
  const restaurar = porRestaurar;
  porRestaurar = null;
  const conserva = restaurar === null && !irArriba && Boolean(anterior) && conservaPosicion(rutaPintada, ruta);
  irArriba = false;
  pintado = false;
  if (conserva) {
    anterior.setAttribute('aria-busy', 'true');
    anuncia('Cargando…');
  } else {
    app.replaceChildren(cabecera, main, pie);
    rutaPintada = ruta;
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (TITULOS[ruta.tipo]) ponTitulo(TITULOS[ruta.tipo] + ' — Fondo Popular');
  }
  /* Al cambiar de filtro se sigue viendo lo anterior hasta que la vista avisa de que ya hay algo que leer. */
  let enPantalla = !conserva;
  const restaura = restauraScroll(restaurar, window);
  /* Que se ven datos guardados se dice en cuanto se sabe, sin esperar a las peticiones que aún falten. */
  let banda = null;
  const avisoCopia = () => {
    if (token !== tokenRender || !MODO_INSTANTANEA) return;
    const sello = typeof MODO_INSTANTANEA === 'string' ? ' del ' + (fechaHora(MODO_INSTANTANEA) || MODO_INSTANTANEA) : '';
    if (banda && banda.sello === sello && banda.nodo.parentNode === main) return;
    if (banda) banda.nodo.remove();
    banda = { sello, nodo: bandaCopia(sello) };
    main.prepend(banda.nodo);
  };
  let anunciado = null;
  /* Lo que acompaña a la vista en cuanto tiene algo que leer; se repite al terminar por si ha cambiado. */
  const completa = () => {
    avisoCopia();
    const frescura = pie.querySelector('.pie-frescura');
    if (frescura && fechaHora(DATOS_EN)) frescura.textContent = 'Datos actualizados el ' + fechaHora(DATOS_EN) + '.';
    const resumen = main.querySelector('[data-anuncia]');
    const texto = resumen ? resumen.textContent : '';
    /* El progreso («Cargando partidos…») no se lee en cada día que llega. */
    if (texto !== anunciado && !texto.startsWith('Cargando')) { anunciado = texto; anuncia(texto); }
    restaura();
  };
  /* Al cambiar de vista el foco va al título, sin mover la página ni quitárselo a quien escribe. */
  let focoPuesto = false;
  const presentaVista = () => {
    if (focoPuesto) return;
    focoPuesto = true;
    const activo = document.activeElement;
    if (activo && /^(INPUT|SELECT|TEXTAREA)$/.test(activo.tagName || '') && main.contains && main.contains(activo)) return;
    const titulo = main.querySelector ? main.querySelector('h1') : null;
    const destino = titulo || main;
    if (destino.getAttribute('tabindex') !== '-1') destino.setAttribute('tabindex', '-1');
    if (typeof destino.focus === 'function') destino.focus({ preventScroll: true });
    const texto = ((titulo && titulo.textContent) || TITULOS[ruta.tipo] || '').trim();
    if (texto) anuncia(anunciado && anunciado !== texto ? texto + '. ' + anunciado : texto);
  };
  const muestra = () => {
    if (token !== tokenRender) return;
    if (!enPantalla) {
      enPantalla = true;
      const y = window.scrollY;
      const foco = claveFoco(document.activeElement);
      app.replaceChildren(cabecera, main, pie);
      rutaPintada = ruta;
      window.scrollTo({ top: y, behavior: 'instant' });
      ponFoco(foco);
    }
    completa();
    if (!conserva) presentaVista();
  };
  main.muestra = muestra;
  main.avisoCopia = avisoCopia;
  alMarcarCopia = avisoCopia;
  let despachadoBien = false;
  try {
    await despacha(ruta, main, token);
    despachadoBien = true;
  } catch (e) {
    if (token !== tokenRender) return;
    const d = describeError(e);
    const sinServidor = Boolean(e && (e.red || e.status >= 500));
    const copiaDel = sinServidor ? await fechaDeCopia() : '';
    if (token !== tokenRender) return;
    vacia(main);
    ponTitulo(d.titulo + ' — Fondo Popular');
    const recurso = { competicion: 'esta competición', partido: 'este partido' }[ruta.tipo] || 'esta página';
    main.appendChild(h('div', { class: 'pila' },
      h('h1', null, d.titulo),
      cajaError(e),
      copiaDel ? aviso('La copia de respaldo del ' + copiaDel + ' no incluye ' + recurso + '.', 'info') : null,
      enlace('/', { class: 'boton-secundario u-self-start' }, 'Volver al inicio')));
  }
  if (token !== tokenRender) return;
  if (despachadoBien) await colocaPublicidad(main, ruta, token);
  if (token !== tokenRender) return;
  muestra();
  pintado = true;
}
/* Patrocinio directo local: configuración estática, sin cookies ni scripts de terceros. */
let cachePatrocinios = null;
async function cargaPatrocinios() {
  if (cachePatrocinios) return cachePatrocinios;
  try {
    const r = await fetch(enBase('patrocinios.json'), { credentials: 'omit' });
    if (!r.ok) return null;
    const cfg = await r.json();
    if (!cfg || typeof cfg !== 'object') return null;
    cachePatrocinios = cfg;
    return cfg;
  } catch { return null; }
}
function patrocinioPara(cfg, espacio) {
  if (!cfg || cfg.activo !== true || !Array.isArray(cfg.campanas) || !PORTAL) return null;
  const hoy = diaMadrid();
  const validas = cfg.campanas.filter((c) => c && c.activa === true && c.espacio === espacio
    && (!c.fed || c.fed === 'todas' || c.fed === PORTAL.codigo)
    && (!c.vistas || (Array.isArray(c.vistas) && c.vistas.includes('inicio')))
    && (!c.desde || String(c.desde) <= hoy) && (!c.hasta || String(c.hasta) >= hoy));
  validas.sort((a, b) => (Number(b.prioridad) || 0) - (Number(a.prioridad) || 0) || String(a.id || '').localeCompare(String(b.id || '')));
  return validas[0] || null;
}
function nodoPatrocinio(campana, espacio) {
  const texto = campana.texto ? String(campana.texto) : '';
  const destino = typeof campana.destino === 'string' && /^https?:\/\//i.test(campana.destino) ? campana.destino : '';
  const imagen = campana.imagen ? enBase(String(campana.imagen).replace(/^\.\//, '')) : '';
  const imagenMovil = campana.imagenMovil ? enBase(String(campana.imagenMovil).replace(/^\.\//, '')) : '';
  const cuerpo = [
    h('span', { class: 'pub-etiqueta' }, 'Publicidad'),
    imagen
      ? (imagenMovil
        ? h('picture', null,
          h('source', { media: '(max-width: 700px)', srcset: imagenMovil }),
          h('img', { class: 'pub-imagen', src: imagen, alt: texto || 'Publicidad local', loading: 'lazy', decoding: 'async' }))
        : h('img', { class: 'pub-imagen', src: imagen, alt: texto || 'Publicidad local', loading: 'lazy', decoding: 'async' }))
      : null,
    texto ? h('span', { class: 'pub-texto' }, texto) : null,
  ];
  const contenido = destino
    ? h('a', { class: 'pub-enlace', href: destino, target: '_blank', rel: 'sponsored noopener noreferrer' }, ...cuerpo)
    : h('div', { class: 'pub-contenido' }, ...cuerpo);
  return h('aside', { class: 'publicidad publicidad-' + espacio, 'aria-label': 'Publicidad local' }, contenido);
}
async function colocaPublicidad(main, ruta, token) {
  if (!PORTAL || ruta.tipo !== 'inicio') return;
  const cfg = await cargaPatrocinios();
  if (!cfg || cfg.activo !== true || token !== tokenRender) return;
  const pila = main.querySelector ? main.querySelector('.pila') : null;
  if (!pila) return;
  const entre = patrocinioPara(cfg, 'inicio-entre-secciones');
  if (entre) {
    const ad = nodoPatrocinio(entre, 'inicio-entre-secciones');
    const cifras = pila.querySelector('.hueco-cifras');
    if (cifras && cifras.parentNode === pila) pila.insertBefore(ad, cifras);
    else pila.appendChild(ad);
  }
  const pie = patrocinioPara(cfg, 'pie-vista');
  if (pie) pila.appendChild(nodoPatrocinio(pie, 'pie-vista'));
  const lateral = patrocinioPara(cfg, 'lateral-escritorio');
  if (lateral) main.appendChild(nodoPatrocinio(lateral, 'lateral-escritorio'));
}
/* Una ficha exclusiva de otra federación se abre con su cabecera y sus guardados. */
function situaEnPortal(feds) {
  const lista = [...new Set([].concat(feds || []).filter((f) => PORTALES[f]))];
  if (!lista.length) return false;
  if (lista.length === 1 && lista[0] !== PORTAL?.codigo) {
    location.replace(urlPortal(lista[0], location.hash.replace(/^#/, '')));
    return true;
  }
  return false;
}
function navega(ruta) {
  const destino = '#' + ruta;
  if (location.hash === destino) render();
  else location.hash = destino;
}
function init() {
  aplicaTema();
  if (!PORTAL) {
    const inicial = parseHash();
    const fed = inicial.params && inicial.params.get('fed');
    if (inicial.tipo === 'inicio') {
      location.replace(inicial.params && PORTALES[fed] ? urlPortal(fed) : enBase('castilla-y-leon/'));
      return;
    }
  }
  document.body.appendChild(h('div', { id: 'anuncios', class: 'solo-lector', role: 'status', 'aria-live': 'polite' }));
  /* «Abrir», «Ver N grupos» y la navegación principal sí empiezan arriba. */
  document.addEventListener('click', (ev) => {
    if (ev.target.closest && ev.target.closest('a.enlace-ver, .cabecera a, .migas a')) irArriba = true;
  });
  const salto = document.querySelector('.saltar');
  if (salto) salto.addEventListener('click', (ev) => {
    ev.preventDefault();
    const m = document.getElementById('contenido');
    if (m) { m.setAttribute('tabindex', '-1'); m.focus(); }
  });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (history.state && history.state.fp) entrada = history.state.fp; else nuevaEntrada();
  window.addEventListener('popstate', cambiaDeEntrada);
  window.addEventListener('hashchange', render);
  /* Al recuperar el directo no se le quita de las manos un campo a quien está escribiendo. */
  const repintaEnDirecto = () => {
    const foco = document.activeElement;
    if (foco && /^(INPUT|SELECT|TEXTAREA)$/.test(foco.tagName)) setTimeout(repintaEnDirecto, 5000);
    else render();
  };
  alVolver = repintaEnDirecto;
  window.addEventListener('online', compruebaDirecto);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) compruebaDirecto(); });
  render();
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { tituloConRegion, urlWidget, codigoWidget, copiaTexto, abreDialogoWidget, botonWidget, urlIcs, enlaceIcs, ayudaIcs, esperaDeReintento, esperaDeRed, compruebaDirecto, bandaCopia, tablaOficial, apiGet, apiRaiz, conSignal, pideCalendario, enTandas, finDeLiga, sumaSabida, hechosDePlantilla, alcanceEstimacion, coberturaGrupo, estadoPartido, filtraCalendario, categoriaDe, parseHash, qs, normaliza, iniciales, pct, sumaDias, fechaCorta, fechaIsoCorta, diaMadrid, parseId, horaValida, numeroFinito, normalizaMatriz, normalizaTerna, reparteAnchos, claseAlturaBarra, claseCalorMatriz, prediccionMini, agruparCompeticiones, resumenEquipo, filtraResultadosBusqueda, esJugado, etiquetaTerritorioPartido, nombreBonito, recursoInstantanea, TIPOS_BUSQUEDA, plural, sinRepetidos, temporadaDe, filaVigente, traeFilaVigente, golesTexto, errorDeFechas, describeError, conservaPosicion, estadoBusqueda, fechaHora, empezado, cuandoJuega, jornadaDePronostico, jornadaPorFecha, mapaPredicciones, crucesPorJugar, participacion, enPropia, presentaNombres, situaPestanaActiva, cifrasCatalogo, cifrasDeResumen, claveFiltroAtajo, cargaCatalogoResumen, vistaInicioGeneral, vistaInicioPortal, rangoResultados, restauraScroll, vistaCalendario, repinta, nombreFederacion, filaHistorialMovil, goleadoresDe, agrupaCambios, claveMomento, rangosRapidos, nombreGrupo, indexaFases, limpiaSubtitulo, coincideGrupo, nivelDe, nivelCoincide, generoDe, diferenciaTexto, saneaGuardados, textoCategoria, etiquetaDivision, cuentaGrupos, avisosMarcador, formaCuadra, PORTALES, urlPortal, rutaConPortal, cuentaAtajo, catalogoDe, guardadosDe, TEXTO_RESOLUCION, FECHA_SUSPENSION_COVID, TEXTO_NO_DISPUTADO_COVID, TEXTO_CATEGORIA_SIN_RESULTADOS, esEdicionZagalin, esCategoriaSinResultadosGrupo, esCompeticionSuspendidaCovid, motivoSinResultado, textoMotivoSinResultado, esPartidoPendiente, esFechaIsoValida, normalizaSemana, semanaAnterior, semanaSiguiente, esFinDeSemana, esPendienteDesignacion, etiquetaRolArbitro, arbitrosDePartido, normalizaPartidoAgenda, estadoPartidoAgenda, agrupaAgendaPorDia, detectaSolapamientosCampo, campoEnPortal, filtraCamposMapa, claveUbicacionCampo, agrupaCamposPorUbicacion, mediaPorActa, rangoSemanaTexto, ultimaFechaFicha, listaResultados, vistaEquipo, vistaCompeticion, vistaArbitro, vistaCampo, vistaCampos, vistaGuardados, guardadosConFederacion, ESTADOS_VIGENTE, inscripcionesVigentes, estadoVigenteDe, inscripcionesDe, eligeInscripcion, equipoEfectivo, claveEquipoGuardado, sinEquiposRepetidos, actualizaEquiposVigentes, actualizaGuardadosVigentes, idABase36, idDeBase36, controlTraspaso, codificaTraspaso, extraeCodigoTraspaso, decodificaTraspaso, enlaceTraspaso, preparaImportacion, fusionaGuardados, limpiaParametroImporta, tarjetaEquipoGuardado };
}
