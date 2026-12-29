/* Helfer: rechnet Teilschritte beim Einlesen eines Fotos neben der Seite, damit mehrere Schritte gleichzeitig laufen und die Seite bedienbar bleibt.
 * Lädt dieselben Leser wie die Seite. Was er können muss, steht in rallyfoto.js (STEP). */
'use strict';
self.window = self; self.document = { createElement: () => new OffscreenCanvas(1, 1), fonts: self.fonts };
importScripts(...['detect', 'rally', 'photo', 'digits', 'kern', 'rallyfoto'].map(n => n + '.js' + self.location.search));
const FACES = [['Tabelle', '400', 'tabelle'], ['Ziffern A', '400', 'ziffern-a'], ['Ziffern A', '700', 'ziffern-ab'], ['Ziffern C', '400', 'ziffern-c'], ['Ziffern C', '700', 'ziffern-cb']];
const start = Promise.all([Kern.ready(), ...FACES.map(([n, weight, f]) => { const a = new FontFace(n, `url(../vendor/fonts/${f}.woff2)`, { weight }); self.fonts.add(a); return a.load(); })]);
start.then(() => postMessage({ id: 0, r: RallyFoto.STEP.look() })).catch(e => postMessage({ id: 0, e: String(e) }));
onmessage = async ({ data: { id, name, args } }) => { try { await start; postMessage({ id, r: RallyFoto.STEP[name](...args) }); } catch (e) { postMessage({ id, e: String(e && e.stack || e) }); } };
