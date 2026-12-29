// Para el repositorio de Pages. Sólo GET a dos orígenes fijos, sin entorno privado.
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as pausa } from 'node:timers/promises';

const API = 'https://servidor.tail4263a0.ts.net/api/v1/publico/';
const ORIGEN = 'https://davidperezvelasco.github.io';
const PUBLICADA = ORIGEN + '/fondo-popular/instantanea/';
const DIA = 86_400_000;
const FED = ['castilla-leon', 'extremadura'];
const comunes = 'grupo_id grupo edicion federacion temporada visibility_state';
const cabecera = comunes + ' complete_through_matchday resultados_no_publicados? suspendida_covid?';
const partido = comunes + ' partido_id jornada fecha hora local visitante goles_local goles_visitante calidad_acta marcador_en_revision posible_resolucion? estado? motivo_sin_resultado? resultados_no_publicados? suspendida_covid? campo? campo_id? arbitro? arbitro_id?';
const destacado = comunes + ' partido_id jornada fecha hora local visitante goles_local goles_visitante calidad_acta marcador_en_revision posible_resolucion? motivo_sin_resultado? resultados_no_publicados? suspendida_covid? federacion_nombre local_id visitante_id campo estado campo_id? arbitro? arbitro_id?';
const pronostico = 'p_local p_empate p_visitante marcador_probable prob_marcador generado_en';
const esquemas = {
  catalogo: {
    temporadas: String, federaciones: 'codigo nombre',
    resumen: 'federaciones competiciones partidos con_resultado pct_resultado',
    grupos: cabecera + ' federacion_nombre categoria division modalidad genero ambito provincia nivel temporada_orden jornadas_previstas grupo_codigo partidos_conocidos partidos_con_resultado calculado_en equipos provincias tabla_oficial_estado?',
  },
  destacados: { proximos: destacado, ultimos: destacado },
  predicciones: {
    partidos: 'partido_id ' + pronostico,
    cruces: 'grupo_id jornada fecha local_id local local_club_id local_tiene_escudo visitante_id visitante visitante_club_id visitante_tiene_escudo ' + pronostico,
    pendientes: 'partido_id grupo_id jornada fecha aplazado',
  },
  simulacion: { filas: 'grupo_id equipo_id equipo equipo_corto posicion_esperada puntos_medios prob_posiciones p_campeon p_ascenso p_descenso jornadas_jugadas jornadas_conocidas? jornadas_previstas? modelo_version equipos simulaciones partidos_pendientes partidos_deducidos visibility_state calculado_en' },
  competicion: { tabla: 'posicion equipo jugados ganados empatados perdidos goles_favor goles_contra puntos sancion? ajuste? goles_reconstruidos? goles_ajustados?' },
  jornada: { partidos: partido },
  calendario: { partidos: partido },
  estadisticas: { resumen: 'partidos con_resultado goles local empate visitante con_cero actas actas_correctas', tramos: 'orden goles' },
};
const campos = {
  competicion: cabecera + ' jornada_actual origen jornada_oficial?', jornada: cabecera + ' jornada',
  calendario: 'hayMas', estadisticas: cabecera,
};
function exige(ok, motivo) {
  if (!ok) throw Error(motivo);
}
const id = n => Number.isSafeInteger(n) && n > 0;
const texto = v => typeof v === 'string' && v.trim().length > 0 && v.length <= 512;
// «campo?»: publicado sólo por versiones recientes de la API; las copias anteriores no lo llevan.
const claves = lista => lista.split(' ').map(k => k.replace('?', ''));
function fila(obj, permitidas, anidadas = []) {
  exige(obj && typeof obj === 'object' && !Array.isArray(obj), 'Objeto ausente');
  const nombres = [...claves(permitidas), ...anidadas];
  const opcional = k => permitidas.split(' ').includes(k + '?');
  exige(Object.keys(obj).every(k => nombres.includes(k)) && nombres.every(k => opcional(k) || Object.hasOwn(obj, k)), 'Campos distintos del contrato público');
  for (const k of claves(permitidas)) {
    if (!Object.hasOwn(obj, k)) continue;
    const v = obj[k];
    if (k === 'provincias') exige(Array.isArray(v) && v.every(texto), 'Provincias inválidas');
    else if (k === 'prob_posiciones') exige(Array.isArray(v) && v.every(Number.isFinite), 'Probabilidades inválidas');
    else if (k === 'resultados_no_publicados' || k === 'suspendida_covid') exige(typeof v === 'boolean', 'Marca booleana inválida');
    else if (k === 'motivo_sin_resultado') exige(v === null || ['suspendida_covid', 'categoria_sin_resultados'].includes(v), 'Motivo sin resultado inválido');
    else exige(v === null || typeof v === 'boolean' || Number.isFinite(v) || texto(v), 'Valor no publicable');
    if (k === 'federacion') exige(FED.includes(v), 'Federación no publicada');
    if (k === 'grupo_id' || k === 'partido_id') exige(id(v), 'Identificador inválido');
    if (k === 'visibility_state') exige(['completa', 'verificada_hasta_jornada', 'parcial_privada'].includes(v), 'Visibilidad inválida');
  }
  if ('goles_local' in obj) {
    exige([obj.goles_local, obj.goles_visitante].every(v => v === null || (Number.isInteger(v) && v >= 0))
      && typeof obj.marcador_en_revision === 'boolean' && ['boolean', 'undefined'].includes(typeof obj.posible_resolucion)
      && (!(obj.motivo_sin_resultado === 'suspendida_covid' || obj.motivo_sin_resultado === 'categoria_sin_resultados')
        || (obj.goles_local === null && obj.goles_visitante === null))
      && texto(obj.local) && texto(obj.visitante), 'Partido inválido');
  }
}

