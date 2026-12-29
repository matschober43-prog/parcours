/* Rally Obedience: Schilder, eigene Schildbilder und die Geräte, die zu einem Schild gehören.
 * Nummern und Abstände nach dem VDH-Regelwerk Rally Obedience ab 1. Januar 2027 und dem FCI-Reglement 2024.
 * Die Bilder sind selbst gezeichnet und die Bezeichnungen gekürzt, es sind keine Originalschilder.
 * Lokale Achsen wie bei den Geräten: +x = Laufrichtung, +z (im Plan y) = rechts davon. */
(function () {
  'use strict';
  // Nummer|Symbol|Bezeichnung. Ein ~ am Symbol spiegelt es nach links.
  const VDH = `B-001|halt|Halt
B-002|platz|Halt, Platz
B-003|platz|Halt, Platz, Sitz
B-004|um|Halt, um den Hund herum
B-005|um|Halt, Platz, um den Hund herum
B-006|r|Nach rechts
B-007|r~|Nach links
B-008|u|Rechts kehrt
B-009|u~|Links kehrt
B-010|gegen|Kehrtwendung, Mensch und Hund gegenläufig
B-011|270|270° rechts
B-012|270~|270° links
B-013|360|360° rechts
B-014|vor|Vorsitz
B-015|hoch|Tempo langsam
B-016|hoch|Tempo schnell
B-017|hoch|Tempo normal
B-018|spirale|Spirale rechts
B-019|spirale~|Spirale links
B-020|slalom|Slalom einfach
B-021|slalom2|Slalom hin und zurück
B-022|acht|Figur 8 ohne Ablenkung
B-023|kreis|Halt, Hund umrundet Mensch, Halt
B-024|hoch|Halt, 1 Schritt vorwärts, Halt
B-025|vor|Vorsitz, 1 Schritt rückwärts, Vorsitz
B-026|spirale|Kreisspirale rechts
B-027|spirale~|Kreisspirale links
B-028|210|Loop rechts (210°)
B-029|210~|Loop links (210°)
B-030|r|Sitz, Bogen nach rechts, Sitz
B-031|r~|Sitz, Bogen nach links, Sitz
B-032|vor|Vorsitz, 1 Schritt rückwärts, Platz
B-033|zack|Zickzack rechts, links
B-034|zack~|Zickzack links, rechts
B-035|platz|Halt, 1 Schritt vorwärts, Platz
B-036|gegen|Doppelkehrt, 2 × gegenläufig
1-101|360~|360° links
1-102|seite|In Bewegung 1 Schritt nach rechts
1-103|r|Halt, 90° rechts, vorwärts
1-104|r~|Halt, 90° links, vorwärts
1-105|r|Halt, 90° rechts, Halt
1-106|r~|Halt, 90° links, Halt
1-107|hoch|Sitz, 1 Schritt Steh, 2 Schritte Sitz, 3 Schritte Platz
1-108|vor|Vorsitz, rückwärts 1 Vorsteh, 2 Vorsitz, 3 Vorplatz
1-109|platz|Anhalten, Platz
1-110|hoch|Halt, schnell vorwärts aus dem Sitz
1-111|slalom|Slalom einfach mit Ablenkung
1-112|u|180° Drehung rechts
1-113|u~|180° Drehung links
1-114|vor|Vorsitz, 1 Schritt nach rechts
1-115|vor|Vorsitz, 1 Schritt nach links
1-116|steh|Steh, 1 Schritt vorwärts, Steh
1-117|acht|Figur 8 mit Ablenkung
1-118|steh|Anhalten, Steh
1-119|r|Steh, 90° rechts, vorwärts
1-120|r~|Steh, 90° links, vorwärts
1-121|doppel|180° rechts, 180° links
1-122|doppel~|180° links, 180° rechts
1-123|hinten|Seitenwechsel hinten in Bewegung
1-124|hinten|Sitz, Wechsel hinten, Sitz
1-125|vorn|Sitz, Wechsel vorn, Sitz
1-126|acht|Um die Pylone, Seitenwechsel hinten
1-127|r|90° rechts, 2 Schritte, Platz
1-128|r~|90° links, 2 Schritte, Platz
1-129|r|90° rechts, 2 Schritte, Steh
1-130|r~|90° links, 2 Schritte, Steh
2-201|r|Halt, 90° rechts, 1 Schritt, Halt
2-202|r~|Halt, 90° links, 1 Schritt, Halt
2-203|u|Halt, 180° rechts, Halt
2-204|u~|Halt, 180° links, Halt
2-205|u|Halt, 180° rechts, vorwärts
2-206|u~|Halt, 180° links, vorwärts
2-207|seite|Halt, 1 Schritt nach rechts, Halt
2-208|kreis|Hund umrundet Mensch in Bewegung
2-209|steh|Halt, Steh
2-210|steh|Halt, Steh, Sitz
2-211|weg|Halt, weggehen
2-212|weg|Anhalten, Platz, weggehen
2-213|u~|Umdrehen, zurück zum Hund
2-214|ruf|Umdrehen, Abruf in Vorsitz
2-215|ruf|Ohne Umdrehen bei Fuß rufen
2-216|ruf|Umdrehen, bei Fuß rufen
2-217|sprung|Hund über Hürde, Mensch dicht daneben
2-218|sprung|Weggehen zum Abruf über Hürde
2-219|kreis|Hund Kreis nach außen, vorwärts
2-220|slalom2|Slalom hin und zurück mit Ablenkung
2-221|vor|Vorsteh, 1, 2, 3 Schritte rückwärts
2-222|vor|Vorsitz, Schritt links, Schritt rechts
2-223|r|Steh, 90° rechts, Steh
2-224|r~|Steh, 90° links, Steh
2-225|u|Steh, 180° rechts, vorwärts
2-226|u~|Steh, 180° links, vorwärts
2-227|steh|Steh, 1, 2, 3 Schritte vorwärts
2-228|runter|Halt, 1 Schritt rückwärts, Halt
2-229|seite~|Halt, 1 Schritt nach links, Halt
2-230|r|1 Schritt, 90° rechts, 1 Schritt, Abruf
2-231|r~|1 Schritt, 90° links, 1 Schritt, Abruf
2-232|zu|Drehung aufeinander zu
2-233|kegel|Um die Pylone schicken, zurück bei Fuß
2-234|seite~|In Bewegung 1 Schritt nach links
3-301|winkel|Halt, bleib, im Winkel weggehen
3-302|sprung|Hund über 2 Hürden, Mensch dicht daneben
3-303|um|Steh, um den Hund herum
3-304|platz|Halt, Steh, Platz
3-305|steh|Halt, Platz, Steh
3-306|runter|Steh, 3 Schritte rückwärts, vorwärts
3-307|weg|Anhalten, Steh, weggehen
3-308|ruf|Umdrehen, Abruf in Platz, dann Vorsitz
3-309|ruf|Umdrehen, Platz und Sitz aus Entfernung, Vorsitz
3-310|weg|Sitz aus der Bewegung
3-311|weg|Platz aus der Bewegung
3-312|weg|Steh aus der Bewegung
3-313|sprung|Hund über Hürde, Mensch 1,80 m daneben
3-314|sprung|Weggehen zum Schrägabruf über Hürde
3-315|kreis|Hund und Mensch Kreis nach außen
3-316|u|Steh, 180° rechts, Steh
3-317|u~|Steh, 180° links, Steh
3-318|kreis|Steh, Hund umrundet Mensch, Steh
3-319|ruf|Ohne Umdrehen Abruf in Vorsitz
3-320|ruf|Umdrehen, Abruf in Platz, zurück zum Hund
3-321|ruf|Umdrehen, Abruf in Platz, bei Fuß rufen
3-322|ruf|Umdrehen, Platz und Sitz aus Entfernung, zurück
3-323|ruf|Halt, wegrennen, Abruf in Vorsitz
3-324|kegel|Zur Pylone schicken, Steh
3-325|wechsel|Wechsel 180° rechts
3-326|wechsel~|Wechsel 180° links
3-327|vorn|Seitenwechsel vorn in Bewegung
3-328|weg2|Drehung voneinander weg
3-329|winkel|Steh, bleib, im Winkel weggehen
3-330|um|Sitz aus der Bewegung, um den Hund herum
3-331|um|Platz aus der Bewegung, um den Hund herum
3-332|um|Steh aus der Bewegung, um den Hund herum`;
  const FCI = `101|platz|Platz
102|platz|Halt, Platz
103|um|Halt, um den Hund herum
104|um|Halt, Platz, um den Hund herum
105|u|Rechts kehrt
106|u~|Links kehrt
107|210|Loop rechts
108|210~|Loop links
109|270|270° rechts
110|270~|270° links
111|360|360° rechts
112|360~|360° links
113|gegen|Kehrtwendung, Hund hinten herum
114|r|Halt, 90° rechts, Halt
115|r~|Halt, 90° links, Halt
116|hoch|Tempo langsam
117|hoch|Tempo schnell
118|hoch|Tempo normal
119|spirale|Spirale rechts
120|spirale~|Spirale links
121|slalom|Slalom einfach
122|slalom2|Slalom hin und zurück
201|gegen|2 × Kehrtwendung, Hund hinten herum
202|doppel|180° rechts, 180° links
203|doppel~|180° links, 180° rechts
204|platz|Halt, Platz, Sitz
205|steh|Halt, Steh
206|steh|Halt, Steh, Sitz
207|platz|Halt, Steh, Platz
208|um|Halt, Steh, um den Hund herum
209|vor|Halt, Vorsitz, rechts herum, Halt
210|vor|Halt, Vorsitz, links herum, Halt
211|r|1 Schritt, 90° rechts, 1 Schritt, Abruf
212|r~|1 Schritt, 90° links, 1 Schritt, Abruf
213|u|Halt, 180° rechts, vorwärts
214|u~|Halt, 180° links, vorwärts
215|u|Halt, 180° rechts, Halt
216|u~|Halt, 180° links, Halt
217|r|Halt, 90° rechts, 1 Schritt, Halt
218|r~|Halt, 90° links, 1 Schritt, Halt
219|hoch|1 Schritt Steh, 2 Schritte Halt, 3 Schritte Platz
220|kreis|Hund dreht einen Kreis nach außen
221|acht|Figur 8 mit Ablenkung
222|sprung|Über die Hürde schicken
301|seite|1 Schritt nach rechts
302|seite~|1 Schritt nach links
303|seite|Halt, 1 Schritt nach rechts, Halt
304|seite~|Halt, 1 Schritt nach links, Halt
305|runter|Halt, 1 und 2 Schritte rückwärts
306|vor|Vorsitz, rückwärts 1 Steh, 2 Halt, 3 Platz
307|u|Steh, 180° rechts, Steh
308|u~|Steh, 180° links, Steh
309|kreis|Steh, Hund umrundet Mensch, Steh
310|zu|Drehung aufeinander zu
311|hinten|Seitenwechsel hinten
312|hinten|Seitenwechsel zwischen den Beinen
313|wechsel|Beide kehrt nach rechts
314|wechsel~|Beide kehrt nach links
315|hinten|Halt, Seitenwechsel hinten, Halt
316|vorn|Halt, Seitenwechsel vorn, Halt
317|um|Steh aus der Bewegung, um den Hund herum
318|um|Platz aus der Bewegung, um den Hund herum
319|weg|Halt, Steh, weggehen
320|sprung|Über zwei Hürden schicken
321|ruf|Umdrehen, abrufen
322|ruf|Umdrehen, Vorsitz, rechts herum, Halt
323|ruf|Umdrehen, Vorsitz, links herum, Halt
401|seite|2 Schritte nach rechts
402|seite~|2 Schritte nach links
403|seite|Halt, 2 Schritte nach rechts, Halt
404|seite~|Halt, 2 Schritte nach links, Halt
405|weg2|Drehung voneinander weg
406|vorn|Seitenwechsel vorn
407|kreis|Hund umrundet Mensch
408|weg|Sitz aus der Bewegung, weggehen
409|weg|Platz aus der Bewegung, weggehen
410|kegel|Halt, zur Pylone schicken, Steh, Abruf
411|vor|Vorsteh, Hund rückwärts, Steh, Abruf
412|runter|3 Schritte rückwärts
413|runter|Rückwärts 1 Steh, 2 Halt, 3 Platz
414|360|3 × 90° rechts: Steh, Halt, Platz
415|360~|3 × 90° links: Steh, Halt, Platz
416|vor|Vorsitz, Schritt links, Schritt rechts, Halt
417|kegel|90° links, Hund um die Pylone
418|kegel|90° rechts, Hund um die Pylone
419|um|Sitz aus der Bewegung, um den Hund herum
420|sprung|Halt, Abruf über die Hürde
421|ruf|Umdrehen, Abruf über die seitliche Hürde
422|ruf|Umdrehen, Hund rückwärts, Halt, Platz, Abruf`;
  const SIGNS = { start: { code: 'start', short: 'Start', icon: 'hoch', name: 'Start' }, startr: { code: 'startr', short: 'Start R', icon: 'hoch', name: 'Start, Hund rechts' }, ziel: { code: 'ziel', short: 'Ziel', icon: 'halt', name: 'Ziel' } };
  for (const l of VDH.split('\n')) { const [n, icon, name] = l.split('|'), [k, z] = n.split('-'); SIGNS[n] = { code: n, set: 'vdh', cls: k, short: k === 'B' ? 'B ' + +z : z, icon, name }; }
  for (const l of FCI.split('\n')) { const [n, icon, name] = l.split('|'); SIGNS['F' + n] = { code: 'F' + n, set: 'fci', cls: n[0], short: n, icon, name }; }
  // Zusatzschilder: bei diesen Übungen zwingend
  const ADD = { a: 'rechts herum, Halt', b: 'links herum, Halt', c: 'rechts herum, vorwärts', d: 'links herum, vorwärts', e: 'zurück zum Hund' };
  // stehen als eigenes Schild rechts neben ihrem Hauptschild, ohne eigene Stationsnummer
  const PLUS = {}; for (const [k, name] of [['a', 'Hund rechts herum, Halt'], ['b', 'Hund links herum, Halt'], ['c', 'Hund rechts herum, vorwärts'], ['d', 'Hund links herum, vorwärts'], ['e', 'Zurück zum Hund']]) PLUS['Z-' + k] = { code: 'Z-' + k, set: 'vdh', plus: true, short: 'Z' + k, icon: 'z' + k, name };
  for (const n of ['B-014', 'B-025', 'B-032', '1-108', '1-114', '1-115', '2-214', '2-221', '2-222', '3-308', '3-309', '3-319', '3-323']) SIGNS[n].add = true;

  // Auswahl Senioren nach Anhang 3
  const seq = (k, s) => s.split(' ').map(n => k + '-' + n.padStart(3, '0'));
  const SENIOR = new Set([...seq('B', '1 2 4 5 6 7 8 10 11 13 14 15 16 17 18 19 20 21 22 23 24 25 26 28 30 31 32 33 34 35 36'), ...seq('1', '102 103 104 105 107 108 109 110 111 112 116 117 118 119 120 123 124 126 127 128 129 130'), ...seq('2', '208 209 211 212 213 214 215 216 220 221 223 225 227 230 231 232 233'), ...seq('3', '303 307 312 318 329 332')]);
  const has = c => s => s.set === 'vdh' && c.includes(s.cls);
  const CLASSES = {
    B: { name: 'Beginner', min: 15, max: 18, ok: has('B') }, 1: { name: 'Klasse 1', min: 18, max: 20, ok: has('B1') }, 2: { name: 'Klasse 2', min: 20, max: 22, ok: has('B12') },
    3: { name: 'Klasse 3', min: 22, max: 24, ok: has('B123') }, S: { name: 'Senioren', min: 12, max: 14, ok: s => SENIOR.has(s.code) }, F: { name: 'FCI', min: 18, max: 20, ok: s => s.set === 'fci' },
  };
  const signs = c => Object.values(SIGNS).filter(s => !s.set || CLASSES[c].ok(s));

  /* Geräte je Schild in Metern ab dem Schild: [Gerät, voraus, quer]. d = -1: Hund läuft links, 1: rechts.
   * Das Schild steht neben dem Laufweg, auf der anderen Seite als der Hund. */
  const line = (t, a, step) => () => [...t].map((c, i) => [c === 'p' ? 'pylone' : 'schale', a + i * step, 0]);
  const rhomb = (end, a, L, B) => () => [[end, a, 0], [end, a + L, 0], ['schale', a + L / 2, -B / 2], ['schale', a + L / 2, B / 2]];
  const rec = d => [['pylone', 5, -d * .4]];                  // Abruf-Pylone, 1 m neben dem Laufweg gegenüber vom Hund
  const KIT = {
    'B-018': line('ppp', .5, 1.5), 'B-019': line('ppp', .5, 1.5), 'B-026': line('ppp', .5, 1.5), 'B-027': line('ppp', .5, 1.5), 'B-020': line('pppp', .5, 1.5), 'B-021': line('pppp', .5, 1.5),
    'B-022': rhomb('schale', .5, 3, 1.5), '1-117': rhomb('schale', .5, 3, 1.5), '1-111': line('pssp', .5, 1.5), '2-220': line('pssp', .5, 1.5), '1-126': line('pp', .3, 1.5),
    '2-217': d => [['sprung', 2, d * 1.6]], '2-218': d => [['sprung', 2, d * 1.2]], '3-302': d => [['sprung', 2, d * 1.6], ['sprung', 6.5, d * 1.6]], '3-313': d => [['sprung', 5, d * 3.7]], '3-314': d => [['sprung', 5, d * 2.4]],
    '2-233': d => [['kegel', 1.5, d * .6]], '3-324': d => [['kegel', 2, d * 3.5]],
    F119: line('ppp', 1.5, 1.75), F120: line('ppp', 1.5, 1.75), F121: line('pppp', 1.5, 1.75), F122: line('pppp', 1.5, 1.75), F221: rhomb('pylone', 1.5, 2.75, 1.75),
    F222: d => [['sprung', 2, d * 1.6]], F320: d => [['sprung', 2, d * 1.6], ['sprung', 6, d * 1.6]], F420: d => [['sprung', 2, d * 1.2]], F421: d => [['sprung', -4, d * 2.5]],
    F319: rec, F408: rec, F409: rec, F410: d => [['kegel', 2, d * 3.5], ...rec(d)], F411: rec, F417: () => [['kegel', 1.5, 0]], F418: () => [['kegel', 1.5, 0]],
  };
  /* Markierungen am Boden nach VDH-Regelwerk 2027, 3.7, und FCI 4.7:
   * 313: Linie neben dem Laufweg, 1,80 m neben der Hürde, der Mensch bleibt außerhalb. 324 und FCI 410: Kreis mit 1 m Radius um die Pylone.
   * 301, 314, 324, 329 und der Abruf danach: seitliche Linie am Arbeitsbereich, auf der Seite, zu der es schräg weitergeht.
   * 308, 320, 321: Querlinie nach 2/3 des Wegs, bis dorthin muss der Hund liegen.
   * Zeigt der Plan an dieser Stelle selbst eine Linie oder einen Kreis, gilt der Plan. y zeigt nach unten. */
  const RECALL = ['2-214', '2-215', '2-216', '3-319'];
  function marks(obs) {
    const out = [], own = obs.filter(o => o.type === 'linie' || o.type === 'kreis'), S = obs.filter(o => o.type === 'schild' && o.nums.length), at = n => S.find(o => o.nums.includes(n));
    const glob = (o, x, y) => { const c = Math.cos(o.rot), s = Math.sin(o.rot); return { x: o.x + x * c - y * s, y: o.y + x * s + y * c }; }, loc = (o, p) => { const c = Math.cos(o.rot), s = Math.sin(o.rot), u = p.x - o.x, v = p.y - o.y; return { x: u * c + v * s, y: v * c - u * s }; };
    const near = (o, t, R) => { const l = kit(o).filter(k => k[0] === t).map(k => glob(o, k[1], k[2])).concat(obs.filter(q => q.type === t && !q.nums.length && Math.hypot(q.x - o.x, q.y - o.y) < R)); const f = q => Math.hypot(q.x - o.x, q.y - o.y) + (loc(o, q).x < 0 ? 5 : 0); return l.sort((a, b) => f(a) - f(b))[0]; };      // lieber vor als hinter dem Schild
    const line = (o, x, y, len, a = 0, R = 2.8) => { const p = glob(o, x, y), rot = o.rot + a; if (!own.some(q => q.type === 'linie' && Math.hypot(q.x - p.x, q.y - p.y) < R && (!a || Math.abs(Math.cos(q.rot - rot)) > .7))) out.push({ type: 'linie', nums: [], auto: true, key: o.nums[0] + '/' + (a ? 'q' : len > 1.4 ? 'l' : x < 0 ? 'b' : 'a'), ...p, rot, len }); };
    for (const o of S) {
      if (o.nomark) continue; const c = o.code, d = o.side || -1, n = o.nums[0], next = at(n + 1), prev = at(n - 1);
      if (c === '3-324' || c === 'F410') { const k = near(o, 'kegel', 9); if (k && !own.some(q => q.type === 'kreis' && Math.hypot(q.x - k.x, q.y - k.y) < 1)) out.push({ type: 'kreis', nums: [], auto: true, key: n + '/k', x: k.x, y: k.y, rot: 0 }); }
      if (c === '3-313') { const j = near(o, 'sprung', 13); if (j && !own.some(q => q.type === 'linie' && q.len > 2.5 && Math.hypot(q.x - o.x, q.y - o.y) < 7)) { const p = loc(o, j), s = Math.sign(p.y) || d, e = Math.max(3, p.x + .7); if (p.x > 1) line(o, (.6 + e) / 2, p.y - s * 2.42, e - .6, 0, 4); } }
      const side = c === '3-324' ? near(o, 'kegel', 9) : c === '3-314' ? near(o, 'sprung', 13) || next : c === '3-301' || c === '3-329' ? next : null;
      if (side) { const p = loc(o, side), s = Math.sign(p.y); if (Math.abs(p.y) > .5) { const w = next && loc(o, next), z = w && Math.abs(w.y) > 1.3 * Math.abs(w.x) ? { ...o, rot: o.rot + Math.sign(w.y) * Math.PI / 2 } : o, e = z === o ? s : Math.sign(loc(z, side).y); line(z, z === o && w && w.x < 0 ? -1.1 : 1.1, z === o ? d * .5 + s * .7 : e * .7, 1.4, 0, 3.4);     // geht es zurück, liegt die Linie auf dem Rückweg
        
        if (next && RECALL.includes(next.code) && !next.nomark) { const q = loc(next, c === '3-314' || c === '3-324' ? side : o), t = Math.sign(q.y); if (Math.abs(q.y) > .5) line(next, -1.1, (next.side || -1) * .5 + t * .7, 1.4); } } }
      if (['3-308', '3-320', '3-321'].includes(c) && prev) { const p = loc(o, prev); if (p.x < -2.5 && p.x > -16) line(o, p.x / 3, d * .5, 1.4, Math.PI / 2, 3.5); }
    }
    return out;
  }
  const MARKED = ['3-301', '3-308', '3-313', '3-314', '3-320', '3-321', '3-324', '3-329', 'F410', ...RECALL];
  /* Mehrschildübungen: bis zu 3 Schilder stehen direkt neben- oder untereinander an einer Station (VDH-Regelwerk 2027, Seite 18).
   * Pläne zeichnen sie zu groß und deshalb mit Lücken. Zusammen gehören aufeinanderfolgende Nummern mit gleicher Blickrichtung,
   * deren nächstes Schild rechts daneben oder davor liegt. Hat der Plan rote Kästen, entscheidet der gemeinsame Kasten (box). Steht es in Laufrichtung dahinter, ist es eine eigene Station.
   * Ergebnis: Listen von { o, side } in Laufreihenfolge, y zeigt im Plan nach unten. */
  function groups(obs) {
    const at = {}, out = []; for (const o of obs) if (o.type === 'schild') for (const n of o.nums) at[n] = at[n] || o;
    let g = null; for (const n of Object.keys(at).map(Number).sort((a, b) => a - b)) {
      const a = at[n - 1], b = at[n]; if (!a || a === b || out.some(l => l !== g && l.includes(b))) { g = null; continue; }
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), c = Math.cos(a.rot), s = Math.sin(a.rot), go = (dx * c + dy * s) / d, right = (dy * c - dx * s) / d;
      const ok = a.box && b.box ? a.box === b.box && d < 6 : Math.cos(a.rot - b.rot) > .96 && (d < 1 || d < (a.add || b.add ? 3.1 : 2.25) && (right > .6 || go < -.6));
      if (!ok) { g = null; continue; } if (g && g.length < 3 && !g.includes(b)) g.push(b); else if (!g && !out.some(l => l.includes(a))) out.push(g = [a, b]); else g = null;
    }
    return out;
  }
  // Schilder einer Gruppe samt Zusatzschildern in Laufreihenfolge, mit Plätzen in Metern um ihre Mitte: along = in Laufrichtung,
  // right = nach rechts. Die Schilder berühren sich. of = Stelle in g. Hintereinander passen drei Halter, sonst stehen sie nebeneinander
  function slots(g) {
    const l = g.flatMap((o, of) => o.add ? [{ of }, { of, add: o.add }] : [{ of }]), a = g[0], z = g[g.length - 1], c = Math.cos(a.rot), s = Math.sin(a.rot), dx = z.x - a.x, dy = z.y - a.y, n = l.length, side = n > 3 || Math.abs(dy * c - dx * s) >= Math.abs(dx * c + dy * s);
    return l.map((p, i) => side ? { ...p, along: 0, right: (i - (n - 1) / 2) * .32 } : { ...p, along: ((n - 1) / 2 - i) * .21, right: 0, deep: true });
  }
  const kit = (o, all) => o.type === 'schild' && (all || !o.bare) && KIT[o.code] ? KIT[o.code](o.side || -1) : [];
  const get = o => SIGNS[o.code] || PLUS[o.code] || SIGNS.start;

  /* ---------- Schildbild ---------- */
  const arc = (cx, cy, r, a, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = (a + (b - a) * i / n) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  const U = (x, r, y0 = 88, y1 = 60, cy = 45) => [[x, y0], [x, cy], ...arc(x + r, cy, r, 180, 360), [x + 2 * r, y1]], mir = l => l.map(([x, y]) => [100 - x, y]), dot = (x, y, c) => ['o', x, y, c || 7];
  const wave = [[8, 62], ...arc(20, 50, 12, 180, 360), ...arc(44, 50, 12, 180, 0), ...arc(68, 50, 12, 180, 360), [84, 66]];
  const bar = (x, y, w) => ['l', [[x, y], [x + w, y]]];
  const ICON = {
    hoch: () => [[[50, 88], [50, 16]]], runter: () => [[[50, 14], [50, 86]]], r: () => [[[28, 88], [28, 42], [86, 42]]], u: () => [U(28, 22, 88, 72)],
    270: () => [[[52, 90], [52, 36], ...arc(68, 36, 16, 180, 450), [12, 52]]], 210: () => [[[46, 88], [46, 34], ...arc(63, 34, 17, 180, 410), [18, 78]]], 360: () => [arc(50, 50, 32, 150, 460, 40)],
    halt: () => [['8', 50, 50, 38]], platz: () => [['8', 50, 32, 22], ['b', 16, 66, 68, 18]], steh: () => [['8', 50, 28, 20], ['t', 50, 74, 24]],
    um: () => [dot(50, 50, 13), arc(50, 50, 34, 80, 380, 40)], kreis: () => [[[50, 92], [50, 10]], ['l', arc(50, 54, 24, 0, 360, 40)]], gegen: () => [U(12, 18, 80, 66), U(62, 11, 74, 60, 52)], doppel: () => [U(10, 15, 88, 60), [[58, 14], [58, 52], ...arc(73, 52, 15, 180, 0), [88, 30]]],
    vor: () => [[[26, 90], [26, 24]], U(50, 16, 84, 66)], spirale: () => [['l', []], dot(34, 60), dot(56, 60), dot(78, 60), [[52, 88], ...arc(48, 60, 34, 95, 270), [68, 26]]], slalom: () => [dot(20, 50, 6), dot(44, 50, 6), dot(68, 50, 6), dot(90, 50, 6), wave],
    slalom2: () => [dot(20, 50, 6), dot(44, 50, 6), dot(68, 50, 6), ['l', wave], [...arc(68, 50, 14, 0, 180), ...arc(44, 50, 10, 0, -180), ...arc(20, 50, 14, 0, 180), [6, 30]]], acht: () => [dot(50, 16), dot(50, 84), dot(16, 50), dot(84, 50), ['l', [...arc(34, 50, 13, 0, 360), ...arc(60, 50, 13, 180, 540)]]],
    zack: () => [[[14, 88], [14, 56], [60, 56], [60, 16]]], seite: () => [[[14, 50], [86, 50]], ['l', [[30, 84], [30, 70]]], ['l', [[66, 84], [66, 70]]]], hinten: () => [[[50, 70], [50, 12]], ['l', arc(50, 56, 34, 20, 160)]], vorn: () => [[[50, 90], [50, 44]], ['l', arc(50, 56, 34, 200, 340)]],
    weg: () => [['8', 50, 80, 14], [[50, 60], [50, 10]]], ruf: () => [mir(U(28, 22, 88, 62)), [[28, 96], [28, 76]]], sprung: () => [['l', [[14, 34], [58, 34]]], ['l', [[14, 22], [14, 50]]], ['l', [[58, 22], [58, 50]]], [[36, 90], [36, 12]], [[80, 90], [80, 20]]],
    // Zusatzschilder von oben: Punkt = Mensch, der Hund kommt aus dem Vorsitz. e: der Mensch geht zurück zum Hund
    za: () => [dot(54, 42, 9), arc(54, 42, 30, -60, 150), ['8', 20, 32, 16]], zc: () => [dot(56, 42, 9), arc(56, 42, 30, -60, 150), [[18, 58], [18, 10]]],
    zb: () => [dot(72, 40, 9), arc(50, 38, 28, -80, -245), ['8', 66, 76, 16]], zd: () => [dot(84, 44, 9), arc(40, 42, 28, -90, -260), [[60, 90], [60, 10]]], ze: () => [['8', 26, 30, 18], [[76, 10], [76, 40]], arc(50, 54, 26, 0, 170)],
    zu: () => [U(10, 15, 86, 66), mir(U(10, 15, 86, 66))], weg2: () => [mir(U(56, 15, 86, 66)), U(56, 15, 86, 66)], wechsel: () => [U(8, 15, 86, 66), U(56, 15, 86, 66)], kegel: () => [['t', 50, 34, 22], [[16, 90], [16, 54], ...arc(50, 40, 36, 160, 350), [84, 70]]], winkel: () => [['8', 50, 80, 15], [[40, 58], [12, 20]], [[60, 58], [88, 20]]],
  };
  function icon(x, key, X, Y, S, ink) {
    const f = key.endsWith('~'), z = S / 100; x.save(); x.translate(X, Y); x.scale(z, z); if (f) { x.translate(100, 0); x.scale(-1, 1); } x.lineWidth = 8; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = ink;
    const path = l => { x.beginPath(); l.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.stroke(); };
    for (const p of ICON[key.replace('~', '')]()) {
      if (p[0] === 'l') path(p[1]); else if (p[0] === 'o') { x.fillStyle = '#e0261c'; x.beginPath(); x.arc(p[1], p[2], p[3], 0, 7); x.fill(); }
      else if (p[0] === '8') { x.fillStyle = '#e0261c'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; x.lineTo(p[1] + p[3] * Math.cos(a), p[2] + p[3] * Math.sin(a)); } x.fill(); }
      else if (p[0] === 't') { x.fillStyle = '#e0261c'; x.beginPath(); x.moveTo(p[1], p[2] - p[3]); x.lineTo(p[1] + p[3], p[2] + p[3] * .75); x.lineTo(p[1] - p[3], p[2] + p[3] * .75); x.fill(); } else if (p[0] === 'b') { x.fillStyle = '#e0261c'; x.fillRect(p[1], p[2], p[3], p[4]); }
      else { path(p); const e = p[p.length - 1], b = p[p.length - 2], a = Math.atan2(e[1] - b[1], e[0] - b[0]); x.fillStyle = ink; x.beginPath(); for (const [u, v] of [[11, 0], [-9, 15], [-9, -15]]) x.lineTo(e[0] + u * Math.cos(a) - v * Math.sin(a), e[1] + u * Math.sin(a) + v * Math.cos(a)); x.fill(); }
    }
    x.restore();
  }
  // Text umbrechen und so groß wie möglich in ein Feld setzen
  function fit(x, text, X, Y, W, H, max) {
    for (let f = max; f > 5; f -= Math.max(1, f * .06)) {
      x.font = `600 ${f}px "Barlow Condensed",system-ui,Arial`; const rows = ['']; for (const w of text.split(' ')) { const t = (rows[rows.length - 1] + ' ' + w).trim(); if (x.measureText(t).width > W && rows[rows.length - 1]) rows.push(w); else rows[rows.length - 1] = t; }
      if (rows.length * f * 1.1 > H || rows.some(r => x.measureText(r).width > W)) continue;
      rows.forEach((r, i) => x.fillText(r, X, Y + H / 2 + (i - (rows.length - 1) / 2) * f * 1.1)); return;
    }
  }
  /* ---------- Originalschilder ----------
   * Kommen aus dem PDF, das der Nutzer selbst auswählt, werden auf dem Gerät ausgeschnitten und bleiben dort. Die Seite liefert keine Originale mit. */
  const ORIG = {}, DB = () => new Promise((ok, no) => { const r = indexedDB.open('parcours-schilder', 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const tx = async f => { const d = await DB(); try { return await new Promise((ok, no) => { const t = d.transaction('s', 'readwrite'), r = f(t.objectStore('s')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); } };
  const show = m => Promise.all(Object.entries(m).map(async ([k, u]) => { const i = new Image(); i.src = u; await i.decode(); ORIG[k] = i; }));
  const restore = async () => { for (const k of ['vdh', 'fci']) { const m = await tx(s => s.get(k)); if (m) await show(m); } };
  const forget = async () => { await tx(s => s.clear()); for (const k in ORIG) delete ORIG[k]; };
  const count = set => Object.keys(ORIG).filter(k => SIGNS[k] && SIGNS[k].set === set).length;
  const ORDER = ['start', 'startr', 'ziel', 'Z-a', 'Z-b', 'Z-c', 'Z-d', 'Z-e', ...Object.keys(SIGNS).filter(k => SIGNS[k].set === 'vdh')];
  // Lage aller größeren Bilder einer PDF-Seite, in Lesereihenfolge
  async function boxes(page, lib) {
    const ops = await page.getOperatorList(), O = lib.OPS, mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; let m = [1, 0, 0, 1, 0, 0]; const st = [], out = [], H = page.view[3];
    ops.fnArray.forEach((f, i) => { const a = ops.argsArray[i]; if (f === O.save) st.push(m); else if (f === O.restore) m = st.pop() || m; else if (f === O.transform) m = mul(m, a); else if (f === O.paintImageXObject || f === O.paintJpegXObject) { const w = Math.abs(m[0]), h = Math.abs(m[3]); if (w > 90 && h > 60) out.push([m[4], H - m[5] - h, w, h]); } });
    out.sort((a, b) => a[1] - b[1]); const rows = []; for (const b of out) { const r = rows[rows.length - 1]; if (r && Math.abs(r[0][1] + r[0][3] / 2 - b[1] - b[3] / 2) < b[3] / 2) r.push(b); else rows.push([b]); } return rows.flatMap(r => r.sort((a, b) => a[0] - b[0]));
  }
  async function load(data, lib, tick) {
    const pdf = await lib.getDocument({ data }).promise, got = {}, cut = async (page, l) => {        // l: [[Schlüssel, Kasten in PDF-Punkten]]
      const z = 440 / Math.max(...l.map(q => q[1][2])), v = page.getViewport({ scale: z }), c = document.createElement('canvas'); c.width = v.width; c.height = v.height; await page.render({ canvasContext: c.getContext('2d'), viewport: v }).promise;
      for (const [k, b] of l) { const d = document.createElement('canvas'); d.width = Math.round(b[2] * z); d.height = Math.round(b[3] * z); d.getContext('2d').drawImage(c, -b[0] * z, -b[1] * z); got[k] = d.toDataURL('image/jpeg', .85); } c.width = 0;
    };
    const over = async (a, b) => { const [i, j] = await Promise.all([a, b].map(async u => { const m = new Image(); m.src = u; await m.decode(); return m; })), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = i.width; c.height = i.height; x.drawImage(i, 0, 0); x.globalCompositeOperation = 'multiply'; x.drawImage(j, i.width * .14, i.height * .28, i.width * .72, i.height * .72); return c.toDataURL('image/jpeg', .85); };
    let run = [], n = 0, last = null;
    for (let i = 1; i <= pdf.numPages; i++) {
      tick(i, pdf.numPages); const page = await pdf.getPage(i), t = (await page.getTextContent()).items.map(q => q.str.trim()).filter(Boolean), all = t.join(' '), full = [0, 0, page.view[2], page.view[3]];
      const own = [...new Set(t.filter(q => /^[1-4]\d\d$/.test(q) && SIGNS['F' + q]))], nat = [...new Set(t.map(q => q.replace(/\s/g, '')).filter(q => /^[B123]-\d{3}$/.test(q) && SIGNS[q]))];
      if (page.view[2] > page.view[3]) {                                  // ein Schild je Seite, quer
        if (own.length === 1) await cut(page, [['F' + own[0], full]]); else if (nat.length === 1) await cut(page, [[nat[0], full]]);
        else if (!last && all.length < 40 && !/POINT/.test(all)) await cut(page, [[got.Fstart ? 'Fziel' : 'Fstart', full]]);                       // Start und Ziel sind reine Bilder
        else if (!all && last) { const a = got[last]; await cut(page, [[last, full]]); got[last] = await over(a, got[last]); }   // im FCI-PDF liegt ein Teil von Schild 113 auf einer Extraseite
        if (own.length === 1) last = 'F' + own[0]; else if (nat.length === 1) last = nat[0];
      } else if (n < ORDER.length) {                                      // Übersicht im Regelwerk: 3 Schilder je Zeile, feste Reihenfolge
        const b = await boxes(page, lib); if (b.length >= 12) { run.push([page, b]); n += b.length; } else if (n) { run = []; n = 0; }
        if (n === ORDER.length) { let k = 0; for (const [p, l] of run) await cut(p, l.map(q => [ORDER[k++], q])); }
      }
    }
    const f = Object.keys(got).filter(k => k[0] === 'F'), g = Object.keys(got).filter(k => k[0] !== 'F'), pack = l => Object.fromEntries(l.map(k => [k, got[k]]));
    for (const [k, l] of [['fci', f], ['vdh', g]]) if (l.length > 20) { await tx(s => s.put(pack(l), k)); await show(pack(l)); }
    return { vdh: g.length > 20 ? g.filter(k => SIGNS[k] && SIGNS[k].set).length : 0, fci: f.length > 20 ? f.filter(k => SIGNS[k]).length : 0 };
  }
  const real = (k, fci) => (fci && ORIG['F' + k]) || ORIG[k];
  function photo(img, W) { const c = document.createElement('canvas'), H = Math.round(W / 1.414), x = c.getContext('2d'), z = Math.min(W / img.width, H / img.height); c.width = W; c.height = H; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, (W - img.width * z) / 2, (H - img.height * z) / 2, img.width * z, img.height * z); x.strokeStyle = '#111'; x.lineWidth = W / 150; x.strokeRect(0, 0, W, H); return c; }

  const look = s => s.set === 'fci' ? ['#12328f', '#ffffff'] : ['#ffc928', '#1a1a1a'];
  function face(o, W = 594) {                                // A4 quer
    const r = real(o.code, o.fci); if (r) return photo(r, W);
    const s = get(o), c = document.createElement('canvas'), H = Math.round(W / 1.414), x = c.getContext('2d'), [bg, ink] = look(s), k = W / 594; c.width = W; c.height = H;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = bg; x.fillRect(0, 0, W * .43, H); icon(x, s.icon, W * .03, H / 2 - W * .185, W * .37, ink);
    x.fillStyle = '#111'; x.textBaseline = 'middle'; x.textAlign = 'left'; const L = W * .46, B = W * .51;
    x.font = `700 ${120 * k}px "Barlow Condensed",system-ui,Arial`; x.fillText(s.short, L, 72 * k); fit(x, s.set ? s.name : s.name.replace(/^Start, |^Start$|^Ziel$/, ''), L, 138 * k, B, (o.add ? 180 : 262) * k, 62 * k);
    if (o.add) { x.fillStyle = bg; x.fillRect(W * .43, H - 88 * k, W, 88 * k); x.fillStyle = ink; fit(x, `${o.add}) ${ADD[o.add]}`, L, H - 84 * k, B, 80 * k, 44 * k); }
    x.strokeStyle = '#111'; x.lineWidth = 4 * k; x.strokeRect(0, 0, W, H); return c;
  }

  /* ---------- 3D ---------- */
  const mats = {};
  const lam = c => mats[c] = mats[c] || new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide });
  function prop(t, x, z) {
    const T = THREE, g = new T.Group(), add = (geo, col, px, py, pz) => { const m = new T.Mesh(geo, lam(col)); m.position.set(px, py, pz); g.add(m); return m; }; g.position.set(x, 0, z);
    if (t === 'pylone' || t === 'kegel') { const h = t === 'kegel' ? .48 : .3, r = h * .3; add(new T.CylinderGeometry(r * .18, r, h, 20), '#ff5a1f', 0, h / 2, 0); add(new T.CylinderGeometry(r * .5, r * .68, h * .22, 20), '#ffffff', 0, h * .5, 0); add(new T.BoxGeometry(r * 2.5, .02, r * 2.5), '#e0430c', 0, .01, 0); }
    if (t === 'schale') { add(new T.CylinderGeometry(.12, .1, .06, 24), '#c9d0d8', 0, .03, 0); add(new T.SphereGeometry(.13, 20, 8, 0, 7, 0, 1.57), '#ffc928', 0, .05, 0); }
    if (t === 'sprung') { for (const s of [-1, 1]) { add(new T.BoxGeometry(.04, 1, .04), '#f4f4f4', 0, .5, s * .6); add(new T.BoxGeometry(.6, .03, .05), '#f4f4f4', 0, .015, s * .6); } add(new T.BoxGeometry(.03, .015, 1.2), '#f4f4f4', 0, .008, 0); for (let i = 0; i < 5; i++) { const b = add(new T.CylinderGeometry(.02, .02, .236, 12), i % 2 ? '#ffffff' : '#d6241e', 0, .3, (i - 2) * .236); b.rotation.x = Math.PI / 2; } }
    return g;
  }
  // Linie oder Kreis flach auf dem Boden, 6 cm breit
  function way(o) {
    const T = THREE, g = new T.Group(), m = lam('#' + new T.Color(o.c).lerp(new T.Color('#fff'), .28).getHexString()), L = o.len, y = .012, bar = (x, z, l, a) => { const q = new T.Mesh(new T.PlaneGeometry(l, .07), m); q.rotation.set(-Math.PI / 2, 0, a); q.position.set(x, y, z); q.userData.top = true; g.add(q); };
    if (o.dash) { const n = Math.max(1, Math.round(L / .6)); for (let i = 0; i < n; i++) bar(-L / 2 + (i + .5) * L / n, 0, L / n * .55, 0); } else bar(0, 0, L, 0);
    for (const k of o.tips) { const s = new T.Shape(), x = -L / 2 + L * k; s.moveTo(x, 0); s.lineTo(x - .4, .17); s.lineTo(x - .4, -.17); const q = new T.Mesh(new T.ShapeGeometry(s), m); q.rotation.x = -Math.PI / 2; q.position.y = y + .002; q.userData.top = true; g.add(q); } return g;
  }
  function chalk(o) {
    const T = THREE, m = new T.Mesh(o.type === 'kreis' ? new T.RingGeometry(.97, 1.03, 64) : new T.PlaneGeometry(o.len || 1.4, .06), lam('#e4002b')), g = new T.Group(); m.rotation.x = -Math.PI / 2; m.position.y = .02; m.userData.top = true; g.add(m); return g;
  }
  function build(o) {
    if (o.type === 'weg') return way(o); if (o.type === 'linie' || o.type === 'kreis') return chalk(o); const T = THREE, g = new T.Group(); if (o.type !== 'schild') { g.add(prop(o.type, 0, 0)); return g; }
    // Schilderhalter: Keil aus weißem Kunststoff, 31 cm breit, vorn eine Leiste, hinten eine Stütze. Es gibt sie 14, 10 und 6 cm hoch.
    // Einzeln steht immer der hohe. Hintereinander: hinten hoch, dann mittel, vorne flach. Jeder liegt vorn auf der Hinterkante des nächsten auf.
    const t = o.group, k = t && t.deep ? t.i : 0, rear = [.14, .1, .06][k], front = t && t.deep && k < t.n - 1 ? [.14, .1, .06][k + 1] : 0, P = .22, lean = Math.asin((rear - front) / P);
    const board = (img, dz) => {
      const tex = new T.CanvasTexture(img); tex.anisotropy = 8; const q = new T.Group(), v = new T.Group(), put = (g, m, y, z) => { m.position.set(0, y, z); g.add(m); }, box = (w, h, d, c = '#f1f3f5') => new T.Mesh(new T.BoxGeometry(w, h, d), lam(c)); q.rotation.y = -Math.PI / 2;
      v.rotation.x = -(Math.PI / 2 - lean); v.position.y = (rear + front) / 2 + .003; q.add(v);
      put(v, box(.31, P, .004), 0, 0); const s = new T.Mesh(new T.PlaneGeometry(.297, .21), new T.MeshBasicMaterial({ map: tex })); put(v, s, .004, .004); put(v, box(.31, .008, .012, '#dfe3e7'), -P / 2 + .001, .005);
      put(q, box(.31, rear, .004), rear / 2, -Math.cos(lean) * P / 2); q.position.z = dz; g.add(q);
    };
    board(face(o), 0);
    for (const [t, x, z] of kit(o)) g.add(prop(t, x, z)); return g;
  }
  // Große Tafel über dem Schild: links die Station, daneben groß die Schildnummer, darunter die Übung
  function label(o) {
    const T = THREE, s = get(o), c = document.createElement('canvas'), x = c.getContext('2d'), [bg, ink] = look(s), N = o.nums.map(String), r = real(o.code, o.fci), H = r && s.set ? 640 : 360; c.width = 640; c.height = H;
    x.fillStyle = bg; x.strokeStyle = '#fff'; x.lineWidth = 10; x.beginPath(); x.moveTo(35, 5); x.arcTo(635, 5, 635, H - 5, 30); x.arcTo(635, H - 5, 5, H - 5, 30); x.arcTo(5, H - 5, 5, 5, 30); x.arcTo(5, 5, 635, 5, 30); x.fill(); x.stroke(); x.textBaseline = 'middle'; x.textAlign = 'center';
    // Wird ein Schild zweimal gelaufen, steht jede Station in ihrem eigenen Kreis
    const R = [88, 88, 72, 54][N.length] || 42; N.forEach((n, i) => { const X = 24 + R + i * (2 * R + 14); x.fillStyle = '#d3123a'; x.beginPath(); x.arc(X, 122, R, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#fff'; fit(x, n, X, 122 - R * .93, R * 1.65, R * 1.93, R * 1.48); });
    x.fillStyle = ink; const L = N.length ? 22 + N.length * (2 * R + 14) : 30, W = 610 - L; let f = 230; do { f -= 6; x.font = `700 ${f}px "Barlow Condensed",system-ui,Arial`; } while (x.measureText(s.short).width > W); x.fillText(s.short, L + W / 2, 130);
    if (H > 360) x.drawImage(photo(r, 550), 45, 236); else if (s.set) fit(x, s.name, 320, 226, 590, 120, 62);
    const m = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), depthTest: false })); m.scale.set(1.24, 1.24 * H / 640, 1); m.center.set(.5, H > 360 ? .28 : .5); m.renderOrder = 10; return m;
  }
  const NAMES = { pylone: 'Pylone', kegel: 'Große Pylone', schale: 'Futterschale', sprung: 'Offene Hürde', linie: 'Linie am Boden', kreis: 'Kreis um Pylone' };
  window.Rally = { SIGNS, PLUS, CLASSES, ADD, NAMES, MARKED, signs, kit, marks, groups, slots, get, face, build, label, load, restore, forget, count };
})();
