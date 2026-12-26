// Radar mundial de «Inspiración». Se ejecuta en GitHub Actions, sin claves ni IA.
// Fuentes: Wikidata (aniversarios), Wikimedia (artículos más leídos) y Google Trends (búsquedas por país).
const fs = require('fs'), path = require('path');
const N = require('../nucleo.js');
const UA = { 'User-Agent': 'inspiracion-radar/1.0 (https://github.com/salvagzpr)' };
const DIAS = 120, hoy = new Date(process.env.HOY || Date.now()), iso = d => d.toISOString().slice(0, 10), mas = (d, n) => new Date(+d + n * 864e5);
const espera = ms => new Promise(r => setTimeout(r, ms)), avisos = [];
const T0 = Date.now(), TOPE = 14 * 60e3; // pasado este tiempo no se piden más datos y se publica lo que haya
async function pide(url, op = {}, tipo = 'json') {
  for (let i = 0; i < 3; i++) {
    if (Date.now() - T0 > TOPE) throw new Error('sin tiempo');
    try {
      const r = await fetch(url, { ...op, headers: { ...UA, ...(op.headers || {}) }, signal: AbortSignal.timeout(45000) });
      if (r.ok) return await r[tipo](); if (r.status === 404) throw new Error('404'); throw new Error('HTTP ' + r.status);
    } catch (e) { if (i === 1 && /timeout|aborted/i.test(e.message) || i === 2 || e.message === '404') throw e; await espera(4000 * (i + 1)); }
  }
}
const intenta = async (n, f, alt) => { try { return await f(); } catch (e) { avisos.push(n + ': ' + e.message); return alt; } };