export function valida(sobre, recurso, ahora) {
  exige(sobre, 'Falta ' + recurso);
  exige(Object.hasOwn(esquemas, recurso) && sobre.api?.version === 'v1' && sobre.api.recurso === recurso, 'Recurso incorrecto');
  const d = sobre.datos;
  const esquema = esquemas[recurso];
  fila(d, campos[recurso] || 'generado_en', Object.keys(esquema));
  for (const [k, contrato] of Object.entries(esquema)) {
    if (k === 'resumen') fila(d[k], contrato);
    else {
      exige(Array.isArray(d[k]), 'Lista ausente');
      for (const x of d[k]) {
        if (contrato === String) exige(/^\d{4}-\d\d$/.test(x), 'Temporada inválida');
        else fila(x, contrato);
      }
    }
  }
  if (!campos[recurso]) {
    const edad = ahora - Date.parse(d.generado_en);
    exige(sobre.datosEn === d.generado_en && edad >= -300_000, 'Fecha de generación inválida');
  }
  // Se reconstruye el sobre para excluir metadatos de transporte y cualquier clave nueva.
  const limpio = { api: { version: 'v1', recurso }, datos: d, datosEn: d.generado_en ?? ahora.toISOString() };
  const contenido = JSON.stringify(limpio);
  exige(!/https?:|postgres(?:ql)?:|password|contraseñ|facylf_|@|[a-z]:\\|\/(?:srv|etc|home|var|users)\/|(?:^|\D)(?:127|10|192\.168|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|169\.254)\.\d+\.\d+|::1\b|fe80:/i.test(contenido), 'Contenido no publicable');
  return limpio;
}

