/* ══════════════════════════════════════════════════════════════════════
   KOCHI NEW YEAR — the live 3D scene after the New Year film.

   Fort Kochi beach at midnight on 31 December, the way the Cochin
   Carnival does it: Chinese fishing nets on the shore, palms, festoon
   lights over the crowd, and the giant Pappanji — the old man of the
   year that's gone, in his red coat and hat — standing over everyone
   while the countdown runs in the sky. Tap him (or wait for zero) and he
   catches fire, bursts apart in fireworks, the crowd jumps, "2027"
   lights up, and the card is handed over.

   Built with three.js (vendor/three.min.js, r128, MIT). Everything is
   made from primitives here — no models to download.

   KochiScene.create(container, opts) → { start, resize, dispose, show }
     opts.to          the guest's name (for "Happy New Year, Anna!")
     opts.year        the year that is coming ("2027")
     opts.sfx         { launch(pan), boom(pan,size), tick(hi), cheer(), fire(on) }
     opts.onCard      called once, a few seconds after the burst
     opts.reduced     prefers-reduced-motion
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var T = window.THREE;

  function glowTexture(inner, outer) {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, inner || "rgba(255,255,255,1)"); r.addColorStop(0.25, inner || "rgba(255,255,255,.9)");
    r.addColorStop(1, outer || "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c); return t;
  }

  function textSprite(w, h, scale) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var tex = new T.CanvasTexture(c);
    var mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
    var s = new T.Sprite(mat); s.scale.set(scale * w / h, scale, 1); s.renderOrder = 10;
    s.userData = { canvas: c, ctx: c.getContext("2d"), tex: tex };
    return s;
  }
  function drawText(s, lines) {
    var d = s.userData, g = d.ctx, W = d.canvas.width, H = d.canvas.height;
    g.clearRect(0, 0, W, H);
    lines.forEach(function (l) {
      g.font = l.font; g.textAlign = "center"; g.textBaseline = "middle";
      g.shadowColor = l.glow || "rgba(255,190,90,.9)"; g.shadowBlur = l.blur || 30;
      if (l.gradient) {
        var gr = g.createLinearGradient(0, l.y - l.size / 2, 0, l.y + l.size / 2);
        gr.addColorStop(0, "#fffbe6"); gr.addColorStop(0.55, "#f6d57a"); gr.addColorStop(1, "#d89f35");
        g.fillStyle = gr;
      } else g.fillStyle = l.color || "#fff3d0";
      g.fillText(l.text, W / 2, l.y);
      g.shadowBlur = 0; g.fillText(l.text, W / 2, l.y);
    });
    d.tex.needsUpdate = true;
  }

  var PAL = [0xffd678, 0xff8fa0, 0xfff5dc, 0x8fd8ff, 0xff7a46, 0xc8a0ff, 0x9dff9a];

  function create(container, opts) {
    opts = opts || {};
    var sfx = opts.sfx || {};
    var reduced = Boolean(opts.reduced);
    var W = container.clientWidth || 1, H = container.clientHeight || 1;

    var renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(W, H);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer";
    container.appendChild(renderer.domElement);

    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x0b0d1f, 0.0085);
    var camera = new T.PerspectiveCamera(50, W / H, 0.1, 600);
    var target = new T.Vector3(0, 9, -6);

    /* ── sky, stars, moon ── */
    var skyGeo = new T.SphereGeometry(400, 32, 16);
    var skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { flash: { value: 0 } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform float flash; varying vec3 vP; void main(){ float h = clamp(vP.y,0.0,1.0); vec3 top = vec3(0.02,0.03,0.10); vec3 hor = vec3(0.16,0.10,0.22); vec3 c = mix(hor, top, pow(h,0.55)); c += vec3(0.35,0.22,0.12)*flash*(1.0-h); gl_FragColor = vec4(c,1.0); }",
    });
    scene.add(new T.Mesh(skyGeo, skyMat));

    var starGeo = new T.BufferGeometry(), sp = [];
    for (var i = 0; i < 1400; i++) {
      var th = Math.random() * Math.PI * 2, ph = Math.acos(Math.random() * 0.9), r = 380;
      sp.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) + 10, r * Math.sin(ph) * Math.sin(th));
    }
    starGeo.setAttribute("position", new T.Float32BufferAttribute(sp, 3));
    var stars = new T.Points(starGeo, new T.PointsMaterial({ size: 1.6, color: 0xdfe6ff, transparent: true, opacity: 0.8, fog: false, depthWrite: false }));
    scene.add(stars);

    var glow = glowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)");
    var moon = new T.Mesh(new T.SphereGeometry(6, 24, 16), new T.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
    moon.position.set(-70, 60, -230); scene.add(moon);
    var moonGlow = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xffe9b8, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
    moonGlow.scale.set(60, 60, 1); moonGlow.position.copy(moon.position); scene.add(moonGlow);

    /* ── light ── */
    scene.add(new T.HemisphereLight(0x3a4a8a, 0x2a1a10, 0.55));
    var moonLight = new T.DirectionalLight(0xbfd0ff, 0.35); moonLight.position.set(-60, 80, -100); scene.add(moonLight);
    var spotL = new T.SpotLight(0xffc98a, 1.4, 60, 0.5, 0.6, 1.2); spotL.position.set(-9, 1, 4); spotL.target.position.set(0, 8, -6); scene.add(spotL, spotL.target);
    var spotR = new T.SpotLight(0xff9a6a, 1.25, 60, 0.5, 0.6, 1.2); spotR.position.set(9, 1, 4); spotR.target.position.set(0, 8, -6); scene.add(spotR, spotR.target);
    var fireLight = new T.PointLight(0xff7a2a, 0, 70, 1.6); fireLight.position.set(0, 5, -4.5); scene.add(fireLight);
    var skyFlash = new T.PointLight(0xffd8a0, 0, 220, 1.2); skyFlash.position.set(0, 30, -10); scene.add(skyFlash);

    /* ── the beach and the sea ── */
    var sand = new T.Mesh(new T.PlaneGeometry(320, 70), new T.MeshStandardMaterial({ color: 0x3b3126, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0, 10); scene.add(sand);
    var sea = new T.Mesh(new T.PlaneGeometry(700, 300, 1, 1), new T.MeshStandardMaterial({ color: 0x081a33, roughness: 0.28, metalness: 0.65 }));
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.06, -170); scene.add(sea);
    /* the far shore: Vypeen and Bolgatty lights along the horizon */
    var cityGeo = new T.BufferGeometry(), cp = [], cc = [];
    for (var k = 0; k < 420; k++) {
      cp.push((Math.random() - 0.5) * 560, 0.4 + Math.random() * Math.random() * 6, -300 - Math.random() * 15);
      var warm = Math.random() < 0.8; cc.push(1, warm ? 0.78 : 0.9, warm ? 0.45 : 1);
    }
    cityGeo.setAttribute("position", new T.Float32BufferAttribute(cp, 3));
    cityGeo.setAttribute("color", new T.Float32BufferAttribute(cc, 3));
    scene.add(new T.Points(cityGeo, new T.PointsMaterial({ size: 1.4, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })));

    /* ── the Chinese fishing nets of Fort Kochi ── */
    var wood = new T.MeshStandardMaterial({ color: 0x2b1e15, roughness: 0.9 });
    function pole(a, b, rad) {
      var d = new T.Vector3().subVectors(b, a), len = d.length();
      var m = new T.Mesh(new T.CylinderGeometry(rad, rad, len, 6), wood);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return m;
    }
    function fishingNet(x, z, rot, s) {
      var g = new T.Group();
      var base = new T.Vector3(0, 0.6, 0);
      var tip = new T.Vector3(0, 9, -14), back = new T.Vector3(0, 7, 7);
      [-1.6, 1.6].forEach(function (o) {
        g.add(pole(new T.Vector3(o, 0.6, 0), tip.clone().add(new T.Vector3(o * 0.2, 0, 0)), 0.13));
        g.add(pole(new T.Vector3(o, 0.6, 0), back.clone().add(new T.Vector3(o * 0.3, 0, 0)), 0.11));
      });
      g.add(pole(base.clone().add(new T.Vector3(-2, 0, 1)), base.clone().add(new T.Vector3(2, 0, 1)), 0.18));
      var deck = new T.Mesh(new T.BoxGeometry(5, 0.4, 3), wood); deck.position.set(0, 0.3, 0.5); g.add(deck);
      /* the net hanging from the tip, and the stone weights on the ropes behind */
      var netPts = [], n = 8, size = 7;
      var top = tip.clone();
      for (var i = 0; i <= n; i++) {
        var a = -size / 2 + size * i / n;
        netPts.push(top.x + a, top.y - 0.2, top.z, top.x + a * 0.55, top.y - 5, top.z - 1.2);
        netPts.push(top.x - size / 2, top.y - 0.2 - i * 0.6, top.z - i * 0.15, top.x + size / 2, top.y - 0.2 - i * 0.6, top.z - i * 0.15);
      }
      var net = new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(netPts, 3)), new T.LineBasicMaterial({ color: 0x5a4a3a, transparent: true, opacity: 0.7 }));
      g.add(net);
      for (var j = 0; j < 5; j++) {
        var stone = new T.Mesh(new T.SphereGeometry(0.35, 8, 6), new T.MeshStandardMaterial({ color: 0x4a4540, roughness: 1 }));
        stone.position.set(-1 + j * 0.5, 4 - j * 0.3, 5.5 - j * 0.2); g.add(stone);
        g.add(pole(stone.position.clone(), back.clone(), 0.02));
      }
      g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s);
      scene.add(g);
    }
    fishingNet(-34, -26, 0.35, 1.1);
    fishingNet(-20, -30, 0.15, 1);
    fishingNet(26, -30, -0.3, 1.05);

    /* ── palms ── */
    var trunkMat = new T.MeshStandardMaterial({ color: 0x3a2a1e, roughness: 1 });
    var leafMat = new T.MeshStandardMaterial({ color: 0x173a1c, roughness: 0.9, side: T.DoubleSide });
    function palm(x, z, h, lean) {
      var g = new T.Group();
      var curve = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(lean * 0.3, h * 0.4, 0), new T.Vector3(lean * 0.8, h * 0.8, 0), new T.Vector3(lean, h, 0)]);
      g.add(new T.Mesh(new T.TubeGeometry(curve, 12, 0.3, 6), trunkMat));
      var top = curve.getPoint(1);
      for (var i = 0; i < 9; i++) {
        var leaf = new T.Mesh(new T.ConeGeometry(0.55, 5.5, 4, 1, true), leafMat);
        leaf.geometry.translate(0, -2.75, 0);
        leaf.scale.set(1, 1, 0.12);
        leaf.position.copy(top);
        leaf.rotation.set(0, i / 9 * Math.PI * 2, 0);
        leaf.rotateX(-1.95 + Math.random() * 0.35);
        g.add(leaf);
      }
      g.position.set(x, 0, z); scene.add(g);
      return g;
    }
    var palms = [palm(-17, -9, 11, 1.6), palm(-24, -3, 13, -1.2), palm(18, -10, 12, -1.4), palm(25, -2, 10, 1.5), palm(-11, -18, 9, 0.8), palm(13, -19, 10, -0.6)];

    /* ── festoon lights over the plaza ── */
    var bulbPos = [], bulbCol = [], cols = [[1, 0.85, 0.55], [1, 0.3, 0.3], [0.4, 1, 0.5], [1, 0.75, 0.2], [0.5, 0.7, 1]];
    function festoon(a, b, sag, n) {
      for (var i = 0; i <= n; i++) {
        var t = i / n, p = new T.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(t * Math.PI) * sag;
        bulbPos.push(p.x, p.y, p.z);
        var c = cols[i % cols.length]; bulbCol.push(c[0], c[1], c[2]);
      }
    }
    [[-20, 13, -12, 20, 13, -12], [-22, 11, 2, 22, 11, 2], [-16, 12, -12, -18, 10, 8], [16, 12, -12, 18, 10, 8], [-20, 13, -12, 0, 16, -8], [20, 13, -12, 0, 16, -8]].forEach(function (s) {
      festoon(new T.Vector3(s[0], s[1], s[2]), new T.Vector3(s[3], s[4], s[5]), 2.2, 34);
    });
    var bulbGeo = new T.BufferGeometry();
    bulbGeo.setAttribute("position", new T.Float32BufferAttribute(bulbPos, 3));
    bulbGeo.setAttribute("color", new T.Float32BufferAttribute(bulbCol, 3));
    var bulbs = new T.Points(bulbGeo, new T.PointsMaterial({ size: 0.9, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(bulbs);

    /* ── the crowd, with their phones up ── */
    var crowdN = 170;
    var bodyMesh = new T.InstancedMesh(new T.CylinderGeometry(0.28, 0.34, 1.35, 6), new T.MeshStandardMaterial({ color: 0x0c0c14, roughness: 1 }), crowdN);
    var headMesh = new T.InstancedMesh(new T.SphereGeometry(0.24, 8, 6), new T.MeshStandardMaterial({ color: 0x0e0d14, roughness: 1 }), crowdN);
    var people = [], phonePos = [];
    for (var pi = 0; pi < crowdN; pi++) {
      var row = Math.random();
      var px = (Math.random() - 0.5) * 34, pz = 5 + row * 10;
      if (Math.abs(px) < 3.2 && pz < 5) pz += 3;
      var ph2 = 0.9 + Math.random() * 0.25;
      people.push({ x: px, z: pz, s: ph2, phase: Math.random() * 6.28, jump: 0 });
      if (Math.random() < 0.35) phonePos.push(px + 0.3, 1.9 * ph2 + 0.4, pz - 0.1);
    }
    var dummy = new T.Object3D();
    function placeCrowd(time, excite) {
      for (var i = 0; i < crowdN; i++) {
        var p = people[i];
        var bob = excite > 0 ? Math.max(0, Math.sin(time * 9 + p.phase)) * 0.45 * excite : Math.sin(time * 1.5 + p.phase) * 0.03;
        dummy.position.set(p.x, 0.68 * p.s + bob, p.z); dummy.scale.set(1, p.s, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        bodyMesh.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, 1.5 * p.s + bob, p.z); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        headMesh.setMatrixAt(i, dummy.matrix);
      }
      bodyMesh.instanceMatrix.needsUpdate = true; headMesh.instanceMatrix.needsUpdate = true;
    }
    placeCrowd(0, 0);
    scene.add(bodyMesh, headMesh);
    var phones = new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(phonePos, 3)),
      new T.PointsMaterial({ size: 0.5, map: glow, color: 0xcfe2ff, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(phones);

    /* ── Pappanji ── */
    var papp = new T.Group(), parts = [];
    var red = new T.MeshStandardMaterial({ color: 0xb3121a, roughness: 0.7, emissive: 0x120000 });
    var white = new T.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.95, emissive: 0x1a1a1a });
    var skin = new T.MeshStandardMaterial({ color: 0xf0c2a0, roughness: 0.8, emissive: 0x1a0c06 });
    var black = new T.MeshStandardMaterial({ color: 0x15110f, roughness: 0.6 });
    var gold = new T.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.35, metalness: 0.8, emissive: 0x201000 });
    function part(geo, mat, x, y, z, rx, ry, rz) {
      var m = new T.Mesh(geo, mat.clone()); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0);
      papp.add(m); parts.push(m); return m;
    }
    /* boots and legs */
    part(new T.BoxGeometry(1.1, 0.8, 1.8), black, -0.85, 0.4, 0.25);
    part(new T.BoxGeometry(1.1, 0.8, 1.8), black, 0.85, 0.4, 0.25);
    part(new T.CylinderGeometry(0.62, 0.55, 3.4, 12), red, -0.85, 2.4, 0);
    part(new T.CylinderGeometry(0.62, 0.55, 3.4, 12), red, 0.85, 2.4, 0);
    /* the coat */
    var coatPts = [];
    [[2.35, 0], [2.3, 0.6], [2.05, 1.6], [1.95, 2.6], [1.85, 3.4], [1.55, 4.2], [0.9, 4.6], [0.0, 4.65]].forEach(function (p) { coatPts.push(new T.Vector2(p[0], p[1])); });
    part(new T.LatheGeometry(coatPts, 24), red, 0, 3.9, 0);
    part(new T.TorusGeometry(2.3, 0.32, 10, 28), white, 0, 3.95, 0, Math.PI / 2);
    part(new T.BoxGeometry(0.7, 4.3, 0.4), white, 0, 6.1, 1.95, -0.08);
    part(new T.TorusGeometry(2.0, 0.26, 10, 28), black, 0, 5.6, 0, Math.PI / 2);
    part(new T.BoxGeometry(0.9, 0.7, 0.3), gold, 0, 5.6, 2.12);
    /* arms raised to the crowd, with white gloves */
    var armL = part(new T.CylinderGeometry(0.5, 0.45, 3.6, 12), red, -2.4, 8.6, 0.2, 0, 0, 0.75);
    var armR = part(new T.CylinderGeometry(0.5, 0.45, 3.6, 12), red, 2.4, 8.6, 0.2, 0, 0, -0.75);
    part(new T.TorusGeometry(0.5, 0.18, 8, 16), white, -3.55, 9.85, 0.2, Math.PI / 2, 0, 0.75);
    part(new T.TorusGeometry(0.5, 0.18, 8, 16), white, 3.55, 9.85, 0.2, Math.PI / 2, 0, -0.75);
    var gloveL = part(new T.SphereGeometry(0.62, 12, 10), white, -3.85, 10.25, 0.2);
    var gloveR = part(new T.SphereGeometry(0.62, 12, 10), white, 3.85, 10.25, 0.2);
    /* head: face, beard, moustache, nose, eyes, round spectacles */
    part(new T.SphereGeometry(1.25, 24, 18), skin, 0, 9.65, 0);
    var beardPts = [];
    [[0.0, -2.2], [0.7, -2.0], [1.2, -1.4], [1.45, -0.6], [1.4, 0.1], [1.2, 0.5]].forEach(function (p) { beardPts.push(new T.Vector2(p[0], p[1])); });
    part(new T.LatheGeometry(beardPts, 20, 0, Math.PI), white, 0, 9.3, 0.15, 0, -Math.PI / 2);
    part(new T.SphereGeometry(0.42, 12, 10), white, -0.38, 9.4, 1.1).scale.set(1.3, 0.55, 0.7);
    part(new T.SphereGeometry(0.42, 12, 10), white, 0.38, 9.4, 1.1).scale.set(1.3, 0.55, 0.7);
    part(new T.SphereGeometry(0.24, 12, 10), new T.MeshStandardMaterial({ color: 0xe88a7a, roughness: 0.6 }), 0, 9.7, 1.26);
    part(new T.SphereGeometry(0.11, 8, 6), black, -0.42, 10.05, 1.08);
    part(new T.SphereGeometry(0.11, 8, 6), black, 0.42, 10.05, 1.08);
    part(new T.TorusGeometry(0.3, 0.05, 8, 20), gold, -0.42, 10.05, 1.17);
    part(new T.TorusGeometry(0.3, 0.05, 8, 20), gold, 0.42, 10.05, 1.17);
    part(new T.BoxGeometry(0.25, 0.05, 0.05), gold, 0, 10.07, 1.2);
    part(new T.SphereGeometry(0.2, 10, 8), white, 0, 10.62, 1.02).scale.set(2.2, 0.5, 0.6); /* eyebrows */
    /* the hat */
    var hat = part(new T.ConeGeometry(1.25, 3, 20), red, 0.25, 12.0, -0.1, -0.15, 0, -0.22);
    part(new T.TorusGeometry(1.22, 0.34, 10, 28), white, 0, 10.75, 0, Math.PI / 2 - 0.08);
    var pom = part(new T.SphereGeometry(0.46, 14, 10), white, 0.62, 13.35, -0.32);
    /* a platform of straw and wood under him */
    var plinth = new T.Mesh(new T.CylinderGeometry(3.4, 3.8, 0.8, 20), new T.MeshStandardMaterial({ color: 0x6a4a28, roughness: 1 }));
    plinth.position.y = -0.2;
    papp.add(plinth);
    papp.position.set(0, 0.6, -6);
    papp.scale.setScalar(1.15);
    scene.add(papp);
    parts.forEach(function (m) { m.userData.home = { p: m.position.clone(), r: m.rotation.clone() }; });

    /* ── the countdown in the sky ── */
    var counter = textSprite(1024, 512, 4.6);
    counter.position.set(0, 19.4, -6); scene.add(counter);
    var banner = textSprite(2048, 512, 4.4);
    banner.position.set(0, 17.6, -6); banner.material.opacity = 0; scene.add(banner);

    /* ── fire and fireworks ── */
    var fireTex = glowTexture("rgba(255,220,150,1)", "rgba(255,90,0,0)");
    var FIRE_N = 700, firePos = new Float32Array(FIRE_N * 3), fireCol = new Float32Array(FIRE_N * 3), fireData = [];
    for (var f = 0; f < FIRE_N; f++) fireData.push({ life: 0, max: 0, vx: 0, vy: 0, vz: 0 });
    var fireGeo = new T.BufferGeometry();
    fireGeo.setAttribute("position", new T.BufferAttribute(firePos, 3));
    fireGeo.setAttribute("color", new T.BufferAttribute(fireCol, 3));
    var fire = new T.Points(fireGeo, new T.PointsMaterial({ size: 2.6, map: fireTex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    fire.frustumCulled = false; scene.add(fire);
    var fireOn = 0, fireNext = 0;
    function spawnFire(i) {
      var d = fireData[i], a = Math.random() * Math.PI * 2, rr = Math.random() * 2.6;
      var h = Math.random() * 12 * Math.min(1, fireOn);
      firePos[i * 3] = Math.cos(a) * rr * (1 - h / 16); firePos[i * 3 + 1] = 0.6 + h; firePos[i * 3 + 2] = -6 + Math.sin(a) * rr * 0.7 + 1.2;
      d.vx = (Math.random() - 0.5) * 0.8; d.vy = 2.5 + Math.random() * 4; d.vz = (Math.random() - 0.5) * 0.8;
      d.life = 0; d.max = 0.5 + Math.random() * 0.9;
    }

    var bursts = [], rockets = [];
    function burstAt(pos, color, big) {
      var n = Math.round((150 + Math.random() * 90) * (big || 1));
      var geo = new T.BufferGeometry(), p = new Float32Array(n * 3), lp = new Float32Array(n * 6), col = new Float32Array(n * 3), lc = new Float32Array(n * 6), v = [];
      var c1 = new T.Color(color), c2 = new T.Color(PAL[(Math.random() * PAL.length) | 0]);
      var speed = (9 + Math.random() * 5) * (big ? 1.2 : 1), ring = Math.random() < 0.22, axis = new T.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();
      for (var i = 0; i < n; i++) {
        var dir = new T.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        if (ring) dir.sub(axis.clone().multiplyScalar(dir.dot(axis))).normalize();
        var s = speed * (ring ? 1 : 0.65 + Math.random() * 0.35);
        v.push(dir.multiplyScalar(s));
        p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z;
        var c = i % 3 ? c1 : c2;
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        for (var k2 = 0; k2 < 2; k2++) { lc[i * 6 + k2 * 3] = c.r * (k2 ? 1 : 0.15); lc[i * 6 + k2 * 3 + 1] = c.g * (k2 ? 1 : 0.15); lc[i * 6 + k2 * 3 + 2] = c.b * (k2 ? 1 : 0.15); lp[i * 6 + k2 * 3] = pos.x; lp[i * 6 + k2 * 3 + 1] = pos.y; lp[i * 6 + k2 * 3 + 2] = pos.z; }
      }
      geo.setAttribute("position", new T.BufferAttribute(p, 3));
      geo.setAttribute("color", new T.BufferAttribute(col, 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ size: 1.1, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      var lgeo = new T.BufferGeometry();
      lgeo.setAttribute("position", new T.BufferAttribute(lp, 3));
      lgeo.setAttribute("color", new T.BufferAttribute(lc, 3));
      var lines = new T.LineSegments(lgeo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      pts.frustumCulled = lines.frustumCulled = false;
      scene.add(pts, lines);
      bursts.push({ pts: pts, lines: lines, v: v, n: n, age: 0, life: 2.2 + Math.random() * 0.8, tw: Math.random() < 0.4 });
      var pan = Math.max(-1, Math.min(1, pos.clone().project(camera).x));
      sfx.boom && sfx.boom(pan, big ? 1.3 : Math.min(1.2, 30 / camera.position.distanceTo(pos)));
      flash = Math.min(1.4, flash + (big ? 0.9 : 0.45));
      skyFlash.color.copy(c1); skyFlash.position.copy(pos);
    }
    function rocket(to, color, big) {
      var from = new T.Vector3(to.x * 0.6 + (Math.random() - 0.5) * 6, 0.5, Math.min(2, to.z + 8));
      var geo = new T.BufferGeometry(), p = new Float32Array(3 * 8);
      for (var i = 0; i < 8; i++) { p[i * 3] = from.x; p[i * 3 + 1] = from.y; p[i * 3 + 2] = from.z; }
      geo.setAttribute("position", new T.BufferAttribute(p, 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ size: 0.8, map: glow, color: 0xffe2b0, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      pts.frustumCulled = false; scene.add(pts);
      rockets.push({ pts: pts, from: from, to: to, t: 0, dur: 1.0 + Math.random() * 0.4, color: color || PAL[(Math.random() * PAL.length) | 0], big: big });
      sfx.launch && sfx.launch(Math.max(-1, Math.min(1, to.clone().project(camera).x)));
    }
    function randomSky(spread) {
      return new T.Vector3((Math.random() - 0.5) * (spread || 50), 18 + Math.random() * 16, -14 - Math.random() * 26);
    }

    /* ── the story of the night ── */
    var state = "count", countFrom = 10, countStart = 0, lastSec = -1, burnAt = 0, boomAt = 0, cardAt = 0, cardGiven = false, excite = 0, flash = 0, shake = 0;
    var lastAuto = 0;
    function showCount(n) {
      drawText(counter, [
        { text: "MIDNIGHT IN", font: "700 54px Lato, sans-serif", y: 80, color: "#f6d57a", blur: 18 },
        { text: String(n), font: "500 330px 'Cormorant Garamond', Georgia, serif", y: 300, gradient: true, size: 280 },
      ]);
    }
    function ignite() {
      if (state !== "count") return;
      state = "burn"; burnAt = clock; fireOn = 0.01;
      drawText(counter, [{ text: "🔥", font: "300px serif", y: 270 }]);
      counter.material.opacity = 0;
      sfx.fire && sfx.fire(true);
    }
    function explode() {
      state = "boom"; boomAt = clock; shake = 1; excite = 1;
      sfx.fire && sfx.fire(false);
      sfx.cheer && sfx.cheer();
      parts.forEach(function (m) {
        var dir = new T.Vector3().copy(m.getWorldPosition(new T.Vector3())).sub(new T.Vector3(0, 6, -6));
        dir.y = Math.abs(dir.y) + 2; dir.normalize();
        m.userData.v = dir.multiplyScalar(8 + Math.random() * 10);
        m.userData.w = new T.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
        m.material.transparent = true;
      });
      burstAt(new T.Vector3(0, 11, -6), 0xffd678, 2.2);
      for (var i = 0; i < 12; i++) (function (i) { setTimeout(function () { rocket(randomSky(56), null, i % 4 === 0); }, 250 + i * 210); })(i);
      drawText(banner, [
        { text: opts.year || "2027", font: "500 230px 'Cormorant Garamond', Georgia, serif", y: 170, gradient: true, size: 200 },
        { text: "Happy New Year, " + (opts.to || "") + "!", font: "400 150px 'Great Vibes', cursive", y: 400, gradient: true, size: 140 },
      ]);
    }
    function reset() {
      state = "count"; countStart = clock; lastSec = -1; cardGiven = false; excite = 0; fireOn = 0;
      parts.forEach(function (m) { m.position.copy(m.userData.home.p); m.rotation.copy(m.userData.home.r); m.material.opacity = 1; m.material.transparent = false; m.material.color.copy(m.userData.baseColor || m.material.color); m.visible = true; m.userData.v = null; });
      papp.visible = true; plinth.visible = true;
      counter.material.opacity = 1; banner.material.opacity = 0;
    }
    parts.forEach(function (m) { m.userData.baseColor = m.material.color.clone(); });

    /* ── camera: a slow push in, then drag to look around ── */
    var yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, dist = 26, distTo = 26, intro = 0;
    function placeCamera(dt) {
      yaw += (yawTo - yaw) * Math.min(1, dt * 4); pitch += (pitchTo - pitch) * Math.min(1, dt * 4);
      intro = Math.min(1, intro + dt / 3.2);
      var e = 1 - Math.pow(1 - intro, 3);
      var d = dist + (1 - e) * 22;
      dist += (distTo - dist) * Math.min(1, dt * 3);
      var y0 = 4.6 + (1 - e) * 8 + pitch * 10;
      camera.position.set(target.x + Math.sin(yaw) * d, y0, target.z + Math.cos(yaw) * d);
      if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.6; camera.position.y += (Math.random() - 0.5) * shake * 0.6; }
      camera.lookAt(target.x, target.y + (1 - e) * 2, target.z);
    }

    var ray = new T.Raycaster(), ndc = new T.Vector2(), downAt = null, moved = 0;
    var el = renderer.domElement;
    function toNdc(e) { var r = el.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); }
    el.addEventListener("pointerdown", function (e) { downAt = { x: e.clientX, y: e.clientY, yaw: yawTo, pitch: pitchTo }; moved = 0; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
    el.addEventListener("pointermove", function (e) {
      if (!downAt) return;
      var dx = e.clientX - downAt.x, dy = e.clientY - downAt.y; moved = Math.max(moved, Math.hypot(dx, dy));
      yawTo = Math.max(-0.75, Math.min(0.75, downAt.yaw - dx / el.clientWidth * 1.6));
      pitchTo = Math.max(-0.25, Math.min(0.55, downAt.pitch + dy / el.clientHeight * 0.9));
    });
    el.addEventListener("pointerup", function (e) {
      if (!downAt) return;
      var tap = moved < 10; downAt = null;
      if (!tap) return;
      toNdc(e); ray.setFromCamera(ndc, camera);
      if (state === "count" && ray.intersectObjects(parts, false).length) { ignite(); return; }
      var to = ray.ray.at(Math.max(25, Math.min(45, 30 / Math.max(0.2, ray.ray.direction.y + 0.35))), new T.Vector3());
      to.y = Math.max(14, Math.min(36, to.y));
      rocket(to);
    });
    el.addEventListener("wheel", function (e) { distTo = Math.max(14, Math.min(34, distTo + e.deltaY * 0.01)); e.preventDefault(); }, { passive: false });

    /* ── the loop ── */
    var clock = 0, last = 0, running = false, raf = 0;
    var tmp = new T.Vector3();
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      if (document.visibilityState !== "visible") return;
      clock += dt;

      /* countdown */
      if (state === "count") {
        var left = Math.max(0, Math.ceil(countFrom - (clock - countStart)));
        if (left !== lastSec) { lastSec = left; if (left > 0) { showCount(left); sfx.tick && sfx.tick(left <= 3); } }
        if (left === 0) ignite();
        counter.position.y = 19.4 + Math.sin(clock * 2) * 0.12;
        papp.rotation.y = Math.sin(clock * 0.6) * 0.06;
        armL.rotation.z = 0.75 + Math.sin(clock * 2.4) * 0.12; armR.rotation.z = -0.75 - Math.sin(clock * 2.4 + 1) * 0.12;
      }
      /* burning: the fire climbs him, he glows and darkens */
      if (state === "burn") {
        fireOn = Math.min(1.3, fireOn + dt * 0.75);
        parts.forEach(function (m) { if (m.material.emissive) m.material.emissive.setRGB(0.6 * fireOn, 0.18 * fireOn, 0.02); m.material.color.lerp(new T.Color(0x2a1208), dt * 0.35); });
        papp.rotation.z = Math.sin(clock * 14) * 0.006 * fireOn;
        if (clock - burnAt > 2.6) explode();
      }
      if (fireOn > 0) {
        fireLight.intensity = (state === "boom" ? Math.max(0, 4 - (clock - boomAt) * 1.5) : 3.5 * fireOn) * (0.8 + Math.random() * 0.4);
        var pos = fireGeo.attributes.position.array, col = fireGeo.attributes.color.array;
        var spawnRate = state === "burn" ? 420 * fireOn : Math.max(0, 260 - (clock - boomAt) * 70);
        fireNext += spawnRate * dt;
        for (var i = 0; i < FIRE_N; i++) {
          var d = fireData[i];
          if (d.life >= d.max) { if (fireNext >= 1) { spawnFire(i); fireNext -= 1; } else { pos[i * 3 + 1] = -100; continue; } }
          d.life += dt; var k = d.life / d.max;
          pos[i * 3] += d.vx * dt; pos[i * 3 + 1] += d.vy * dt; pos[i * 3 + 2] += d.vz * dt;
          col[i * 3] = 1 * (1 - k * 0.3); col[i * 3 + 1] = 0.75 * (1 - k) + 0.1; col[i * 3 + 2] = 0.25 * (1 - k);
          var fade = Math.sin(Math.PI * Math.min(1, k * 1.2));
          col[i * 3] *= fade; col[i * 3 + 1] *= fade; col[i * 3 + 2] *= fade;
        }
        fireGeo.attributes.position.needsUpdate = true; fireGeo.attributes.color.needsUpdate = true;
      }
      /* the burst: his pieces fly, the crowd jumps, the sky fills */
      if (state === "boom") {
        var since = clock - boomAt;
        parts.forEach(function (m) {
          if (!m.userData.v) return;
          m.userData.v.y -= 9.8 * dt; m.position.addScaledVector(m.userData.v, dt / papp.scale.x);
          m.rotation.x += m.userData.w.x * dt; m.rotation.y += m.userData.w.y * dt; m.rotation.z += m.userData.w.z * dt;
          m.material.opacity = Math.max(0, 1 - since / 1.6);
          if (m.material.opacity <= 0) m.visible = false;
        });
        plinth.material.color.lerp(new T.Color(0x140a05), dt);
        banner.material.opacity = Math.min(1, Math.max(0, since - 0.6));
        banner.position.y = 17.6 + Math.sin(clock * 1.6) * 0.15;
        excite = Math.max(0.15, 1 - since / 9);
        if (!cardGiven && since > 4.2) { cardGiven = true; opts.onCard && opts.onCard(); }
        if (since > 3 && clock - lastAuto > (since < 14 ? 1.1 : 3.2)) { lastAuto = clock; rocket(randomSky(60)); }
      }
      placeCrowd(clock, excite);

      /* rockets and bursts */
      for (var r = rockets.length - 1; r >= 0; r--) {
        var R = rockets[r]; R.t += dt; var kk = Math.min(1, R.t / R.dur), ee = 1 - Math.pow(1 - kk, 2);
        var arr = R.pts.geometry.attributes.position.array;
        for (var q = 7; q > 0; q--) { arr[q * 3] = arr[(q - 1) * 3]; arr[q * 3 + 1] = arr[(q - 1) * 3 + 1]; arr[q * 3 + 2] = arr[(q - 1) * 3 + 2]; }
        tmp.lerpVectors(R.from, R.to, ee); tmp.x += Math.sin(R.t * 20) * 0.05;
        arr[0] = tmp.x; arr[1] = tmp.y; arr[2] = tmp.z;
        R.pts.geometry.attributes.position.needsUpdate = true;
        if (kk >= 1) { scene.remove(R.pts); R.pts.geometry.dispose(); R.pts.material.dispose(); rockets.splice(r, 1); burstAt(R.to, R.color, R.big); }
      }
      for (var b = bursts.length - 1; b >= 0; b--) {
        var B = bursts[b]; B.age += dt;
        var P = B.pts.geometry.attributes.position.array, L = B.lines.geometry.attributes.position.array;
        for (var n = 0; n < B.n; n++) {
          var v = B.v[n]; v.multiplyScalar(Math.pow(0.35, dt)); v.y -= 4.2 * dt;
          L[n * 6] = P[n * 3]; L[n * 6 + 1] = P[n * 3 + 1]; L[n * 6 + 2] = P[n * 3 + 2];
          P[n * 3] += v.x * dt; P[n * 3 + 1] += v.y * dt; P[n * 3 + 2] += v.z * dt;
          L[n * 6 + 3] = P[n * 3]; L[n * 6 + 4] = P[n * 3 + 1]; L[n * 6 + 5] = P[n * 3 + 2];
          /* the streak behind each spark */
          L[n * 6] = P[n * 3] - v.x * 0.09; L[n * 6 + 1] = P[n * 3 + 1] - v.y * 0.09; L[n * 6 + 2] = P[n * 3 + 2] - v.z * 0.09;
        }
        B.pts.geometry.attributes.position.needsUpdate = true; B.lines.geometry.attributes.position.needsUpdate = true;
        var life = 1 - B.age / B.life;
        B.pts.material.opacity = Math.max(0, life) * (B.tw ? 0.6 + 0.4 * Math.sin(B.age * 30) : 1);
        B.lines.material.opacity = Math.max(0, life * 0.9);
        if (B.age >= B.life) { scene.remove(B.pts, B.lines); B.pts.geometry.dispose(); B.lines.geometry.dispose(); B.pts.material.dispose(); B.lines.material.dispose(); bursts.splice(b, 1); }
      }
      flash *= Math.pow(0.08, dt); shake *= Math.pow(0.05, dt);
      skyMat.uniforms.flash.value = flash * 0.5; skyFlash.intensity = flash * 5;
      bulbs.material.size = 0.85 + Math.sin(clock * 3) * 0.08;
      phones.material.opacity = 0.6 + Math.sin(clock * 5) * 0.25;
      palms.forEach(function (p, i) { p.rotation.z = Math.sin(clock * 0.7 + i) * 0.015; });

      placeCamera(dt);
      renderer.render(scene, camera);
    }

    function resize() {
      W = container.clientWidth || 1; H = container.clientHeight || 1;
      renderer.setSize(W, H); camera.aspect = W / H;
      /* an upright phone sees less sideways: pull back so Pappanji and the sky both fit */
      camera.fov = W / H < 0.8 ? 64 : 50; distTo = W / H < 0.8 ? 31 : 26;
      camera.updateProjectionMatrix();
    }
    resize();

    return {
      start: function () { if (running) return; running = true; countStart = clock; intro = 0; showCount(countFrom); last = 0; raf = requestAnimationFrame(loop); },
      again: function () { reset(); },
      ignite: ignite,
      resize: resize,
      firework: function () { rocket(randomSky(50)); },
      get state() { return state; },
      dispose: function () { cancelAnimationFrame(raf); renderer.dispose(); el.remove(); },
    };
  }

  window.KochiScene = { create: create, supported: function () {
    try { var c = document.createElement("canvas"); return Boolean(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl"))); } catch (e) { return false; }
  } };
})();
