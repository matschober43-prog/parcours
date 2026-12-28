/* Apple-AR: baut aus dem Parcours auf dem Gerät eine USDZ-Datei in echter Größe. Das iPhone öffnet sie mit seinem eigenen AR.
 * USDZ ist ein ZIP ohne Kompression, jede Datei beginnt auf einer durch 64 teilbaren Stelle. */
(function () {
  'use strict';
  const CRC = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xedb88320 : n >>> 1; return n; });
  const crc = d => { let c = -1; for (let i = 0; i < d.length; i++) c = c >>> 8 ^ CRC[(c ^ d[i]) & 255]; return (c ^ -1) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
    for (const [name, data] of files) {
      const n = enc.encode(name), pad = (64 - (at + 30 + n.length + 4) % 64) % 64, h = new DataView(new ArrayBuffer(30)), sum = crc(data);
      const head = (v, o) => { v.setUint16(o, 20, true); v.setUint16(o + 2, 0, true); v.setUint16(o + 4, 0, true); v.setUint16(o + 6, 0, true); v.setUint16(o + 8, 33, true); v.setUint32(o + 10, sum, true); v.setUint32(o + 14, data.length, true); v.setUint32(o + 18, data.length, true); v.setUint16(o + 22, n.length, true); };
      h.setUint32(0, 0x04034b50, true); head(h, 4); h.setUint16(28, pad + 4, true);
      const x = new Uint8Array(pad + 4); new DataView(x.buffer).setUint16(0, 0x1986, true); new DataView(x.buffer).setUint16(2, pad, true);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); head(c, 6); c.setUint32(42, at, true); dir.push(new Uint8Array(c.buffer), n);
      parts.push(new Uint8Array(h.buffer), n, x, data); at += 30 + n.length + pad + 4 + data.length;
    }
    const len = dir.reduce((s, d) => s + d.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, len, true); e.setUint32(16, at, true);
    return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'model/vnd.usdz+zip' });
  }
  const png = c => new Promise(ok => c.toBlob(async b => ok(new Uint8Array(await b.arrayBuffer())), 'image/png'));
  const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, r4 = v => +v.toFixed(4);

  async function build(root) {                             // root: fertige THREE-Gruppe in Metern
    const T = THREE, plain = new Map(), pics = []; root.updateMatrixWorld(true);
    const put = (m, P, N, UV) => { m.p.push(...P); m.n.push(...N); if (UV) m.uv.push(...UV); };
    root.traverse(o => {
      if (!o.isMesh || !o.visible) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, pos = g.attributes.position, col = o.material.vertexColors && g.attributes.color, uv = g.attributes.uv, map = o.material.map, two = o.material.side === T.DoubleSide && !o.userData.top;
      const flip = o.matrixWorld.determinant() < 0, tex = map && { p: [], n: [], uv: [], img: map.image }; if (tex) pics.push(tex);
      const v = [0, 1, 2].map(() => new T.Vector3()), e = new T.Vector3(), f = new T.Vector3();
      for (let i = 0; i < pos.count; i += 3) {
        const id = flip ? [i, i + 2, i + 1] : [i, i + 1, i + 2]; id.forEach((k, j) => v[j].fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld));
        const n = e.subVectors(v[1], v[0]).cross(f.subVectors(v[2], v[0])); if (n.lengthSq() < 1e-14) continue; n.normalize();
        let m = tex; if (!m) { const c = col ? [col.getX(i), col.getY(i), col.getZ(i)] : o.material.color.toArray(), key = c.map(q => Math.round(q * 40) / 40).join(); m = plain.get(key) || { p: [], n: [], uv: [], c }; plain.set(key, m); }
        const P = v.flatMap(q => [r4(q.x), r4(q.y), r4(q.z)]), N = [r4(n.x), r4(n.y), r4(n.z)], F = [...N, ...N, ...N];
        put(m, P, F, tex && id.flatMap(k => [r4(uv.getX(k)), r4(uv.getY(k))]));
        if (two && !tex) put(m, [...P.slice(0, 3), ...P.slice(6, 9), ...P.slice(3, 6)], F.map(q => -q));
      }
    });
    const tri = (a, k) => { const o = []; for (let i = 0; i < a.length; i += k) o.push(`(${a.slice(i, i + k).join(', ')})`); return o.join(', '); };
    const all = [...plain.values(), ...pics].filter(m => m.p.length), files = [], imgs = new Map(), mats = [], meshes = [];
    for (let i = 0; i < all.length; i++) {
      const m = all[i], n = m.p.length / 3; let shader;
      if (m.img) {
        if (!imgs.has(m.img)) { const f = `textures/t${imgs.size}.png`; imgs.set(m.img, f); files.push([f, await png(m.img)]); }
        shader = `
            color3f inputs:diffuseColor.connect = </Parcours/Mat/M${i}/Tex.outputs:rgb>
            color3f inputs:emissiveColor.connect = </Parcours/Mat/M${i}/Tex.outputs:rgb>
            float inputs:roughness = 1
            float inputs:metallic = 0
            token outputs:surface
        }
        def Shader "Uv" {
            uniform token info:id = "UsdPrimvarReader_float2"
            string inputs:varname = "st"
            float2 outputs:result
        }
        def Shader "Tex" {
            uniform token info:id = "UsdUVTexture"
            asset inputs:file = @${imgs.get(m.img)}@
            float2 inputs:st.connect = </Parcours/Mat/M${i}/Uv.outputs:result>
            token inputs:sourceColorSpace = "sRGB"
            token inputs:wrapS = "clamp"
            token inputs:wrapT = "clamp"
            float4 inputs:scale = (0.6, 0.6, 0.6, 1)
            float3 outputs:rgb
        }`;
      } else shader = `
            color3f inputs:diffuseColor = (${m.c.map(q => r4(lin(q))).join(', ')})
            float inputs:roughness = 0.8
            float inputs:metallic = 0
            token outputs:surface
        }`;
      mats.push(`
    def Material "M${i}" {
        token outputs:surface.connect = </Parcours/Mat/M${i}/Pbr.outputs:surface>
        def Shader "Pbr" {
            uniform token info:id = "UsdPreviewSurface"${shader}
    }`);
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.p.forEach((q, k) => { lo[k % 3] = Math.min(lo[k % 3], q); hi[k % 3] = Math.max(hi[k % 3], q); });
      meshes.push(`
    def Mesh "G${i}" (
        prepend apiSchemas = ["MaterialBindingAPI"]
    ) {
        uniform token subdivisionScheme = "none"
        uniform bool doubleSided = 0
        float3[] extent = [(${lo.join(', ')}), (${hi.join(', ')})]
        int[] faceVertexCounts = [${new Array(n / 3).fill(3).join(', ')}]
        int[] faceVertexIndices = [${Array.from({ length: n }, (_, k) => k).join(', ')}]
        point3f[] points = [${tri(m.p, 3)}]
        normal3f[] normals = [${tri(m.n, 3)}] (
            interpolation = "vertex"
        )${m.uv.length ? `
        texCoord2f[] primvars:st = [${tri(m.uv, 2)}] (
            interpolation = "vertex"
        )` : ''}
        rel material:binding = </Parcours/Mat/M${i}>
    }`);
    }
    const usda = `#usda 1.0
(
    defaultPrim = "Parcours"
    metersPerUnit = 1
    upAxis = "Y"
)
def Xform "Parcours" (
    assetInfo = {
        string name = "Parcours"
    }
    kind = "component"
    prepend apiSchemas = ["Preliminary_AnchoringAPI"]
) {
    uniform token preliminary:anchoring:type = "plane"
    uniform token preliminary:planeAnchoring:alignment = "horizontal"
${meshes.join('')}
    def Scope "Mat" {${mats.join('')}
    }
}
`;
    return zip([['parcours.usda', new TextEncoder().encode(usda)], ...files]);
  }

  // Der ganze Platz. ecke: vl, vr, hl, hr (vorne/hinten, links/rechts im Plan), quer: Zaun am vorderen oder hinteren Rand statt an der Seite, hoch: Höhe in Metern
  function scene({ items, W, H, ecke = 'vl', quer = false, hoch = 0 }) {
    const T = THREE, { root, items: L, frame } = AR.course(items, W, H), lam = c => new T.MeshLambertMaterial({ color: c });
    frame.traverse(q => { if (q.isMesh) { q.userData.top = true; q.position.y = .01; } }); root.add(frame);
    for (const { o, g, foot, lab } of L) {
      foot.traverse(q => { q.userData.top = q.isMesh; });
      if (!lab.isSprite) { g.remove(lab); continue; }       // Sprites kennt USDZ nicht: Nummer auf allen vier Seiten eines Würfels
      const img = lab.material.map.image, c = document.createElement('canvas'), k = Math.min(1, 384 / img.width); c.width = img.width * k; c.height = img.height * k; const x = c.getContext('2d'), rally = lab.scale.x > 1; x.fillStyle = rally ? '#ffffff' : '#e4002b'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const t = o.group, row = t && !t.deep, w = rally ? row ? .5 : t ? .6 : .7 : .42, h = w * c.height / c.width, m = new T.MeshBasicMaterial({ map: { image: c } }), geo = new T.PlaneGeometry(w, h), box = new T.Group(); m.map = { image: c };
      // Einzelne Tafeln sind Würfel, lesbar von allen Seiten. In einer Reihe sind es flache Tafeln mit Vorder- und Rückseite
      const off = row ? .01 : w / 2;
      for (let i = 0; i < 4; i++) { if (row && i % 2 === 0) continue; const q = new T.Mesh(geo, m); q.rotation.y = i * Math.PI / 2; q.position.set(Math.sin(i * Math.PI / 2) * off, 0, Math.cos(i * Math.PI / 2) * off); box.add(q); }
      box.position.copy(lab.position); if (rally) box.position.y = (t && t.deep ? .9 : .6) + h / 2 + (t && t.deep ? (t.n - 1 - t.i) * (h + .03) : 0); if (row) box.position.z = t.right + (t.i - (t.n - 1) / 2) * .53; g.remove(lab); g.add(box);
    }
    // Ab hier aus Sicht der Person: Sie steht an ihrer Ecke (Nullpunkt) und schaut am Rand entlang, der Platz liegt links oder rechts.
    // Der Rand mit dem Zaun läuft immer geradeaus von ihr weg, dafür wird der Platz gedreht.
    const back = ecke[0] === 'h', cx = ecke[1] === 'r' ? W : 0, cz = back ? -H : 0, all = new T.Group(), wrap = new T.Group();
    const th = quer ? (cx ? -1 : 1) * Math.PI / 2 : back ? Math.PI : 0, D = quer ? W : H; wrap.rotation.y = th; wrap.position.set(-cx, 0, -cz).applyAxisAngle(new T.Vector3(0, 1, 0), th); wrap.add(root); all.add(wrap);
    const pole = (z, c) => { const p = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.8, 12), lam(c)), s = new T.Mesh(new T.ConeGeometry(.16, .4, 20), lam(c)); p.position.set(0, .9, z); s.position.set(0, .2, z); all.add(p, s); };
    pole(0, '#e4002b'); pole(-D, '#1769ff');
    const l = new T.Mesh(new T.PlaneGeometry(.14, D), lam('#e4002b')); l.rotation.x = -Math.PI / 2; l.position.set(0, .016, -D / 2); l.userData.top = true; all.add(l);   // rote Linie für den Zaun
    if (D >= 12) {                                          // 10-m-Marke auf der roten Linie, zum Nachmessen
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 256; c.height = 128; x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#0d1117'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 96px "Barlow Condensed",system-ui,Arial'; x.fillText('10 m', 128, 72);
      const m = new T.MeshBasicMaterial(); m.map = { image: c }; const f = new T.Mesh(new T.PlaneGeometry(.4, .2), m), p = new T.Mesh(new T.CylinderGeometry(.015, .015, 1, 8), lam('#ffffff')); f.position.set(0, 1.1, -9.98); p.position.set(0, .5, -10); all.add(f, p);
    }
    all.position.y = hoch; return all;
  }
  const can = () => { try { return document.createElement('a').relList.supports('ar'); } catch { return false; } };
  let url = null;
  async function make(plan) { const b = await build(scene(plan)); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); return url; }
  function open(u, scale) { const a = document.createElement('a'); a.rel = 'ar'; a.download = 'parcours.usdz'; a.href = u + (scale ? '' : '#allowsContentScaling=0'); a.appendChild(document.createElement('img')); a.click(); }
  window.Usdz = { can, make, open, file: plan => build(scene(plan)) };
})();
