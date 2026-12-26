// Núcleo de «Inspiración»: temas y afinidad entre textos. Sin pantalla ni red, para poder probarlo con Node.
(function (raiz) {
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const VACIAS = new Set(('a al algo ahi alli ante asi aun aunque bien cada casi como con cual cuando cuanto de del desde donde dos e el ella ellas ellos en entre era eran eres es esa ese eso esos esta estan estar estas este esto estos estoy fue ha hace hacia han has hasta hay he hoy la las le les lo los mas me mi mis mucho muy na nada ni no nos o os otra otro pa para pero po poco por porque pues que quien se sea ser si sido sin sobre solo son soy su sus tal tambien tan tanto te tener tengo ti tiene tienen tienes toda todas todo todos tu tus un una uno unos va vale van ver vez voy y ya yo usted ustedes dice dijo decir dicen aqui ahora entonces luego illo miarma coge coger cosa cosas puede poder hacer hecho sabe tres the of and to in is that i').split(' '));
  function raizDe(p) {
    let w = p;
    for (const s of ['aciones', 'amiento', 'imiento', 'acion', 'mente', 'iendo', 'ando', 'ados', 'adas', 'idos', 'idas', 'ado', 'ada', 'ido', 'ida', 'itos', 'itas', 'ito', 'ita', 'ar', 'er', 'ir'])
      if (w.endsWith(s) && w.length - s.length >= 4) { w = w.slice(0, -s.length); break; }
    if (w.length > 4) w = w.replace(/(es|as|os|s)$/, '');
    if (w.length > 3) w = w.replace(/[aeo]$/, '');
    return w;
  }
  const palabras = s => (norm(s).match(/[a-zñ0-9]+/g) || []);
  const raices = s => [...new Set(palabras(s).filter(w => w.length > 2 && !VACIAS.has(w)).map(raizDe))];
  // Cada tema es una lista de comienzos de palabra, ya sin tildes. «=» obliga a coincidencia exacta.
  const TEMAS = {
    'Amor': 'amor =amar =ama =amo =amaba =amado =amada amant enamor corazon beso besar =querer novi pareja carino abrazo desamor romant',
    'Deseo y cuerpo': 'deseo pasion follar folla polla =cono sexo orgasm seduc piel desnud culo teta porno cachond paja =pene',
    'Muerte': 'muert morir morirse muere murio muri tumba entierr enterra cementerio cadaver luto funeral difunt lecho callad',
    'Tiempo y memoria': 'tiempo pasado futuro recuerd memori olvid reloj presente antigu =hora =horas nostalg infancia =ayer eterno domingo tarde viej',
    'Miedo y angustia': 'miedo angusti panico terror =susto pesadill agobi vertigo ansied temor asust',
    'Tristeza': 'triste lagrima llor pena soledad =solo suspir melancol dolor sufri',
    'Alegría y fiesta': 'alegr fiesta risa reir carnaval feliz humor diverti bail feria cerveza =bar borrach cubata',
    'Libertad y camino': 'libertad libre camin escap viaj volar =alas rumbo huir carretera =irse avion =fuga perdid',
    'Identidad': 'identidad espejo mascar disfraz =yo superhomb quien personalid concienci indecis verguenz',
    'Familia': 'madre padre hijo hija abuel herman suegr =mama =papa famili primo marido mujer nino nina',
    'Pueblo y barrio': 'pueblo vecin barrio calle rincon aldea compadre patio poblado campo sevill coria utrera aznalcaz puebla',
    'Trabajo y dinero': 'trabaj sueldo dinero euro jefe oficio carpinter tacan pobre miser rico cobr pagar factur emple',
    'Animales': 'pajar paloma perro gato gatit oso osa pato mofeta cienpies ciempies caballo gallo buitre foca koala lagart cocodril cigue cangrej gorrion serpiente caracol gorila cochin animal pavo cotorra pollo camell mariposa escarabaj bichos',
    'Naturaleza': 'natural mar =luna =sol bosque flor =luz aurora arbol tierra fuego lluvia viento woods sea shore nature playa rio',
    'Comida': 'comid comer cocina pescao pescad pan =pepino cafe sandia patata alpiste kebab restaurante cuchara fruta naranja manzana hambre horno tostad chicle escabeche',
    'Religión y fe': 'dios monja convent cristo =papa pecador infierno ciruj santo reyes conf religi alma cenic milag',
    'Salud y locura': 'medico doctor hospital enferm loco manicomio psicolog cancer medicin pastill operar hipocondr insomni',
    'Lenguaje y palabras': 'palabra idioma lengua pregunta respuesta frase acento diptongo ortografia hablar libro leer lectura escribi verbo poema poesia novela',
    'Poder y sociedad': 'poder guerra politic estado guardia abogad preso consum hipocres patriarc moda publicid masific injustic rey =eeuu maestr',
    'Arte y música': 'music cancion cant piano pelicula cine poet teatro concierto pintur arte artist magia mago'
  };
  const LT = Object.entries(TEMAS).map(([t, l]) => [t, l.split(' ')]);
  function temasDe(s) {
    const ws = [...new Set(palabras(s))];
    return LT.filter(([, l]) => l.some(k => k[0] === '=' ? ws.includes(k.slice(1)) : ws.some(w => w.startsWith(k) && (k.length > 3 || w.length <= k.length + 2)))).map(([t]) => t);
  }
  const FUERTE = /\b(foll\w*|cono|polla\w*|put[ao]s?|maric\w*|moros?|gitan\w*|pajas|porno|orgi\w*|orgasm\w*|cachond\w*|churra|sexo|chup\w*|pene|jigo|condon|lesbian\w*|chinos?|negros?|culear\w*|tetas?|cabron|somali)\b/;
  const esFuerte = s => FUERTE.test(norm(s));
  const textoDe = p => [p.x, p.a, p.f, p.n, (p.g || []).join(' ')].filter(Boolean).join(' ');
  function indice(piezas) {
    const df = new Map(), dt = new Map(), fichas = piezas.map(p => {
      const r = raices(textoDe(p)), t = [...new Set([...(p.g || []), ...temasDe(p.x)])];
      r.forEach(k => df.set(k, (df.get(k) || 0) + 1)); t.forEach(k => dt.set(k, (dt.get(k) || 0) + 1));
      return { p, r: new Set(r), t };
    });
    return { fichas, df, dt, n: Math.max(piezas.length, 1) };
  }
  // Afinidad: palabras compartidas (pesan más las raras) y temas compartidos. Devuelve también el motivo.
  function afines(ix, texto, op = {}) {
    const q = raices(texto), qt = op.temas || temasDe(texto), fuera = new Set(op.fuera || []);
    const lg = (m, k) => Math.log(1 + ix.n / (1 + (m.get(k) || 0)));
    return ix.fichas.filter(f => !fuera.has(f.p.id)).map(f => {
      const c = q.filter(k => f.r.has(k)), t = qt.filter(k => f.t.includes(k));
      const s = (c.reduce((a, k) => a + lg(ix.df, k), 0) * 1.6 + t.reduce((a, k) => a + lg(ix.dt, k), 0)) / Math.pow(f.r.size + 6, .3);
      return { p: f.p, s, comunes: c, temas: t };
    }).filter(r => r.s > 0).sort((a, b) => b.s - a.s).slice(0, op.max || 12);
  }
  const casa = (p, q) => { const t = norm(textoDe(p)); return norm(q).split(/\s+/).filter(Boolean).every(w => t.includes(w)); };
  const api = { norm, raices, raizDe, palabras, TEMAS: Object.keys(TEMAS), temasDe, esFuerte, indice, afines, casa };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Nucleo = api;
})(typeof window !== 'undefined' ? window : globalThis);
