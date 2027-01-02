// Conexión de la página con la hoja privada. Sin enlace personal no hay datos: la página pública está vacía.
// Guarda primero en el dispositivo y envía después: se puede anotar sin cobertura.
{
const G = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, P = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
let nuevo = null, quieto = ''; // quieto: aviso que queda cuando no hay nada pendiente
const m = location.hash.match(/^#enlace=(.+)$/);
if (m) { const [u, k] = decodeURIComponent(m[1]).split('|'); if (/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) && k) { nuevo = { u, k }; localStorage.removeItem('insp-cache'); if (!P('insp-enlace', nuevo)) quieto = 'No queda sitio en este navegador para guardar el enlace personal: al cerrar habrá que abrirlo de nuevo.'; } else window.inspEstado = 'Ese enlace personal no es válido o está incompleto.'; history.replaceState(null, '', location.pathname); }
const E = nuevo || G('insp-enlace'), COLS = ['piezas', 'ideas', 'radar', 'tableros', 'ajustes', 'textos', 'versiones', 'canales', 'porver', 'grupo'];
let S = G('insp-cache') || {}, cola = G('insp-cola') || [], oyen = [], visto = !!G('insp-cache'), fresco = false, enviando = false, ult = 0, envios = 0;
COLS.forEach(c => S[c] = S[c] || {}); S.lotes = {};
const copia = x => JSON.parse(JSON.stringify(x)), estado = t => { window.inspEstado = t; dispatchEvent(new CustomEvent('insp-estado', { detail: t })); };
async function pide(q) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 150000);
  try { const r = await fetch(E.u, { method: 'POST', body: JSON.stringify({ k: E.k, ...q }), signal: c.signal }), j = await r.json(); if (!j.ok) throw Object.assign(new Error(j.error), { propio: true }); return j.r; } finally { clearTimeout(t); }
}
const foto = c => ({ docs: Object.entries(S[c]).map(([id, d]) => ({ id, exists: true, data: () => copia(d) })), metadata: { fromCache: !fresco } });
const uno = (c, i) => ({ id: i, exists: !!S[c][i], data: () => S[c][i] && copia(S[c][i]), metadata: { fromCache: !fresco } });
const avisa = c => oyen.filter(o => o.c === c).forEach(o => o.i ? o.f(uno(c, o.i)) : o.f(foto(c)));
const cuenta = () => estado(cola.length ? (navigator.onLine ? 'Guardando ' + cola.length + (cola.length > 1 ? ' cambios…' : ' cambio…') : cola.length + ' sin enviar: se guardarán al recuperar la conexión') : quieto);
function cambia(c, i, d) {
  if (d === null) delete S[c][i]; else S[c][i] = copia(d);
  cola = cola.filter(x => !(x.h === c && x.id === i && !x.va)); cola.push({ h: c, id: i, d: d === null ? null : copia(d) });
  if (!P('insp-cola', cola)) throw new Error('sin espacio en el dispositivo'); P('insp-cache', S); setTimeout(() => avisa(c)); envia();
}
function cambiaVarios(c, o) { for (const i in o) { S[c][i] = copia(o[i]); cola.push({ h: c, id: i, d: copia(o[i]) }); } if (!P('insp-cola', cola)) throw new Error('sin espacio en el dispositivo'); P('insp-cache', S); setTimeout(() => avisa(c)); envia(); }
async function envia() {
  cuenta(); if (enviando || !cola.length) return; enviando = true; const l = cola.slice(0, 20); l.forEach(x => x.va = 1);
  try { await pide({ op: 'lote', c: l.map(({ va, ...x }) => x) }); cola = cola.filter(x => !l.includes(x)); envios++; P('insp-cola', cola); enviando = false; cuenta(); if (cola.length) envia(); }
  catch (e) { l.forEach(x => delete x.va); enviando = false; estado(e.message === 'clave' ? 'La clave ya no es válida: abra de nuevo su enlace personal.' : e.propio && e.message !== 'ocupado' ? 'La hoja ha rechazado un cambio: ' + e.message : cola.length + (cola.length > 1 ? ' cambios sin enviar' : ' cambio sin enviar') + '. Se reintentará.'); if (e.message !== 'clave') setTimeout(envia, 20000); }
}
// Se lee aunque haya cambios sin enviar (si no, un cambio atascado deja la colección vacía): los pendientes se aplican encima de lo leído.
// Si durante la lectura ha terminado un envío, lo leído puede ser anterior a él: se vuelve a leer.
async function trae(otra) {
  if (!otra && Date.now() - ult < 4000) return; ult = Date.now(); const n = envios;
  try { const r = await pide({ op: 'todo' }); if (n !== envios && fresco) return trae(true); COLS.forEach(c => S[c] = r[c] || {}); cola.forEach(x => { if (S[x.h]) { if (x.d === null) delete S[x.h][x.id]; else S[x.h][x.id] = copia(x.d); } }); fresco = visto = true; P('insp-cache', S); if (!cola.length) estado(quieto); ['lotes', ...COLS].forEach(avisa); if (n !== envios) trae(true); }
  catch (e) { estado(e.message === 'clave' ? 'La clave ya no es válida: abra de nuevo su enlace personal.' : visto ? 'Sin conexión con la hoja: se muestra la última copia de este dispositivo.' : 'No se puede leer la hoja. ' + (e.propio ? e.message : 'Compruebe la conexión.')); }
}
const db = {
  varios: async (c, o) => cambiaVarios(c, o),
  doc: r => { const [c, i] = r.split('/'); return { get: async () => uno(c, i), set: async d => cambia(c, i, d), update: async d => cambia(c, i, { ...S[c][i], ...d }), delete: async () => cambia(c, i, null), onSnapshot: f => { oyen.push({ c, i, f }); setTimeout(() => f(uno(c, i))); } }; },
  collection: c => ({ onSnapshot: f => { oyen.push({ c, f }); if (visto) setTimeout(() => f(foto(c))); } })
};
const b64 = b => new Promise((s, n) => { const l = new FileReader(); l.onload = () => s(l.result.split(',')[1]); l.onerror = n; l.readAsDataURL(b); });
const fotos = {};
const assets = { upload: async b => { const id = 'f' + Date.now().toString(36), t = await b64(b); await pide({ op: 'foto', id, b: t }); fotos[id] = 'data:image/jpeg;base64,' + t; return { id }; } };
window.ponFoto = async (img, id) => { try { if (!fotos[id]) fotos[id] = pide({ op: 'foto', id }).then(t => t ? 'data:image/jpeg;base64,' + t : ''); const s = await fotos[id]; if (s) img.src = s; else img.alt = 'Foto no disponible'; } catch { delete fotos[id]; img.alt = 'Foto no disponible sin conexión'; } };
const downloads = { save: async ({ filename, data }) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };
const R = window.SpeechRecognition || window.webkitSpeechRecognition;
const dictation = R && (() => { let r = null, fin = () => { }, est = () => { }; return { start: () => new Promise((s, n) => { r = new R(); r.lang = 'es-ES'; r.continuous = true; r.onstart = () => { est({ state: 'listening' }); s(); }; r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) fin({ text: e.results[i][0].transcript }); }; r.onerror = e => n({ code: e.error === 'not-allowed' ? 'not_granted' : 'dismissed' }); r.onend = () => est({ state: 'idle' }); r.start(); }), stop: async () => r && r.stop(), onFinal: f => fin = f, onState: f => est = f }; })();
window.pideIA = (t, b) => E ? pide({ op: 'ia', t, b }).then(r => r.t) : Promise.reject(new Error('sin enlace'));
window.claude = { use: async n => E ? ({ db, assets, downloads, dictation })[n] || null : null };
if (E) { trae(); envia(); addEventListener('online', () => { envia(); trae(); }); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ult > 60000) trae(); }); setInterval(() => { if (!document.hidden && Date.now() - ult > 300000) trae(); }, 60000); }
}
// Con la página ya abierta, el enlace personal solo cambia lo que va tras #: se recarga para recogerlo. Otra ventana sin conectar se recarga al conectarse una.
addEventListener('hashchange',()=>{if(location.hash.startsWith('#enlace='))location.reload()});
addEventListener('storage',e=>{if(e.key=='insp-enlace'&&!e.oldValue&&e.newValue)location.reload()});
