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

  const ROOT = '/Parcours/Scenes/Scene';
  // plan: fester Teil, tafeln: Tasten im Raum. Verschachtelt, damit jede Taste nur eine Sache ändert:
  // Move (schieben, Höhe) > Turn (drehen um die rote Ecke) > TiltB (blaue Ecke heben) > TiltC (hintere Ecke heben) > Parcours
  async function build({ plan, keys }) {
    const files = [], imgs = new Map(), mats = [];
    const content = await collect(plan, files, imgs, mats), part = { Move: '', TiltC: '' }, acts = [];
    for (let i = 0; i < keys.length; i++) {
      const q = keys[i]; part[q.home] += `
    def Xform "Key${i}" {${await collect(q.mesh, files, imgs, mats)}
    }`;
      const path = { Move: '/Move', TiltC: '/Move/Turn/TiltB/TiltC' }, goal = { Move: '/Move', Turn: '/Move/Turn', TiltB: '/Move/Turn/TiltB', TiltC: '/Move/Turn/TiltB/TiltC' }, v = l => `(${l.map(x => +x.toFixed(6)).join(', ')})`;
      acts.push([`
    def Xform "Step${i}" {
        double3 xformOp:translate = ${v(q.move || [0, 0, 0])}
        float3 xformOp:rotateXYZ = ${v(q.turn || [0, 0, 0])}
        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]
    }`, `
        def Preliminary_Behavior "B${i}" {
            rel triggers = <${ROOT}/Behaviors/B${i}/Tap>
            rel actions = <${ROOT}/Behaviors/B${i}/Go>
            uniform bool exclusive = 0
            def Preliminary_Trigger "Tap" {
                rel affectedObjects = <${ROOT}${path[q.home]}/Key${i}>
                token info:id = "TapGesture"
            }
            def Preliminary_Action "Go" {
                rel affectedObjects = <${ROOT}${goal[q.on]}>
                double duration = 0.2
                token easeType = "inout"
                token info:id = "Transform"
                token type = "relative"
                rel xformTarget = <${ROOT}/Step${i}>
            }
        }`]);
    }
    const X = n => `def Xform "${n}" {
        double3 xformOp:translate = (0, 0, 0)
        float3 xformOp:rotateXYZ = (0, 0, 0)
        uniform token[] xformOpOrder = ["xformOp:translate", "xformOp:rotateXYZ"]`;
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
) {
    def Scope "Scenes" (
        kind = "sceneLibrary"
    ) {
    def Xform "Scene" (
        prepend apiSchemas = ["Preliminary_AnchoringAPI"]
        customData = {
            bool preliminary_collidesWithEnvironment = 0
            string sceneName = "Scene"
        }
        sceneName = "Scene"
    ) {
    uniform token preliminary:anchoring:type = "plane"
    uniform token preliminary:planeAnchoring:alignment = "horizontal"
    ${X('Move')}${part.Move}
    ${X('Turn')}
    ${X('TiltB')}
    ${X('TiltC')}${part.TiltC}${content}
    }
    }
    }
    }${acts.map(a => a[0]).join('')}
    def Scope "Behaviors" {${acts.map(a => a[1]).join('')}
    }
    }
    }
    def Scope "Mat" {${mats.join('')}
    }
}
`;
    return zip([['parcours.usda', new TextEncoder().encode(usda)], ...files]);
  }
  let made = 0;
  async function collect(root, files, imgs, mats) {         // THREE-Gruppe in Metern zu Netzen, gleiche Farben zusammen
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
    const all = [...plain.values(), ...pics].filter(m => m.p.length), meshes = [];
    for (const m of all) {
      const i = made++, n = m.p.length / 3; let shader;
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
    return meshes.join('');
  }

  // Der ganze Platz: Nullpunkt ist die Ecke A vorne links, B steht vorne rechts
  function scene({ items, W, H }) {
    made = 0; const T = THREE, { root, items: L, frame } = AR.course(items, W, H), lam = c => new T.MeshLambertMaterial({ color: c });
    frame.traverse(q => { if (q.isMesh) { q.userData.top = true; q.position.y = .01; } }); root.add(frame);
    for (const { g, foot, lab } of L) {
      foot.traverse(q => { q.userData.top = q.isMesh; });
      if (!lab.isSprite) { g.remove(lab); continue; }       // Sprites kennt USDZ nicht: Nummer auf allen vier Seiten eines Würfels
      const img = lab.material.map.image, c = document.createElement('canvas'), k = Math.min(1, 384 / img.width); c.width = img.width * k; c.height = img.height * k; const x = c.getContext('2d'), rally = lab.scale.x > 1; x.fillStyle = rally ? '#ffffff' : '#e4002b'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      const w = rally ? .7 : .42, h = w * c.height / c.width, m = new T.MeshBasicMaterial({ map: { image: c } }), geo = new T.PlaneGeometry(w, h), box = new T.Group(); m.map = { image: c };
      for (let i = 0; i < 4; i++) { const q = new T.Mesh(geo, m); q.rotation.y = i * Math.PI / 2; q.position.set(Math.sin(i * Math.PI / 2) * w / 2, 0, Math.cos(i * Math.PI / 2) * w / 2); box.add(q); }
      box.position.copy(lab.position); if (rally) box.position.y = .6 + h / 2; g.remove(lab); g.add(box);
    }
    for (const [X, c] of [[0, '#e4002b'], [W, '#1769ff']]) { const p = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.8, 12), lam(c)), s = new T.Mesh(new T.ConeGeometry(.16, .4, 20), lam(c)); p.position.set(X, .9, 0); s.position.set(X, .2, 0); root.add(p, s); }
    // 10-m-Marke auf der vorderen Kante, zum Nachmessen mit dem Maßband
    if (W >= 12) { const m = new T.Mesh(new T.PlaneGeometry(1, .5), pic(256, 128, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#0d1117'; x.fillText('10 m', w / 2, h * .56); }, 96)), p = new T.Mesh(new T.CylinderGeometry(.015, .015, 1, 8), lam('#ffffff')); m.scale.setScalar(.4); m.position.set(10, 1.1, .02); p.position.set(10, .5, 0); root.add(m, p); }
    const c = new T.Mesh(new T.CylinderGeometry(.03, .03, 1.8, 12), lam('#ffffff')); c.position.set(0, .9, -H); root.add(c);
    return { plan: root, keys: panels(W, H) };
  }
  function pic(w, h, draw, size) { const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 ${size}px "Barlow Condensed",system-ui,Arial`; draw(x, w, h); const m = new THREE.MeshBasicMaterial(); m.map = { image: c }; return m; }

  // Tasten im Raum. Apples AR erlaubt keine eigenen Knöpfe am Bildschirm, aber Gegenstände, die auf Antippen reagieren.
  function panels(W, H) {
    const T = THREE, keys = [], S = .22, G = .25, deg = m => m * 180 / Math.PI, skin = {};
    const key = (home, x, y, z, word, sub, col, on, move, turn) => {
      const id = word + sub + col, mat = skin[id] = skin[id] || pic(160, 160, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffffff'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.fillStyle = '#0d1117'; c.fillText(word, w / 2, 62); c.font = '700 40px "Barlow Condensed",system-ui,Arial'; c.fillText(sub, w / 2, 124); }, word.length > 2 ? 60 : 92);
      const g = new T.Group(), b = new T.Mesh(new T.BoxGeometry(S, S, .03), new T.MeshLambertMaterial({ color: '#1b2430' })), f = new T.Mesh(new T.PlaneGeometry(S, S), mat); f.position.z = .017; g.add(b, f); g.position.set(x, y, z); keys.push({ mesh: g, home, on, move, turn });
    };
    const blue = '#38d6ff', white = '#f2f6fa', sand = '#ffd84d';
    // Rote Ecke: schieben, drehen, Höhe. Steht links neben der Stange und bleibt beim Drehen gerade.
    const ax = i => -.3 - (3 - i) * G, ay = j => 1.5 - j * G, z = .05;
    [['1 m', 1], ['10 cm', .1]].forEach(([t, d], j) => [['←', [-d, 0, 0]], ['→', [d, 0, 0]], ['weg', [0, 0, -d]], ['her', [0, 0, d]]].forEach(([w, m], i) => key('Move', ax(i), ay(j), z, w, t, blue, 'Move', m)));
    [['↺', '10°', 10], ['↻', '10°', -10], ['↺', '1°', 1], ['↻', '1°', -1]].forEach(([w, t, a], i) => key('Move', ax(i), ay(2), z, w, t, white, 'Turn', null, [0, a, 0]));
    [['hoch', '10 cm', .1], ['tief', '10 cm', -.1], ['hoch', '2 cm', .02], ['tief', '2 cm', -.02]].forEach(([w, t, d], i) => key('Move', ax(i), ay(3), z, w, t, sand, 'Move', [0, d, 0]));
    // Blaue Ecke: dreht um die rote Stange, der Schritt gilt genau hier. Darunter Höhe nur an diesem Ende.
    const bx = i => W + .3 + i * G;
    [['weg', '50 cm', .5], ['her', '50 cm', -.5], ['weg', '10 cm', .1], ['her', '10 cm', -.1]].forEach(([w, t, d], i) => key('TiltC', bx(i), ay(1), z, w, t, white, 'Turn', null, [0, deg(d / W), 0]));
    const lift = [['hoch', '10 cm', .1], ['tief', '10 cm', -.1], ['hoch', '2 cm', .02], ['tief', '2 cm', -.02]];
    lift.forEach(([w, t, d], i) => key('TiltC', bx(i), ay(2), z, w, t, sand, 'TiltB', null, [0, 0, deg(d / W)]));
    lift.forEach(([w, t, d], i) => key('TiltC', ax(i), ay(2), z - H, w, t, sand, 'TiltC', null, [deg(d / H), 0, 0]));     // hintere Ecke
    return keys;
  }
  const can = () => { try { return document.createElement('a').relList.supports('ar'); } catch { return false; } };
  let url = null;
  async function make(plan) { const b = await build(scene(plan)); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); return url; }
  function open(u) { const a = document.createElement('a'); a.rel = 'ar'; a.download = 'parcours.usdz'; a.href = u + '#allowsContentScaling=0'; a.appendChild(document.createElement('img')); a.click(); }
  window.Usdz = { can, make, open, file: plan => build(scene(plan)) };
})();