/* ---- 1. Aniversarios ---- */
const PERSONA = [50, 100, 150, 200, 250, 300, 400, 500], OBRA = [25, 30, 40, 50, 60, 75, 100, 150, 200];
const OFICIOS = 'wd:Q36180 wd:Q49757 wd:Q6625963 wd:Q214917 wd:Q36834 wd:Q177220 wd:Q639669 wd:Q2526255 wd:Q33999 wd:Q1028181 wd:Q4964182 wd:Q1930187 wd:Q245068'.replace(/ /g, ' ');
const CLASES = 'wd:Q11424 wd:Q7725634 wd:Q47461344 wd:Q482994 wd:Q5398426 wd:Q134556 wd:Q7366 wd:Q8261 wd:Q24862 wd:Q202866';
async function sparql(q) { const r = await pide('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } }); await espera(1200); return r.results.bindings; }
async function aniversarios() {
  const s = [], fin = mas(hoy, DIAS), menos = (d, a) => { const x = new Date(d); x.setUTCFullYear(x.getUTCFullYear() - a); return iso(x); };
  const consulta = (prop, a, filtro, minimo) => `SELECT ?i ?iLabel ?iDescription ?f ?n WHERE {
  hint:Query hint:optimizer "None" .
  ?v wikibase:timeValue ?f . hint:Prior hint:rangeSafe true .
  FILTER(?f >= "${menos(hoy, a)}T00:00:00Z"^^xsd:dateTime && ?f <= "${menos(fin, a)}T00:00:00Z"^^xsd:dateTime)
  ?v wikibase:timePrecision 11 . ?s psv:${prop} ?v . ?i p:${prop} ?s .
  ?i wikibase:sitelinks ?n . FILTER(?n >= ${minimo}) ${filtro}
  FILTER NOT EXISTS { ?i wdt:${prop} ?antes . FILTER(?antes < "${menos(hoy, a)}T00:00:00Z"^^xsd:dateTime) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "es,en,pt,fr". } } ORDER BY DESC(?n) LIMIT 25`;
  const lee = (b, a, que) => [...b].sort((x, y) => x.f.value.localeCompare(y.f.value)).forEach(x => { const f = x.f.value.slice(0, 10), d = new Date(f + 'T00:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + a); const q = x.i.value.split('/').pop(); if (/^Q\d+$/.test(x.iLabel.value) || s.some(y => y.q === q && y.que === que)) return; s.push({ q, t: x.iLabel.value, des: x.iDescription?.value || '', a, que, d: iso(d), n: +x.n.value }); });
  for (const a of PERSONA) for (const [p, que] of [['P569', 'nacimiento'], ['P570', 'muerte']]) if (!(p === 'P569' && a === 50)) lee(await intenta(`Wikidata ${que} ${a}`, () => sparql(consulta(p, a, `FILTER EXISTS { VALUES ?o { ${OFICIOS} } ?i wdt:P106 ?o }`, 45)), []), a, que);
  for (const a of OBRA) lee(await intenta(`Wikidata obra ${a}`, () => sparql(consulta('P577', a, `FILTER EXISTS { VALUES ?c { ${CLASES} } ?i wdt:P31 ?c }`, 25)), []), a, 'estreno o publicación');
  return s;
}

// Ni contenido sexual, ni sucesos, ni páginas técnicas de Wikipedia.
const FUERA = /porno|xnxx|xvideos|\bxxx\b|sexual|wikimedia|desambiguaci|asesin|homicid|murder|killer|violad|secuestr|suicid|caso polic|fallecidos en|deaths in|^anexo:/i;
/* ---- 2. Lo más leído en Wikipedia ---- */
const IDI = { en: 'inglés', es: 'español', pt: 'portugués', fr: 'francés', de: 'alemán', it: 'italiano' };
async function leido() {
  const m = new Map();
  for (const l of Object.keys(IDI)) {
    const v = {};
    for (let i = 2; i < 9; i++) { const [a, me, d] = iso(mas(hoy, -i)).split('-'); const r = await intenta(`Wikipedia ${l} ${a}-${me}-${d}`, () => pide(`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${l}.wikipedia/all-access/${a}/${me}/${d}`), null); r?.items[0].articles.slice(0, 80).forEach(x => { if (!/:|^(Main_Page|-|Wikipedia)$/.test(x.article)) v[x.article] = (v[x.article] || 0) + x.views; }); }
    const top = Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 45);
    if (!top.length) continue;
    const r = await intenta(`Wikipedia títulos ${l}`, () => pide(`https://${l}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=pageprops|description&ppprop=wikibase_item&titles=` + encodeURIComponent(top.map(x => x[0]).join('|'))), null);
    const de = {}; r?.query.redirects?.forEach(x => de[x.from] = x.to); const pg = {}; r?.query.pages?.forEach(p => pg[p.title] = p);
    top.forEach(([t, n], i) => { const ti = t.replace(/_/g, ' '), p = pg[de[ti] || ti], q = p?.pageprops?.wikibase_item; if (!q) return; const o = m.get(q) || { q, t: p.title, l0: l, des: p.description || '', en: {} }; o.en[l] = { n, puesto: i + 1, t: p.title }; m.set(q, o); });
  }
  const s = [...m.values()].map(o => ({ ...o, k: Object.keys(o.en).length, pts: Object.values(o.en).reduce((a, x) => a + 1 / Math.sqrt(x.puesto), 0) }));
  const nombra = async l => { for (let i = 0; i < l.length; i += 50) { const r = await intenta('Wikidata nombres', () => pide('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels|descriptions&languages=es|en&ids=' + l.slice(i, i + 50).map(o => o.q).join('|')), null); l.forEach(o => { const e = r?.entities?.[o.q]; if (e) { o.t = e.labels?.es?.value || e.labels?.en?.value || o.t; o.des = e.descriptions?.es?.value || o.des; } }); } return l.filter(o => !FUERA.test(o.t + ' | ' + o.des)); };
  const es = [...s.filter(o => o.k >= 2).sort((a, b) => b.k - a.k || b.pts - a.pts).slice(0, 32), ...Object.keys(IDI).flatMap(l => s.filter(o => o.k === 1 && o.en[l]).sort((a, b) => b.pts - a.pts).slice(0, 7))];
  return nombra(es);
}

/* ---- 3. Búsquedas en alza ---- */
const PAIS = { ES: 'España', US: 'Estados Unidos', GB: 'Reino Unido', BR: 'Brasil', PT: 'Portugal', FR: 'Francia', DE: 'Alemania', IT: 'Italia', MX: 'México', AR: 'Argentina' };
const ent = s => (s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
async function busquedas() {
  const s = {};
  for (const g of Object.keys(PAIS)) { const x = await intenta('Google Trends ' + g, () => pide('https://trends.google.com/trending/rss?geo=' + g, {}, 'text'), ''); const e = (t, n) => ent((t.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')) || [])[1]); s[g] = (x.match(/<item>[\s\S]*?<\/item>/g) || []).map(i => ({ t: e(i, 'title'), n: e(i, 'ht:approx_traffic'), noti: e(i, 'ht:news_item_title'), u: e(i, 'ht:news_item_url') })).sort((a, b) => parseInt(b.n.replace(/\D/g, '')) - parseInt(a.n.replace(/\D/g, ''))).slice(0, 8); await espera(800); }
  return s;
}

/* ---- 4. Redes sociales ---- */
// TikTok: solo lo que Creative Center enseña sin iniciar sesión (las tres primeras etiquetas de cada país).
const { spawn } = require('child_process');
// Abre una página en Chrome y devuelve su texto cuando aparece lo esperado, o lo que haya a los 25 segundos.
async function texto(url, espera_) {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'radar-')), ch = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--lang=en-US', '--window-size=1280,2000', '--remote-debugging-port=0', '--user-data-dir=' + dir, url], { stdio: 'ignore' });
  let ws, t = ''; ch.on('error', () => { });
  try {
    for (let i = 0; i < 20 && !ws; i++) { await espera(500); try { const p = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0], l = await (await fetch(`http://127.0.0.1:${p}/json`)).json(), q = l.find(x => x.type === 'page' && x.url.startsWith('https')); if (q) { ws = new WebSocket(q.webSocketDebuggerUrl); await new Promise((s, n) => { ws.onopen = s; ws.onerror = n; }); } } catch { ws = null; } }
    if (!ws) throw new Error('el navegador no ha arrancado');
    for (let i = 1; i <= 25 && !espera_.test(t); i++) { await espera(1000); t = await new Promise(s => { const f = setTimeout(() => s(t), 5000); ws.onmessage = m => { const r = JSON.parse(m.data); if (r.id === i) { clearTimeout(f); s(String(r.result?.result?.value || '')); } }; ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: 'document.body ? document.body.innerText : ""', returnByValue: true } })); }); }
    return t.replace(/[ \t\u00a0]*\n\s*/g, '\n');
  } finally { try { ws?.close(); } catch { } ch.kill('SIGKILL'); await espera(300); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { } }
}
async function tiktok() {
  const s = {}; let v = '';
  for (const g of ['ES', 'US', 'GB', 'BR', 'FR', 'DE', 'IT', 'MX']) s[g] = await intenta('TikTok ' + g, async () => {
    if (Date.now() - T0 > TOPE) throw new Error('sin tiempo');
    const t = await texto(`https://ads.tiktok.com/creative/creativeCenter/trends/hashtag?region=${g}&period=7`, /\nViews/);
    const l = [...t.matchAll(/#\s*([\p{L}\p{N}_]+)\n([\s\S]{0,160}?)([\d.]+[KMB]?)\nPosts\n([\d.]+[KMB]?)\nViews/gu)].map(m => ({ t: m[1], n: m[3], v: m[4] })).filter((x, i, a) => a.findIndex(y => y.t === x.t) === i && !FUERA.test(x.t)).slice(0, 5);
    if (!l.length) throw new Error('sin etiquetas. La página dice: ' + (t.replace(/\s+/g, ' ').slice(0, 120) || 'nada')); return l;
  }, []);
  // Si todos los países salen iguales, la página no ha aplicado el filtro: no se presenta como dato por país.
  const c = Object.entries(s).filter(x => x[1].length); if (c.length > 2 && new Set(c.map(x => x[1].map(y => y.t).join())).size === 1) { avisos.push('TikTok: misma lista en todos los países, se deja solo la primera'); return { [c[0][0]]: c[0][1] }; }
  return s;
}
// Instagram y TikTok vistos por la prensa: titulares de Google News de los últimos siete días.
const PRENSA = { ES: ['es', 'ES:es', '(TikTok OR Instagram) (viral OR tendencia OR meme)'], MX: ['es-419', 'MX:es-419', '(TikTok OR Instagram) (viral OR tendencia OR meme)'], US: ['en-US', 'US:en', '(TikTok OR Instagram) (trend OR meme)'], GB: ['en-GB', 'GB:en', '(TikTok OR Instagram) (trend OR meme)'], BR: ['pt-BR', 'BR:pt-419', '(TikTok OR Instagram) (trend OR meme OR viraliza)'], FR: ['fr', 'FR:fr', '(TikTok OR Instagram) (tendance OR mème)'], DE: ['de', 'DE:de', '(TikTok OR Instagram) (Trend OR Meme)'], IT: ['it', 'IT:it', '(TikTok OR Instagram) (tendenza OR meme OR virale)'] };
async function redes() {
  const s = {};
  for (const [g, [hl, ce, q]] of Object.entries(PRENSA)) { const x = await intenta('Google News ' + g, () => pide(`https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:7d')}&hl=${hl}&gl=${g}&ceid=${ce}`, {}, 'text'), ''); s[g] = (x.match(/<item>[\s\S]*?<\/item>/g) || []).map(i => { const e = n => ent((i.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')) || [])[1]); return { t: e('title'), u: e('link') }; }).filter(o => o.t && !FUERA.test(o.t) && !/muert|muere|fallec|dead|death|killed|morre|morto|décès|tué|\btot\b|gestorben|polic|arrest|detenid/i.test(o.t)).slice(0, 7); await espera(800); }
  return s;
}

/* ---- 5. Temas ---- */
/* El cruce con los textos propios lo hace la aplicación en el dispositivo: aquí no hay nada personal. */
const temas = o => N.temasDe(o.t + ' ' + o.des);

/* ---- 6. Informe ---- */
const md = s => String(s || '').replace(/[\r\n]+/g, ' ').replace(/[{}]/g, '').replace(/([\\`*_[\]<>|#@])/g, '\\$1'), web = u => /^https?:\/\/[^\s()<>]+$/.test(u || '') ? u : '', dia = s => new Date(s + 'T12:00:00Z').toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
(async () => {
  const previo = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'ultimo.json'))); } catch { return null; } })();
  const antes = new Set((previo?.aniversarios || []).map(o => o.q + o.que));
  const paso = async (n, f) => { const t = Date.now(), r = await f(); console.log(n, Math.round((Date.now() - t) / 1000) + ' s'); return r; };
  const bu = await paso('búsquedas', busquedas), ti = await paso('tiktok', tiktok), re = await paso('prensa', redes), le = await paso('leído', leido); let an = await paso('aniversarios', aniversarios);
  an = an.map(o => { return { ...o, temas: temas(o), nuevo: !!previo && !antes.has(o.q + o.que), pts: o.n + (o.a % 100 === 0 ? 50 : o.a === 50 ? 25 : 0) + (/españ|andalu|sevill|brasil|portugu/i.test(o.des) ? 25 : 0) }; });
  const mejores = [...an].sort((a, b) => b.pts - a.pts).slice(0, 45).sort((a, b) => a.d.localeCompare(b.d));
  if (!an.length && !le.length && !Object.values(bu).some(x => x.length)) { console.error(avisos.join('\n')); process.exit(1); }
  const f = iso(hoy), L = [];
  L.push(`# Radar mundial, ${dia(f)}`, '', `Generado sin IA a partir de fuentes públicas. Es materia prima: la lista no juzga si un tema le conviene. Los datos de Wikidata los edita la comunidad: compruebe la fecha antes de publicar.`, '');
  L.push(`## Aniversarios de los próximos ${DIAS} días`, '', '| Fecha | Años | Qué | Temas |', '|---|---|---|---|', ...mejores.map(o => `| ${dia(o.d)}${o.nuevo ? ' (nuevo)' : ''} | ${o.a} | [${md(o.t)}](https://www.wikidata.org/wiki/${o.q}): ${o.que}. ${md(o.des)} | ${o.temas.join(', ')} |`), '');
  L.push('## TikTok: etiquetas en alza', '', 'Las que TikTok muestra sin iniciar sesión, últimos siete días.', '', ...Object.entries(ti).filter(x => x[1].length).map(([g, l]) => `- **${PAIS[g]}:** ${l.map(x => '\\#' + md(x.t) + ' (' + x.v + ' visualizaciones)').join(', ')}.`), '');
  L.push('## Lo que la prensa cuenta de TikTok e Instagram', '', ...Object.entries(re).filter(x => x[1].length).flatMap(([g, l]) => [`**${PAIS[g]}**`, '', ...l.map(x => web(x.u) ? `- [${md(x.t)}](${web(x.u)})` : '- ' + md(x.t)), '']));
  L.push('## De qué se habla en varios idiomas a la vez', '', 'Artículos entre los más leídos de Wikipedia durante la última semana disponible.', '', ...le.filter(o => o.k > 1).map(o => `- **${md(o.t)}**${o.des ? ', ' + md(o.des) : ''}. En ${Object.keys(o.en).map(l => IDI[l]).join(', ')}.`), '');
  L.push('## Solo en un idioma', '', ...Object.keys(IDI).map(l => `- **${IDI[l][0].toUpperCase() + IDI[l].slice(1)}:** ${le.filter(o => o.k === 1 && o.en[l]).map(o => md(o.t)).join('; ') || 'sin datos'}.`), '');
  L.push('## Búsquedas en alza por país', '', 'Google Trends en el momento del repaso. Caducan en horas o días.', '', ...Object.keys(PAIS).map(g => `- **${PAIS[g]}:** ${bu[g].map(x => (web(x.u) ? `[${md(x.t)}](${web(x.u)})` : md(x.t)) + (x.n ? ` (${md(x.n)})` : '')).join('; ') || 'sin datos'}.`), '');
  if (avisos.length) L.push('## Fuentes que han fallado', '', ...avisos.map(a => '- ' + md(a)), '');
  const inf = L.join('\n'); fs.mkdirSync(path.join(__dirname, 'historial'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'ULTIMO.md'), inf); fs.writeFileSync(path.join(__dirname, 'historial', f + '.md'), inf);
  fs.writeFileSync(path.join(__dirname, 'ultimo.json'), JSON.stringify({ fecha: f, aniversarios: an, leido: le, busquedas: bu, tiktok: ti, redes: re, avisos }, null, 1));
  const prox = [...mejores].sort((a, b) => b.pts - a.pts).slice(0, 8).sort((a, b) => a.d.localeCompare(b.d));
  fs.writeFileSync(path.join(__dirname, 'aviso.md'), ['Aniversarios que mirar primero:', '', ...prox.map(o => `- ${dia(o.d)}: ${o.a} años, ${md(o.t)} (${o.que})`), '', 'En varios idiomas a la vez: ' + (le.filter(o => o.k > 1).slice(0, 8).map(o => md(o.t)).join('; ') || 'sin datos') + '.', '', 'TikTok: ' + (Object.entries(ti).filter(x => x[1].length).map(([g, l]) => PAIS[g] + ' ' + l.slice(0, 3).map(x => '\\#' + md(x.t)).join(' ')).join('; ') || 'sin datos') + '.', '', '[Informe completo](https://github.com/salvagzpr/inspiracion-app/blob/main/radar/ULTIMO.md)'].join('\n'));
  console.log(`aniversarios ${an.length}, leídos ${le.length}, países ${Object.values(bu).filter(x => x.length).length}, fallos ${avisos.length}`); if (avisos.length) console.log(avisos.join('\n'));
})();