async function descarga(url) {
  // A la API, una lectura cada segundo y medio; Pages es una CDN de ficheros.
  await pausa(url.startsWith(API) ? 1500 : 50);
  // La puerta sólo atiende al origen del front; `facylf-sonda` queda fuera del recuento de visitas.
  const headers = url.startsWith(API) ? { Origin: ORIGEN, 'User-Agent': 'facylf-sonda-respaldo' } : {};
  let r;
  for (let intento = 0; ; intento += 1) {
    r = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(45000) });
    if (![429, 502, 503, 504].includes(r.status) || intento === 2) break;
    await r.body?.cancel();
    await pausa(Math.min(60, Number(r.headers.get('retry-after')) || 10) * 1000);
  }
  if (r.status === 404) return null;
  exige(r.ok && r.headers.get('content-type')?.includes('application/json'), 'Respuesta no válida ' + r.status);
  const trozos = [];
  let bytes = 0;
  for await (const parte of r.body) {
    bytes += parte.length;
    exige(bytes <= 12 * 1024 * 1024, 'Respuesta demasiado grande');
    trozos.push(parte);
  }
  try { return JSON.parse(Buffer.concat(trozos).toString()); }
  catch { throw Error('JSON ilegible'); }
}

async function escribe(destino, archivos) {
  await mkdir(destino);
  for (const [nombre, objeto] of archivos) {
    const archivo = join(destino, nombre);
    await mkdir(dirname(archivo), { recursive: true });
    await writeFile(archivo, JSON.stringify(objeto), { flag: 'wx' });
  }
}

// Todo el lote queda en memoria hasta cerrar los contratos. El destino debe ser nuevo.
// La sustitución en Pages sólo la hace deploy-pages tras la subida del artefacto completo.
export async function prepara(destino, leer = descarga, ahora = new Date(), porFederacion = 40) {
  const fecha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(ahora);
  const archivos = new Map();
  async function toma(ruta, nombre = ruta) {
    const recurso = ruta.split('/')[0];
    const limpio = valida(await leer(API + ruta), recurso, ahora);
    archivos.set(nombre + '.json', limpio);
    return limpio.datos;
  }
  const anterior = (await leer(PUBLICADA + 'catalogo.json'))?.datos;
  exige(anterior?.grupos?.length, 'Sin copia publicada con la que comparar');
  const cat = await toma('catalogo');
  exige(Date.parse(cat.generado_en) >= Date.parse(anterior.generado_en)
    && anterior.temporadas.every(t => cat.temporadas.includes(t)), 'Retroceso del catálogo');
  const grupos = new Map(cat.grupos.map(g => [g.grupo_id, g]));
  exige(grupos.size === cat.grupos.length && cat.federaciones.length === 2, 'Catálogo incoherente');
  const sim = await toma('simulacion');
  // Las ligas estimables tienen calendario y tabla. Una copa puede no tener clasificación.
  const ligas = new Set(sim.filas.map(f => f.grupo_id));
  const elegidos = [];
  for (const fed of FED) {
    const lista = cat.grupos.filter(g => g.federacion === fed);
    exige(cat.federaciones.some(f => f.codigo === fed) &&
      lista.length >= anterior.grupos.filter(g => g.federacion === fed).length * 0.95, 'Pérdida de grupos');
    const actuales = lista.filter(g => g.temporada === cat.temporadas[0] && g.partidos_con_resultado > 0 &&
      ligas.has(g.grupo_id) && g.equipos > 0 && g.equipos <= 40 && g.partidos_conocidos <= 1000).sort((a, b) => a.grupo_id - b.grupo_id);
    exige(actuales.length >= porFederacion, 'Cobertura insuficiente');
    elegidos.push(...actuales.slice(0, porFederacion));
  }
  const contexto = (x, gid = x.grupo_id) => {
    const g = grupos.get(gid);
    exige(g && x.grupo_id === gid && (!('federacion' in x) || (x.federacion === g.federacion &&
      x.temporada === g.temporada && x.edicion === g.edicion && x.grupo === g.grupo)), 'Contexto cruzado');
  };
  const dest = await toma('destacados');
  const pred = await toma('predicciones');
  exige(pred.partidos.length && sim.filas.length && (dest.ultimos.length || dest.proximos.length), 'Resumen vacío');
  // El generador sólo reescribe un fichero cuando cambia: la edad se mide en el más reciente de los cuatro.
  exige(ahora - Math.max(...[cat, sim, dest, pred].map(d => Date.parse(d.generado_en))) <= 4 * DIA, 'Generación caducada');
  for (const [recurso, lista, nueva] of [['predicciones', 'partidos', pred], ['simulacion', 'filas', sim]]) {
    const previa = (await leer(PUBLICADA + recurso + '.json'))?.datos?.[lista]?.length ?? 0;
    exige(nueva[lista].length >= previa * 0.8, 'Pérdida de ' + recurso);
  }
  for (const x of [...dest.ultimos, ...dest.proximos, ...pred.cruces, ...pred.pendientes, ...sim.filas]) contexto(x);
  const cal = await toma('calendario/' + fecha + '/1', 'calendario/' + fecha);
  exige(typeof cal.hayMas === 'boolean' && cal.partidos.length <= 20, 'Calendario inválido');
  for (const p of cal.partidos) {
    contexto(p);
    exige(p.fecha === fecha, 'Día incorrecto');
  }
  for (const g of elegidos) {
    const gid = g.grupo_id;
    const c = await toma('competicion/' + gid);
    contexto(c, gid);
    exige(c.tabla.length && c.tabla.length <= 40 && id(c.jornada_actual) && c.jornada_actual <= 999, 'Tabla incompleta');
    const e = await toma('estadisticas/' + gid);
    contexto(e, gid);
    exige(e.resumen.con_resultado > 0 && e.resumen.partidos >= e.resumen.con_resultado, 'Resumen incompleto');
    const j = await toma('jornada/' + gid + '/' + c.jornada_actual);
    contexto(j, gid);
    exige(j.jornada === c.jornada_actual && j.partidos.length && j.partidos.length <= 100, 'Jornada incompleta');
    for (const p of j.partidos) {
      contexto(p, gid);
      exige(p.jornada === j.jornada, 'Partido de otra jornada');
    }
  }
  archivos.set('manifiesto.json', {
    api: { version: 'v1', recurso: 'manifiesto' }, datosEn: ahora.toISOString(),
    datos: { fecha, federaciones: FED, archivos: [...archivos.keys()].sort(), errores: 0 },
  });
  await escribe(destino, archivos);
  return archivos.size;
}

const PUBLICABLE = /^(?:catalogo|destacados|predicciones|simulacion|manifiesto|(?:competicion|estadisticas)\/\d+|jornada\/\d+\/\d+|calendario\/\d{4}-\d\d-\d\d)\.json$/;
// Sin renovar, una copia del repositorio más vieja que la publicada nunca la sustituye: se vuelve a subir la publicada.
export async function conserva(destino, repositorio, leer = descarga) {
  const propio = JSON.parse(await readFile(join(repositorio, 'manifiesto.json'), 'utf8').catch(() => 'null'));
  const publicado = await leer(PUBLICADA + 'manifiesto.json');
  exige(propio || publicado, 'No hay ninguna copia que subir');
  if (propio && !(Date.parse(publicado?.datosEn) > Date.parse(propio.datosEn))) {
    await cp(repositorio, destino, { recursive: true, errorOnExist: true, force: false });
    return 'copia del repositorio';
  }
  const archivos = new Map([['manifiesto.json', publicado]]);
  const listados = publicado.datos.archivos;
  exige(Array.isArray(listados) && listados.length > 0 && listados.length <= 1000 && listados.every(n => PUBLICABLE.test(n)), 'Manifiesto publicado inválido');
  for (const nombre of new Set(['catalogo.json', 'destacados.json', 'predicciones.json', 'simulacion.json', ...listados])) {
    const sobre = await leer(PUBLICADA + nombre);
    exige(sobre?.datos, 'Falta en la copia publicada: ' + nombre);
    archivos.set(nombre, sobre);
  }
  await escribe(destino, archivos);
  return 'copia ya publicada, más reciente que la del repositorio';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const destino = '_site/instantanea';
  if (process.env.RENOVAR === 'si') console.log(await prepara(destino), 'archivos validados');
  else console.log('Sin renovar:', await conserva(destino, 'instantanea'));
}
