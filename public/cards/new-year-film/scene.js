/* ══════════════════════════════════════════════════════════════════════
   MIDNIGHT IN THE SQUARE — the live 3D scene after the New Year film.

   A boy and a girl in knitted hats and scarves stand on the cobbles of
   an old town square, sparklers in hand, looking up. The countdown runs
   in the sky. Tap a child and their sparkler catches; when both are lit
   (or at zero) they throw their arms up, the sky fills with fireworks,
   the sparks write the new year above the rooftops, and the card is
   handed over. Before and after: the children follow the finger with
   their eyes and heads, hop when they are tapped, the sky answers every
   tap with a firework, and dragging walks around them.

   The children are real models (models/boy.glb, girl.glb: sculpted,
   textured and rigged for this film, nothing licensed from anywhere),
   the square is one rendered panorama with a see-through sky, so the
   fireworks really burst behind the rooftops.

   three.js r128 (vendor/three.min.js), its bloom (vendor/three-post.js)
   and its glTF loader (vendor/three-gltf.js), all MIT.

   NewYearScene.create(container, opts) → { start, again, ignite, resize, firework, state, ready, dispose }
     opts.to       the guest's name   opts.year  the year that is coming
     opts.sfx      { launch(pan), boom(pan,size), tick(hi), cheer(), fizz(n), pop() }
     opts.reduced  true: no hopping, no camera flight, calmer sky
     opts.onCard   called once, a few seconds after midnight
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var T = window.THREE;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  /* where things are on each child, from the sculpt (x right, y up, z toward us) */
  var KIDS = {
    boy: { x: -0.56, yaw: 0.10, side: "R", head: [0, 1.985, 0.015], eye: [0.124, 0.055, 0.218], er: 0.108, hs: 0.92, stick: [[-0.515, 1.52, 0.19], [-0.286, 0.9535, 0.0953]], skin: 0xe79a76, iris: ["#3d2b20", "#150d09"] },
    girl: { x: 0.56, yaw: -0.10, side: "L", head: [0, 1.972, 0.015], eye: [0.124, 0.055, 0.218], er: 0.108, hs: 0.92, stick: [[0.53, 1.5, 0.19], [0.268, 0.958, 0.0958]], skin: 0xeca384, iris: ["#5a3820", "#1c0f08"] },
  };
  var HUES = [[1, 0.26, 0.05], [1, 0.44, 0.07], [1, 0.10, 0.34], [0.72, 0.14, 1], [0.03, 0.80, 0.50], [0.06, 0.46, 1], [1, 0.62, 0.16], [1, 0.16, 0.12]];

  /* ── glowing streaks: every spark and firework trail, as soft ribbons that face the camera ── */
  function Streaks(cap) {
    var g = new T.InstancedBufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.b = new T.InstancedBufferAttribute(new Float32Array(cap * 3), 3); this.c = new T.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    [this.a, this.b, this.c].forEach(function (x) { x.setUsage(T.DynamicDrawUsage); });
    g.setAttribute("iA", this.a); g.setAttribute("iB", this.b); g.setAttribute("iC", this.c); g.instanceCount = 0;
    this.mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { asp: { value: 1 }, px: { value: 0.001 } },
      vertexShader: "attribute vec4 iA; attribute vec3 iB; attribute vec4 iC; uniform float asp, px; varying vec4 vC; varying vec2 vU; void main(){ vec4 h = projectionMatrix*viewMatrix*vec4(iA.xyz,1.0), t = projectionMatrix*viewMatrix*vec4(iB,1.0); vec2 H = h.xy/h.w, L = t.xy/t.w; vec2 d = (H-L)*vec2(asp,1.0); float len = length(d); d = len > 1e-5 ? d/len : vec2(1.0,0.0); vec2 n = vec2(-d.y,d.x); float w = max(iA.w*projectionMatrix[1][1]/h.w, px); vec4 p = mix(t,h,position.x); vec2 o = n*position.y*w*(0.35+0.65*position.x) + d*w*(position.x*2.0-1.0); p.xy += vec2(o.x/asp,o.y)*p.w; gl_Position = p; vC = iC; vU = vec2(position.x,position.y); }",
      fragmentShader: "varying vec4 vC; varying vec2 vU; void main(){ float e = 1.0-vU.y*vU.y; float a = e*e*mix(0.02,1.0,vU.x*vU.x)*(1.0-0.75*smoothstep(0.78,1.0,vU.x))*vC.a; gl_FragColor = vec4(vC.rgb*a, 1.0); }",
    });
    this.mesh = new T.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.g = g; this.n = 0; this.cap = cap;
  }
  Streaks.prototype.push = function (x, y, z, X, Y, Z, w, r, g, b, a) {
    var i = this.n; if (i >= this.cap) return; this.n++;
    var A = this.a.array, B = this.b.array, C = this.c.array, k = i * 4, j = i * 3;
    A[k] = x; A[k + 1] = y; A[k + 2] = z; A[k + 3] = w; B[j] = X; B[j + 1] = Y; B[j + 2] = Z; C[k] = r; C[k + 1] = g; C[k + 2] = b; C[k + 3] = a;
  };
  Streaks.prototype.flush = function () { this.g.instanceCount = this.n; this.a.updateRange.count = this.c.updateRange.count = this.n * 4; this.b.updateRange.count = this.n * 3; this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true; this.n = 0; };

  /* ── soft discs: glows, out-of-focus lights, snow, the letters in the sky ── */
  function Dots(cap) {
    var g = new T.BufferGeometry(); this.p = new T.BufferAttribute(new Float32Array(cap * 3), 3); this.c = new T.BufferAttribute(new Float32Array(cap * 4), 4); this.s = new T.BufferAttribute(new Float32Array(cap * 2), 2);
    [this.p, this.c, this.s].forEach(function (x) { x.setUsage(T.DynamicDrawUsage); });
    g.setAttribute("position", this.p); g.setAttribute("iC", this.c); g.setAttribute("iS", this.s); g.setDrawRange(0, 0);
    this.mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { h: { value: 800 } },
      vertexShader: "attribute vec4 iC; attribute vec2 iS; uniform float h; varying vec4 vC; varying float vK; void main(){ vec4 m = viewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*m; float s = iS.x*projectionMatrix[1][1]*h/gl_Position.w; gl_PointSize = max(s,1.5); vC = iC; vC.a *= min(1.0,(s*s)/2.25); vK = iS.y; }",
      /* k 0: a glow · 1: a lens disc with a brighter rim */
      fragmentShader: "varying vec4 vC; varying float vK; void main(){ vec2 q = gl_PointCoord*2.0-1.0; float d = length(q); if(d>1.0) discard; float g = exp(-d*d*5.5)*(1.0-d); float b = smoothstep(1.0,0.86,d)*(0.55+0.45*smoothstep(0.4,0.95,d)); gl_FragColor = vec4(vC.rgb*mix(g*1.6,b,vK)*vC.a, 1.0); }",
    });
    this.mesh = new T.Points(g, this.mat); this.mesh.frustumCulled = false; this.g = g; this.n = 0; this.cap = cap;
  }
  Dots.prototype.push = function (x, y, z, size, k, r, g, b, a) {
    var i = this.n; if (i >= this.cap) return; this.n++;
    var P = this.p.array, C = this.c.array, S = this.s.array; P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; C[i * 4] = r; C[i * 4 + 1] = g; C[i * 4 + 2] = b; C[i * 4 + 3] = a; S[i * 2] = size; S[i * 2 + 1] = k;
  };
  Dots.prototype.flush = function () { this.g.setDrawRange(0, this.n); this.p.needsUpdate = this.c.needsUpdate = this.s.needsUpdate = true; this.n = 0; };

  function textSprite(w, h, height) {
    var c = document.createElement("canvas"); c.width = w; c.height = h; var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; tex.minFilter = T.LinearFilter; tex.generateMipmaps = false;
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 })); s.scale.set(height * w / h, height, 1); s.renderOrder = 20; s.userData = { c: c, g: c.getContext("2d"), tex: tex, ar: w / h };
    return s;
  }
  function gold(g, y, size) { var q = g.createLinearGradient(0, y - size / 2, 0, y + size / 2); q.addColorStop(0, "#fffbe6"); q.addColorStop(0.5, "#f8d98a"); q.addColorStop(1, "#d9983c"); return q; }

  function eyeTexture(iris) {
    var n = 256, c = document.createElement("canvas"); c.width = c.height = n; var g = c.getContext("2d"), m = n / 2;
    g.fillStyle = "#efe8e0"; g.fillRect(0, 0, n, n);
    var q = g.createRadialGradient(m, m, m * 0.36, m, m, m); q.addColorStop(0, "rgba(255,250,244,1)"); q.addColorStop(1, "rgba(206,170,156,1)"); g.fillStyle = q; g.fillRect(0, 0, n, n);
    var R = m * 0.375; q = g.createRadialGradient(m, m + R * 0.35, R * 0.2, m, m, R); q.addColorStop(0, iris[0]); q.addColorStop(0.72, iris[0]); q.addColorStop(1, iris[1]); g.fillStyle = q; g.beginPath(); g.arc(m, m, R, 0, 7); g.fill();
    g.globalAlpha = 0.16; for (var i = 0; i < 60; i++) { var a = i / 60 * 6.283 + Math.random() * 0.05; g.strokeStyle = i % 2 ? "#d9a566" : "#140a06"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(m + Math.cos(a) * R * 0.62, m + Math.sin(a) * R * 0.62); g.lineTo(m + Math.cos(a) * R * 0.94, m + Math.sin(a) * R * 0.94); g.stroke(); } g.globalAlpha = 1;
    g.lineWidth = 4; g.strokeStyle = "rgba(20,10,8,.75)"; g.beginPath(); g.arc(m, m, R - 1, 0, 7); g.stroke();
    g.fillStyle = "#080404"; g.beginPath(); g.arc(m, m, m * 0.25, 0, 7); g.fill();
    var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }

  function create(container, opts) {
    opts = opts || {};
    var sfx = opts.sfx || {}, base = opts.base || "models/", reduced = Boolean(opts.reduced), year = String(opts.year || "2027");
    var play = function (k, a, b) { if (sfx[k]) sfx[k](a, b); };
    var W = container.clientWidth || 1, H = container.clientHeight || 1, small = Math.min(W, H) < 600;

    var renderer = new T.WebGLRenderer({ antialias: false, powerPreference: "high-performance", stencil: false });
    var gl2 = renderer.capabilities.isWebGL2, half = gl2 && Boolean(renderer.getContext().getExtension("EXT_color_buffer_float") || renderer.getContext().getExtension("EXT_color_buffer_half_float"));
    var PR = Math.min(2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(PR); renderer.setSize(W, H); renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    var el = renderer.domElement;
    el.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer"; container.appendChild(el);
    var aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    var scene = new T.Scene(), camera = new T.PerspectiveCamera(34, W / H, 1.4, 130);
    scene.fog = new T.Fog(0x140a07, 8, 20);

    /* ── loading: everything the scene needs, with one promise at the end ── */
    var manager = new T.LoadingManager(), ready = false, failed = false, texL = new T.TextureLoader(manager);
    function tex(name, srgb, repeat, flip) {
      var t = texL.load(base + name + ".webp"); if (srgb) t.encoding = T.sRGBEncoding; t.flipY = Boolean(flip); t.anisotropy = aniso;
      if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); } return t;
    }

    /* ── the sky: deep teal night, thin cloud that catches the fireworks ── */
    var skyU = { time: { value: 0 }, flash: { value: new T.Color(0, 0, 0) } };
    var sky = new T.Mesh(new T.SphereGeometry(90, 32, 20), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform float time; uniform vec3 flash; varying vec3 vP; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){ float s=0.,a=.5; for(int k=0;k<4;k++){ s+=a*n(p); p*=2.1; a*=.5;} return s; } void main(){ float y = max(vP.y,0.0); vec3 c = mix(vec3(0.050,0.040,0.048),vec3(0.008,0.026,0.044),smoothstep(0.0,0.34,y)); c = mix(c,vec3(0.003,0.010,0.022),smoothstep(0.25,0.9,y)); vec2 u = vP.xz/(y+0.35); float cl = smoothstep(0.42,0.85,fb(u*2.2+vec2(time*0.01,0.0))); c += cl*(vec3(0.012,0.016,0.022)+flash*0.10); c += flash*0.035*(1.0-y); vec2 sg = vec2(atan(vP.x,-vP.z)*70.0, vP.y*90.0); vec2 g = floor(sg); vec2 sf = fract(sg)-0.5; float st = step(0.975,h(g))*smoothstep(0.16,0.0,length(sf+(vec2(h(g+3.1),h(g+7.7))-0.5)*0.6))*smoothstep(0.10,0.4,y)*(1.0-cl); c += st*0.55*(0.6+0.4*sin(time*2.0+h(g)*50.0)); gl_FragColor = vec4(c,1.0); }",
    })); sky.renderOrder = -10; scene.add(sky);

    /* ── the square: one panorama wrapped round us, sky cut out ── */
    var TR = 18, latA = -9 * Math.PI / 180, latB = 42 * Math.PI / 180, lon = 92 * Math.PI / 180, tg = new T.PlaneGeometry(1, 1, 72, 20), tp = tg.attributes.position, tu = tg.attributes.uv;
    for (var i = 0; i < tp.count; i++) { var az = (tu.getX(i) * 2 - 1) * lon, la = lerp(latA, latB, tu.getY(i)); tp.setXYZ(i, Math.sin(az) * TR, 1.2 + Math.tan(la) * TR * (la < 0 ? 0.42 : 0.66), -Math.cos(az) * TR); }
    var townMat = new T.MeshBasicMaterial({ map: tex("town", true, 0, true), transparent: true, depthWrite: false, fog: false, side: T.DoubleSide, color: 0xffffff });
    var town = new T.Mesh(tg, townMat); town.renderOrder = -3; town.frustumCulled = false; scene.add(town);

    /* ── cobbles, a little damp ── */
    var gm = new T.MeshStandardMaterial({ map: tex("cob_a", true, 15), normalMap: tex("cob_n", false, 15), roughnessMap: tex("cob_r", false, 15), color: 0xb79f92, roughness: 1.75, envMapIntensity: 0.55 }); gm.normalScale.set(0.7, 0.7);
    var ground = new T.Mesh(new T.CircleGeometry(30, 48), gm); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    var blob = (function () { var c = document.createElement("canvas"); c.width = c.height = 128; var g = c.getContext("2d"), q = g.createRadialGradient(64, 64, 4, 64, 64, 64); q.addColorStop(0, "rgba(0,0,0,.95)"); q.addColorStop(0.38, "rgba(0,0,0,.62)"); q.addColorStop(0.7, "rgba(0,0,0,.18)"); q.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();

    /* ── light ── */
    var hemi = new T.HemisphereLight(0x39516e, 0x5a2f18, 0.42); scene.add(hemi);
    var key = new T.SpotLight(0xffc794, 0.62, 0, 0.36, 0.7, 0); key.position.set(-3.4, 5.2, 6.4); key.target.position.set(0, 1.1, 0); key.castShadow = true; key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); key.shadow.camera.near = 3; key.shadow.camera.far = 14; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.018; key.shadow.radius = 5; scene.add(key, key.target);
    var fill = new T.DirectionalLight(0xff9a62, 0.13); fill.position.set(5, 2.2, 5); scene.add(fill);
    var rimL = new T.DirectionalLight(0xff8a45, 0.85); rimL.position.set(-4.5, 3.2, -5); scene.add(rimL);
    var rimR = new T.DirectionalLight(0xffa060, 0.80); rimR.position.set(4.8, 3.0, -4.6); scene.add(rimR);
    var burstLight = new T.DirectionalLight(0xffffff, 0); burstLight.position.set(0, 8, 4); scene.add(burstLight);
    var fuzz = { value: new T.Color(0.30, 0.15, 0.08) };   // the soft lit edge on wool, skin and cloth

    /* what the leather, eyes and wet stone reflect: the lit square, painted as a small panorama */
    function makeEnv() {
      try {
        var c = document.createElement("canvas"); c.width = 512; c.height = 256; var g = c.getContext("2d"), q = g.createLinearGradient(0, 0, 0, 256), i;
        q.addColorStop(0, "#1d3a50"); q.addColorStop(0.36, "#16222e"); q.addColorStop(0.45, "#7a4522"); q.addColorStop(0.53, "#5a3018"); q.addColorStop(0.6, "#22120c"); q.addColorStop(1, "#140b08"); g.fillStyle = q; g.fillRect(0, 0, 512, 256);
        for (i = 0; i < 70; i++) { g.fillStyle = "rgba(255," + (170 + Math.random() * 60 | 0) + "," + (90 + Math.random() * 60 | 0) + ",.85)"; g.beginPath(); g.arc(Math.random() * 512, 100 + Math.random() * 34, 1.5 + Math.random() * 3.5, 0, 7); g.fill(); }
        [[120, 74, 30, "255,226,190"], [250, 66, 20, "255,196,140"], [390, 84, 24, "255,170,110"]].forEach(function (p) { var r = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], p[2]); r.addColorStop(0, "rgba(" + p[3] + ",1)"); r.addColorStop(0.6, "rgba(" + p[3] + ",.9)"); r.addColorStop(1, "rgba(" + p[3] + ",0)"); g.fillStyle = r; g.fillRect(p[0] - 40, p[1] - 40, 80, 80); });
        var t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.mapping = T.EquirectangularReflectionMapping; var pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose();
      } catch (e) { /* reflections are a nicety */ }
    }

    /* ── the children ── */
    function soften(m) {
      m.onBeforeCompile = function (s) { s.uniforms.fuzz = fuzz; s.fragmentShader = "uniform vec3 fuzz;\n" + s.fragmentShader.replace("gl_FragColor = vec4( outgoingLight, diffuseColor.a );", "float fz = pow(1.0-saturate(dot(normal,normalize(vViewPosition))),2.6); outgoingLight += (diffuseColor.rgb+0.035)*fuzz*fz*3.2; gl_FragColor = vec4( outgoingLight, diffuseColor.a );"); };
      return m;
    }
    var knitN = tex("knit_n", false, 0.5), knitA = tex("knit_a", true, 0.5), hairN = tex("hair_n", false, 1), hairA = tex("hair_a", true, 1);
    var kids = {}, world = new T.Group(); scene.add(world);
    function buildKid(name, gltf) {
      var D = KIDS[name], rig = gltf.scene, root = new T.Group(), k = { name: name, D: D, root: root, bones: {}, lit: 0, litAt: -99, hop: -99, arm: 0, armTo: 0, wave: 0, look: new T.Vector3(0, 0, 0), yaw: 0, pitch: 0, roll: 0, blink: 0, nextBlink: rnd(1, 3), lid: 0.1, s: Math.random() * 9 };
      var mats = {
        atlas: soften(new T.MeshStandardMaterial({ map: tex(name + "_base", true), normalMap: tex(name + "_normal"), roughnessMap: tex(name + "_orm"), roughness: 1.22, skinning: true, envMapIntensity: 0.36 })),
        knit: soften(new T.MeshStandardMaterial({ map: knitA, normalMap: knitN, vertexColors: true, roughness: 0.95, skinning: true, envMapIntensity: 0.28, color: 0xffffff })),
        hair: soften(new T.MeshStandardMaterial({ map: hairA, normalMap: hairN, vertexColors: true, roughness: 0.42, skinning: true, envMapIntensity: 0.5, color: 0xffffff })),
        vc: soften(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, skinning: true, envMapIntensity: 0.25 })),
      };
      mats.atlas.normalScale.set(1, 1); mats.knit.normalScale.set(0.9, 0.9); mats.hair.normalScale.set(0.8, 0.8);
      rig.traverse(function (o) {
        if (o.isBone) { k.bones[o.name] = o; o.userData.p = o.position.clone(); }
        if (o.isMesh) { var key2 = String(o.name).split("_")[0]; o.material = mats[key2] || mats.vc; o.castShadow = key2 === "atlas" || (!small && key2 !== "hair"); o.receiveShadow = true; o.frustumCulled = false; }
      });
      root.add(rig); root.position.set(D.x, 0, 0); root.rotation.y = D.yaw; world.add(root); root.updateMatrixWorld(true);
      /* eyes: real balls that turn, wet, with lids that close */
      var em = new T.MeshPhysicalMaterial({ map: eyeTexture(D.iris), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 0.75 }), lm = soften(new T.MeshStandardMaterial({ color: D.skin, roughness: 0.62, envMapIntensity: 0.3 })), r = D.er * D.hs;
      var eg = new T.SphereGeometry(r, 40, 28), ep = eg.attributes.position, eu = eg.attributes.uv;
      for (var i = 0; i < ep.count; i++) { var th = Math.acos(clamp(ep.getZ(i) / r, -1, 1)) / (Math.PI / 2), ph = Math.atan2(ep.getY(i), ep.getX(i)); eu.setXY(i, 0.5 + 0.5 * Math.min(1, th) * Math.cos(ph), 0.5 + 0.5 * Math.min(1, th) * Math.sin(ph)); }
      var lg = new T.SphereGeometry(r * 1.032, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2); k.eyes = []; k.lids = []; k.glints = [];
      [-1, 1].forEach(function (s) {
        var piv = new T.Group(); piv.position.set(D.head[0] + s * D.eye[0] * D.hs, D.head[1] + D.eye[1] * D.hs, D.head[2] + D.eye[2] * D.hs); root.add(piv);
        var e = new T.Mesh(eg, em), l = new T.Mesh(lg, lm); piv.add(e, l); piv.updateMatrixWorld(true); k.bones.head.attach(piv); k.eyes.push(e); k.lids.push(l);
        var gl = new T.Mesh(new T.CircleGeometry(r * 0.115, 16), new T.MeshBasicMaterial({ color: 0xfff6ea, transparent: true, opacity: 0.95 })); gl.position.set(-r * 0.20, r * 0.24, r * 0.985); gl.lookAt(piv.getWorldPosition(new T.Vector3()).add(new T.Vector3(-r * 0.4, r * 0.48, r * 1.97))); piv.add(gl); k.glints.push(gl);
      });
      /* the sparkler */
      var d = new T.Vector3().fromArray(D.stick[1]).normalize(), c = new T.Vector3().fromArray(D.stick[0]), st = new T.Group(); st.position.copy(c); st.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d);
      var wire = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.62, 6), new T.MeshStandardMaterial({ color: 0x8d8480, metalness: 0.8, roughness: 0.4 })); wire.position.y = 0.20;
      var coat = new T.Mesh(new T.CylinderGeometry(0.0105, 0.0105, 0.34, 8), new T.MeshStandardMaterial({ color: 0x3b3534, roughness: 1 })); coat.position.y = 0.335; st.add(wire, coat); root.add(st); st.updateMatrixWorld(true);
      k.bones["fore" + D.side].attach(st); k.tip = new T.Object3D(); k.tip.position.y = 0.44; st.add(k.tip); k.tipW = new T.Vector3(); k.tipV = new T.Vector3();
      k.light = new T.PointLight(0xffb566, 0, 5.5, 2); scene.add(k.light);
      k.shadow = new T.Mesh(new T.PlaneGeometry(1.75, 2.3), new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, opacity: 0.8, fog: false })); k.shadow.rotation.x = -Math.PI / 2; k.shadow.position.set(D.x * 1.02, 0.008, 0.30); scene.add(k.shadow);
      k.hit = new T.Mesh(new T.CylinderGeometry(0.52, 0.42, 2.7, 10), new T.MeshBasicMaterial({ visible: false })); k.hit.position.set(D.x * 1.12, 1.35, 0); k.hit.userData.kid = k; scene.add(k.hit);
      kids[name] = k;
    }
    var gltfL = new T.GLTFLoader(manager); if (window.MeshoptDecoder) gltfL.setMeshoptDecoder(window.MeshoptDecoder);
    ["boy", "girl"].forEach(function (n) { gltfL.load(base + n + ".glb", function (g) { try { buildKid(n, g); } catch (e) { failed = true; if (window.console) console.warn(e); } }, undefined, function () { failed = true; }); });
    manager.onError = function (u) { if (/glb|town/.test(u)) failed = true; };
    manager.onLoad = function () { if (ready) return; ready = true; makeEnv(); try { renderer.compile(scene, camera); } catch (e) { /* compiled on first draw */ } if (waiting) begin(); };

    /* ── sparks and glows ── */
    var streaks = new Streaks(small ? 5200 : 7600), farS = new Streaks(small ? 2600 : 4200), glow = new Dots(1400), farD = new Dots(3600);
    farS.mesh.renderOrder = -6; farD.mesh.renderOrder = -5; streaks.mesh.renderOrder = 6; glow.mesh.renderOrder = 7; scene.add(farS.mesh, farD.mesh, streaks.mesh, glow.mesh);
    var P = [];   // near sparks: {x,y,z,vx,vy,vz,t,life,w,c,br}
    function spark(x, y, z, vx, vy, vz, life, w, heat, br) { if (P.length < (small ? 2600 : 4200)) P.push({ x: x, y: y, z: z, vx: vx, vy: vy, vz: vz, t: 0, l: life, w: w, h: heat, br: br }); }
    function sparkle(p, n, speed, sc) {
      for (var i = 0; i < n; i++) { var u = rnd(-1, 1), a = rnd(0, 6.283), s = Math.sqrt(1 - u * u), v = speed * Math.pow(Math.random(), 0.45); spark(p.x, p.y, p.z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, rnd(0.09, 0.27) * (sc || 1), rnd(0.0024, 0.0056), rnd(0.75, 1), Math.random() < 0.55); }
    }
    function stepSparks(dt) {
      for (var i = P.length - 1; i >= 0; i--) {
        var p = P[i]; p.t += dt;
        if (p.t >= p.l) { if (p.br) { var n = 3 + (Math.random() * 3 | 0); for (var j = 0; j < n; j++) spark(p.x, p.y, p.z, p.vx * 0.12 + rnd(-1, 1) * 0.75, p.vy * 0.12 + rnd(-1, 1) * 0.75, p.vz * 0.12 + rnd(-1, 1) * 0.75, rnd(0.05, 0.10), 0.0016, 1, false); } P[i] = P[P.length - 1]; P.pop(); continue; }
        var dr = Math.exp(-dt * 5.5); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - 2.2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        var k = 1 - p.t / p.l, tr = 0.036, b = 4.6 * Math.sqrt(k); streaks.push(p.x, p.y, p.z, p.x - p.vx * tr, p.y - p.vy * tr, p.z - p.vz * tr, p.w, b, b * lerp(0.36, 0.74, k * p.h), b * lerp(0.06, 0.36, k * p.h), 1);
      }
    }

    /* ── fireworks ── */
    var shells = [], bursts = [], flash = new T.Color(0, 0, 0), tmpC = new T.Color(), lastBurst = new T.Vector3(0, 9, -30), lastBurstAt = -99;
    function rocket(to, hue, size) { if (shells.length > 14) return; shells.push({ to: to, x: to.x * 0.55 + rnd(-3, 3), z: to.z + 2, t: 0, d: rnd(0.75, 1.05), hue: hue, size: size || 1 }); play("launch", clamp(to.x / 16, -1, 1)); }
    function burst(c, hue, size) {
      if (bursts.length > (small ? 8 : 12)) bursts.shift();
      var h1 = hue || HUES[Math.random() * HUES.length | 0], h2 = HUES[Math.random() * HUES.length | 0], kind = Math.random(), rays = Math.round((small ? 58 : 84) * Math.min(1.3, size)), n = rays * 3, v = new Float32Array(n * 3), p = new Float32Array(n * 3), q = new Float32Array(n * 3), m = new Float32Array(n), ds = new Float32Array(n), sp = rnd(8.5, 10.5) * size;
      for (var i = 0; i < n; i++) {
        var ri = i / 3 | 0, li = i % 3, y = 1 - 2 * (ri + 0.5) / rays, a = ri * 2.39996, r = Math.sqrt(1 - y * y), s = sp * [1, 0.70, 0.42][li] * rnd(0.90, 1.06), j = 0.05 + li * 0.05;
        v[i * 3] = (Math.cos(a) * r + rnd(-j, j)) * s; v[i * 3 + 1] = (y + rnd(-j, j)) * s; v[i * 3 + 2] = (Math.sin(a) * r + rnd(-j, j)) * s; p[i * 3] = q[i * 3] = c.x; p[i * 3 + 1] = q[i * 3 + 1] = c.y; p[i * 3 + 2] = q[i * 3 + 2] = c.z;
        m[i] = kind < 0.6 ? [0, 0.35, 1][li] : kind < 0.8 ? 0 : (ri % 2); ds[i] = Math.random() < 0.52 ? 0 : 0.10 + 0.34 * Math.pow(Math.random(), 2.2);
      }
      bursts.push({ n: n, v: v, p: p, q: q, m: m, ds: ds, t: 0, l: rnd(2.5, 3.4), a: h1, b: h2, willow: kind > 0.86, tw: rnd(0, 9), size: size });
      flash.r += h1[0] * 0.34 * size; flash.g += h1[1] * 0.34 * size; flash.b += h1[2] * 0.34 * size; lastBurst.copy(c); lastBurstAt = clock; play("boom", clamp(c.x / 16, -1, 1), clamp(size * 0.75, 0.3, 1.2));
    }
    function stepSky(dt) {
      for (var i = shells.length - 1; i >= 0; i--) {
        var s = shells[i]; s.t += dt / s.d; var e = 1 - Math.pow(1 - clamp(s.t, 0, 1), 2.2), x = lerp(s.x, s.to.x, e) + Math.sin(s.t * 22) * 0.05, y = lerp(0, s.to.y, e);
        farS.push(x, y, s.to.z, lerp(s.x, s.to.x, Math.max(0, e - 0.10)), lerp(0, s.to.y, Math.max(0, e - 0.10)), s.to.z, 0.07, 2.4, 1.5, 0.7, 0.9);
        if (s.t >= 1) { shells.splice(i, 1); burst(s.to, s.hue, s.size); }
      }
      for (i = bursts.length - 1; i >= 0; i--) {
        var b = bursts[i]; b.t += dt; var k = b.t / b.l; if (k >= 1) { bursts.splice(i, 1); continue; }
        var dr = Math.exp(-dt * (b.willow ? 1.25 : 1.75)), gr = (b.willow ? 2.4 : 1.35) * dt, lag = 1 - Math.exp(-dt * (b.willow ? 1.7 : 2.3)), fade = Math.pow(1 - k, 1.25) * Math.min(1, b.t * 14), hot = Math.exp(-b.t * 9);
        for (var j = 0; j < b.n; j++) {
          var o = j * 3; b.v[o] *= dr; b.v[o + 1] = b.v[o + 1] * dr - gr; b.v[o + 2] *= dr; b.p[o] += b.v[o] * dt; b.p[o + 1] += b.v[o + 1] * dt; b.p[o + 2] += b.v[o + 2] * dt;
          b.q[o] += (b.p[o] - b.q[o]) * lag; b.q[o + 1] += (b.p[o + 1] - b.q[o + 1]) * lag; b.q[o + 2] += (b.p[o + 2] - b.q[o + 2]) * lag;
          var mx = b.m[j], cr = b.a[0] + (b.b[0] - b.a[0]) * mx, cg = b.a[1] + (b.b[1] - b.a[1]) * mx, cb = b.a[2] + (b.b[2] - b.a[2]) * mx, tw = k > 0.45 ? 0.55 + 0.45 * Math.sin(b.t * 26 + j * 1.7) : 1, I = fade * tw, R = (cr + hot * 0.9) * I, G = (cg + hot * 0.7) * I, B = (cb + hot * 0.45) * I;
          farS.push(b.p[o], b.p[o + 1], b.p[o + 2], b.q[o], b.q[o + 1], b.q[o + 2], 0.085, R * 1.55, G * 1.55, B * 1.55, 1);
var D0 = b.ds[j]; if (D0 > 0) farD.push(b.p[o], b.p[o + 1], b.p[o + 2], D0 * (0.7 + 0.8 * smooth(k * 1.5)), smooth(k * 2.4), R * 0.62, G * 0.62, B * 0.62, 0.8);
        }
        if (b.t < 0.5) farD.push(b.p[0] * 0 + (b.q[0] + b.q[(b.n >> 1) * 3]) / 2, (b.q[1] + b.q[(b.n >> 1) * 3 + 1]) / 2, b.p[2], 8 * b.size, 0, b.a[0], b.a[1], b.a[2], 0.28 * (1 - b.t * 2));
      }
      var f = Math.exp(-dt * 2.6); flash.multiplyScalar(f); flash.r = Math.min(flash.r, 0.95); flash.g = Math.min(flash.g, 0.95); flash.b = Math.min(flash.b, 0.95);
    }
    function skyPoint(nx, ny, z) {   // a place in the sky at a point on the screen (-1…1), clear of the rooftops
      var v = new T.Vector3(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize(), t = (z - camera.position.z) / Math.min(-0.2, v.z), p = camera.position.clone().addScaledVector(v, t); p.y = clamp(p.y, 7.5, 30); return p;
    }
    function randomSky(big) { var z = rnd(-46, -30); var tall = camera.aspect < 0.8, nx = rnd(-0.92, 0.92), ny = rnd(0.42, 0.93); if (state === 'boom' && clock - midAt > 0.8) { if (tall) ny = Math.random() < 0.7 ? rnd(0.64, 0.95) : rnd(0.06, 0.2); else nx = (Math.random() < 0.5 ? -1 : 1) * rnd(0.44, 0.94); } return rocket(skyPoint(nx, ny, z), null, big || rnd(0.62, 1.05) * (camera.aspect < 0.8 ? 0.82 : 1)); }

    /* ── soft lights near and far, and a little snow ── */
    var motes = [], snow = [];
    for (i = 0; i < 26; i++) { var ma = rnd(-1.25, 1.25), md = rnd(9, 15); motes.push({ x: Math.sin(ma) * md, y: rnd(1.4, 4.2), z: -Math.cos(ma) * md, s: rnd(0.10, 0.26), c: Math.random() < 0.8 ? [1, rnd(0.45, 0.68), rnd(0.16, 0.34)] : [0.2, 0.9, 0.75], p: rnd(0, 9) }); }
    for (i = 0; i < (small ? 70 : 120); i++) snow.push({ x: rnd(-5, 5), y: rnd(0, 6), z: rnd(-5, 4.5), v: rnd(0.12, 0.3), p: rnd(0, 9), s: rnd(0.008, 0.02) });
    function stepAir(dt) {
      motes.forEach(function (m) { glow.push(m.x, m.y, m.z, m.s, 1, m.c[0], m.c[1], m.c[2], 0.30 + 0.06 * Math.sin(clock * 1.3 + m.p)); });
      snow.forEach(function (s) { s.y -= s.v * dt; if (s.y < 0) { s.y = 6; s.x = rnd(-5, 5); } var x = s.x + Math.sin(clock * 0.6 + s.p) * 0.25; glow.push(x, s.y, s.z, s.s * 1.5, 0, 0.75 + flash.r * 0.5, 0.72 + flash.g * 0.5, 0.72 + flash.b * 0.5, 0.55); });
    }

    /* ── the countdown, then the year written in sparks, then the greeting ── */
    var counter = textSprite(1024, 512, 1.6), banner = textSprite(2048, 420, 0.8), yearPts = [], yearAt = -1, textY = 3.6, textW = 4; scene.add(counter, banner);
    function drawCount(n) {
      var d = counter.userData, g = d.g; g.clearRect(0, 0, 1024, 512); g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "700 40px Lato, sans-serif"; g.fillStyle = "#f6dfa8"; try { g.letterSpacing = "14px"; } catch (e) { /* older browsers */ } g.fillText("MIDNIGHT IN", 519, 70); try { g.letterSpacing = "0px"; } catch (e) { /* same */ }
      g.font = "500 370px 'Cormorant Garamond', Georgia, serif"; g.shadowColor = "rgba(255,140,40,.45)"; g.shadowBlur = 26; g.fillStyle = gold(g, 300, 300); g.fillText(String(n), 512, 304); g.shadowBlur = 0; d.tex.needsUpdate = true;
    }
    function drawBanner() {
      var d = banner.userData, g = d.g, t = "Happy New Year" + (opts.to ? ", " + opts.to + "!" : "!"), s = 210; g.clearRect(0, 0, 2048, 420); g.textAlign = "center"; g.textBaseline = "middle";
      do { g.font = "400 " + s + "px 'Great Vibes', 'Cormorant Garamond', cursive"; s -= 6; } while (g.measureText(t).width > 1900 && s > 60);
      g.shadowColor = "rgba(255,140,50,.8)"; g.shadowBlur = 30; g.fillStyle = gold(g, 210, s); g.fillText(t, 1024, 210); g.shadowBlur = 0; d.tex.needsUpdate = true;
    }
    function writeYear() {
      var c = document.createElement("canvas"); c.width = 640; c.height = 240; var g = c.getContext("2d"); g.font = "600 250px 'Cormorant Garamond', Georgia, serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(year, 320, 128);
      var d = g.getImageData(0, 0, 640, 240).data, pts = [], x, y; for (y = 0; y < 240; y += 5) for (x = 0; x < 640; x += 5) if (d[(y * 640 + x) * 4 + 3] > 128) pts.push([(x - 320) / 640, (120 - y) / 640]);
      var max = small ? 700 : 1000; while (pts.length > max) pts.splice(Math.random() * pts.length | 0, 1);
      var ks = Object.keys(kids); yearPts = pts.map(function (p, i) { var from = ks.length ? kids[ks[i % ks.length]].tipW : new T.Vector3(0, 1.5, 0); return { x: p[0], y: p[1], fx: from.x, fy: from.y, fz: from.z, d: rnd(0, 0.55) + (p[0] + 0.5) * 0.35, bx: rnd(-1.4, 1.4), by: rnd(0.3, 1.8), p: rnd(0, 9) }; }); yearAt = clock;
    }
    function stepYear() {
      if (yearAt < 0) return; var t = clock - yearAt, w = textW * 0.98, cy = textY + (camera.aspect < 0.8 ? 0.28 : 0.20), z = -0.6, cy0 = Math.cos(yaw), sy0 = Math.sin(yaw);
      for (var i = 0; i < yearPts.length; i++) {
        var p = yearPts[i], k = smooth((t - p.d) / 1.05), a = clamp((t - p.d) * 6, 0, 1); if (a <= 0) continue; var tx = p.x * w, ty = cy + p.y * w, m = Math.sin(k * Math.PI), x = lerp(p.fx, tx, k) + p.bx * m * 0.5, y = lerp(p.fy, ty, k) + p.by * m * 0.5, zz = lerp(p.fz, z, k);
        if (k >= 1) { x += Math.sin(clock * 1.7 + p.p) * 0.006; y += Math.cos(clock * 1.9 + p.p) * 0.006; }
        var tw = 0.72 + 0.28 * Math.sin(clock * 7 + p.p * 5) + (Math.random() < 0.004 ? 2 : 0); glow.push(x * cy0 + zz * sy0, y, zz * cy0 - x * sy0, w * 0.0088, 0.15, 1.45 * tw, 0.82 * tw, 0.28 * tw, a);
        if (k < 1 && k > 0.02 && Math.abs(yaw) < 0.2) { var k0 = smooth((t - p.d - 0.07) / 1.05), m0 = Math.sin(k0 * Math.PI); streaks.push(x, y, zz, lerp(p.fx, tx, k0) + p.bx * m0 * 0.5, lerp(p.fy, ty, k0) + p.by * m0 * 0.5, lerp(p.fz, z, k0), 0.004, 2.2, 1.1, 0.35, 0.8); }
      }
    }

    /* ── what happens when ── */
    var state = "wait", clock = 0, T0 = 0, last = 0, raf = 0, running = false, waiting = false, left = 11, zeroAt = 0, midAt = 0, shake = 0, cardDone = false, volley = 0, idleShow = 0, bootAt = 0;
    function light(k, quiet) { if (!k || k.lit) return; k.lit = 1; k.litAt = clock; k.hop = reduced ? -99 : clock; k.armTo = 0.42; if (!quiet) play("pop"); play("fizz", litCount()); for (var i = 0; i < 5; i++) sparkle(k.tipW, 40, 3.4, 1.3); if (state === "count" && litCount() === 2 && zeroAt - clock > 3.2) { zeroAt = clock + 3.2; left = 99; } }
    function litCount() { var n = 0; for (var k in kids) n += kids[k].lit ? 1 : 0; return n; }
    function begin() { waiting = false; running = true; state = "count"; T0 = clock; zeroAt = clock + 12.6; left = 99; }
    function midnight() {
      state = "boom"; midAt = clock; volley = 0; cardDone = false; for (var k in kids) { light(kids[k], true); kids[k].armTo = 1; kids[k].hop = reduced ? -99 : clock + (k === "girl" ? 0.09 : 0); }
      play("cheer"); shake = reduced ? 0 : 1; for (k in kids) for (var i = 0; i < 6; i++) sparkle(kids[k].tipW, 40, 5, 1.8); drawBanner(); writeYear();
      [[-0.5, 0.72, 1.25], [0.45, 0.80, 1.3], [0, 0.6, 1.0]].forEach(function (p, i) { setTimeout(function () { if (state === "boom") rocket(skyPoint(p[0], p[1], -36), HUES[[2, 0, 4][i]], p[2] * (camera.aspect < 0.8 ? 0.85 : 1)); }, i * 130); });
    }
    function reset() { state = "wait"; yearAt = -1; yearPts = []; counter.material.opacity = 0; banner.material.opacity = 0; bursts.length = shells.length = P.length = 0; flash.setRGB(0, 0, 0); cardDone = false; for (var k in kids) { var q = kids[k]; q.lit = 0; q.armTo = q.arm = 0; q.hop = -99; q.light.intensity = 0; } cancelAnimationFrame(raf); running = false; yawTo = yaw = pitchTo = pitch = 0; play("fizz", 0); }

    /* ── posing: every bone rests unturned, so turns are about the world's own axes ── */
    var tmp = new T.Vector3(), tmp2 = new T.Vector3(), pointer = { x: 0, y: 0, at: -99 }, ray = new T.Raycaster(), look = new T.Vector3();
    function pose(k, dt) {
      var b = k.bones, D = k.D, sg = D.side === "R" ? 1 : -1, t = clock + k.s, up = k.armTo > 0.9; if (!b.head) return;
      k.arm += (k.armTo - k.arm) * Math.min(1, dt * (up ? 9 : 5)); var a = k.arm;
      /* hop: crouch, up, land */
      var h = clock - k.hop, y = 0, sq = 0; if (h > 0 && h < 0.78) { if (h < 0.13) sq = Math.sin(h / 0.13 * Math.PI / 2); else if (h < 0.60) { var f = (h - 0.13) / 0.47; y = 4 * f * (1 - f) * (state === "boom" ? 0.34 : 0.17); sq = -0.35 * (1 - f); } else sq = 0.8 * (1 - (h - 0.60) / 0.18); }
      if (state === "boom" && !reduced && h > 1.0 && clock - midAt < 6 && k.hop > 0) k.hop = clock + rnd(0, 0.12);
      var br = Math.sin(t * 1.7) * 0.5 + 0.5, sway = Math.sin(t * 0.75) * 0.022;
      b.hips.position.set(b.hips.userData.p.x, b.hips.userData.p.y + y - sq * 0.045, b.hips.userData.p.z); b.hips.rotation.set(sq * 0.05, 0, sway * 0.55); b.hips.scale.set(1 + sq * 0.012, 1 - sq * 0.03, 1 + sq * 0.012);
      b.legL.rotation.set(-y * 0.7, 0, -sway * 0.55 + y * 0.55); b.legR.rotation.set(y * 0.5, 0, -sway * 0.55 - y * 0.55);
      b.chest.rotation.set(-0.02 - a * 0.05, sg * -0.05 * a + Math.sin(t * 0.5) * 0.02, sway * 0.7 + (up ? Math.sin(t * 6) * 0.03 : 0)); b.chest.scale.setScalar(1 + br * 0.007);
      /* the sparkler arm lifts and draws little circles; the other joins in at midnight */
      var cir = k.lit ? 1 : 0.15, wv = up ? 1 : 0, w1 = Math.sin(t * (up ? 7.5 : 2.6)), w2 = Math.cos(t * (up ? 7.5 : 2.1));
      b["arm" + D.side].rotation.set(-0.10 * a + w2 * 0.05 * cir, 0, -sg * (a * 0.92 + w1 * (0.035 * cir + 0.10 * wv))); b["fore" + D.side].rotation.set(-0.16 * a + w2 * 0.09 * cir, 0, sg * (a * 0.62 + w1 * (0.06 * cir + 0.16 * wv)));
      var O = D.side === "R" ? "L" : "R", o = smooth((a - 0.55) / 0.45), so = -sg; b["arm" + O].rotation.set(-0.35 * o + 0.03 * Math.sin(t * 1.1), 0, -so * (o * 1.72 + 0.02 * br + wv * w2 * 0.10)); b["fore" + O].rotation.set(-0.12 - 0.35 * o, 0, -so * (o * 0.42 + wv * w1 * 0.12));
      /* where to look: the finger, the last firework, their own sparkler, each other, the sky */
      if (clock - pointer.at < 2.6) { ray.setFromCamera(pointer, camera); look.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 5.6); }
      else if (clock - lastBurstAt < 1.7) look.copy(lastBurst); else if (k.lit && clock - k.litAt < 2.2) look.copy(k.tipW); else { var c = Math.floor((t * 0.23) % 4); if (c === 0) look.set(-D.x * 1.3, 2.0, 1.1); else if (c === 1) look.set(D.x * 2.4, 4.6, 4); else if (c === 2) look.copy(k.tipW); else look.set(-D.x * 0.6, 2.4, 7); }
      k.look.lerp(look, Math.min(1, dt * 5)); tmp.set(D.x, 2.03, 0.02); tmp2.copy(k.look).sub(tmp); var dist = Math.hypot(tmp2.x, tmp2.z), yy = Math.atan2(tmp2.x, Math.max(0.6, tmp2.z)) - D.yaw, pp = Math.atan2(tmp2.y, Math.max(0.8, dist)); if (tmp2.z < 0) { yy = clamp(tmp2.x * 0.05, -0.5, 0.5) - D.yaw; pp = 0.42; }
      var hy = clamp(yy * 0.72, -0.62, 0.62), hp = clamp(pp * 0.62, -0.22, 0.36); k.yaw += (hy - k.yaw) * Math.min(1, dt * 6); k.pitch += (hp - k.pitch) * Math.min(1, dt * 6);
      b.head.rotation.set(-k.pitch + sq * 0.05, k.yaw, -k.yaw * 0.14 + Math.sin(t * 0.9) * 0.025 + (up ? Math.sin(t * 6) * 0.05 : 0));
      var ey = clamp(yy - k.yaw, -0.42, 0.42), ex = clamp(pp - k.pitch, -0.26, 0.30); k.nextBlink -= dt; if (k.nextBlink < 0) { k.blink = 1; k.nextBlink = rnd(1.8, 4.6); } k.blink = Math.max(0, k.blink - dt * 6.5);
      var joy = up ? 0.08 : 0, lid = -0.92 + (1 - Math.abs(k.blink * 2 - 1)) * (k.blink > 0 ? 1.62 : 0) + joy + clamp(-ex, 0, 0.3) * 0.4;
      k.eyes.forEach(function (e, i) { e.rotation.set(-ex, ey, 0); k.lids[i].rotation.set(lid, 0, 0); k.glints[i].visible = lid < -0.25; });
      k.root.updateMatrixWorld(true); tmp.copy(k.tipW); k.tip.getWorldPosition(k.tipW); k.tipV.copy(k.tipW).sub(tmp).multiplyScalar(1 / Math.max(dt, 0.004)); if (k.tipV.length() > 12) k.tipV.setLength(12);
      k.shadow.material.opacity = 0.92 * (1 - y * 1.7); k.shadow.scale.setScalar(1 - y * 0.5);
      if (k.lit) {
        var age = clock - k.litAt, on = Math.min(1, age * 3), fl = 0.78 + Math.random() * 0.44; k.light.position.copy(k.tipW); k.light.position.z += 0.10; k.light.intensity = 1.5 * on * fl * (up ? 1.25 : 1);
        var n = (small ? 300 : 430) * dt * (up ? 1.35 : 1); n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0); var i0 = P.length; sparkle(k.tipW, n, up ? 5.4 : 4.7); for (; i0 < P.length; i0++) { P[i0].vx += k.tipV.x * 0.5; P[i0].vy += k.tipV.y * 0.5; P[i0].vz += k.tipV.z * 0.5; }
        glow.push(k.tipW.x, k.tipW.y, k.tipW.z, 0.075 * fl, 0, 7, 5.4, 3.2, on); glow.push(k.tipW.x, k.tipW.y, k.tipW.z, 0.40 * fl, 0, 0.8, 0.36, 0.11, on * 0.8); glow.push(k.tipW.x, k.tipW.y, k.tipW.z, 1.25, 0, 0.26, 0.10, 0.03, on * 0.7);
      } else if (state === "count") { var pu = 0.5 + 0.5 * Math.sin(clock * 4); glow.push(k.tipW.x, k.tipW.y, k.tipW.z, 0.10 + 0.05 * pu, 0, 1.6, 0.9, 0.35, 0.35 + 0.45 * pu); }
    }

    /* ── camera ── */
    var open = 0, yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, zoom = 1, zoomTo = 1, DIST = 8, target = new T.Vector3(0, 2, 0);
    function frameUp() {
      camera.aspect = W / H; var t = Math.max((4.55 + 1.15 * open) / 2 / DIST, 3.35 / 2 / DIST / camera.aspect); camera.fov = clamp(2 * Math.atan(t) * 180 / Math.PI, 20, 74); var halfH = Math.tan(camera.fov * Math.PI / 360) * DIST, low = -0.42 - (camera.aspect < 0.8 ? 0.35 : 0); target.y = low + halfH; camera.updateProjectionMatrix();
      var top = low + 2 * halfH, wide = 2 * halfH * camera.aspect, room = top - 2.75; textW = Math.min(wide * 0.80, camera.aspect < 0.8 ? 3.3 : 4.1, room * 2.3); textY = 2.82 + room * (camera.aspect < 0.8 ? 0.47 : 0.50); counter.scale.set(textW * 0.92, textW * 0.46, 1); banner.scale.set(textW * 1.08, textW * 1.08 / banner.userData.ar, 1);
      streaks.mat.uniforms.asp.value = farS.mat.uniforms.asp.value = camera.aspect; var ph = H * renderer.getPixelRatio(); streaks.mat.uniforms.px.value = farS.mat.uniforms.px.value = 1.3 / ph; glow.mat.uniforms.h.value = farD.mat.uniforms.h.value = ph;
    }
    function moveCamera(dt) {
      yaw += (yawTo - yaw) * Math.min(1, dt * 5); pitch += (pitchTo - pitch) * Math.min(1, dt * 5); zoom += (zoomTo - zoom) * Math.min(1, dt * 4);
      var e = reduced ? 1 : 1 - Math.pow(1 - clamp((clock - T0) / 4.2, 0, 1), 3), d = DIST * zoom * lerp(0.80, 1, e), y = 1.18 + pitch * 4.2 + (1 - e) * 0.2, a = yaw + Math.sin(clock * 0.16) * 0.022 + (1 - e) * 0.22;
      camera.position.set(Math.sin(a) * d, Math.max(0.35, y), Math.cos(a) * d); if (shake > 0.01) { camera.position.x += rnd(-1, 1) * shake * 0.02; camera.position.y += rnd(-1, 1) * shake * 0.02; shake *= Math.exp(-dt * 3); }
      camera.lookAt(target.x, target.y + (1 - e) * 1.0, target.z); camera.updateMatrixWorld();
      [counter, banner].forEach(function (s, i) { s.position.set(0, i ? textY - textW * 0.20 : textY, -0.6); });
    }

    /* ── bloom, then one last pass: film curve, vignette, a breath of grain ── */
    var composer = null, bloom = null, finalPass = null;
    (function () {
      if (!T.EffectComposer || !T.UnrealBloomPass) return;
      var o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, type: half ? T.HalfFloatType : T.UnsignedByteType }, rt;
      var make = function (ms) { if (ms) { rt = new T.WebGLMultisampleRenderTarget(W * PR, H * PR, o); rt.samples = 4; } else rt = new T.WebGLRenderTarget(W * PR, H * PR, o); };
      /* not every phone can draw into bright (half-float) smooth-edged buffers: step down until one works */
      var works = function () { var g = renderer.getContext(); renderer.setRenderTarget(rt); var ok = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); if (!ok) rt.dispose(); return ok; };
      var multi = gl2 && Boolean(T.WebGLMultisampleRenderTarget); make(multi); if (!works()) { make(false); if (!works()) { half = false; o.type = T.UnsignedByteType; make(multi); if (!works()) make(false); } }
      composer = new T.EffectComposer(renderer, rt); composer.setPixelRatio(PR); composer.setSize(W, H); composer.addPass(new T.RenderPass(scene, camera));
      bloom = new T.UnrealBloomPass(new T.Vector2(W, H), 0.62, 0.72, 0.92); if (half) [bloom.renderTargetBright].concat(bloom.renderTargetsHorizontal, bloom.renderTargetsVertical).forEach(function (r) { r.texture.type = T.HalfFloatType; }); composer.addPass(bloom);
      finalPass = new T.ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, fade: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: "uniform sampler2D tDiffuse; uniform float t, fade; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+t)*43758.5453); } vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); } void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb; vec2 q = vUv-0.5; c *= 1.0-dot(q,q)*0.62; c = aces(c*0.98); c = pow(c,vec3(1.0/2.2)); c = mix(vec3(dot(c,vec3(0.3,0.59,0.11))),c,1.07); c += (h(gl_FragCoord.xy)-0.5)*0.016; gl_FragColor = vec4(c*fade,1.0); }" });
      composer.addPass(finalPass);
    })();
    if (!composer) { renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; }

    /* ── touch ── */
    var down = null, moved = 0;
    function at(ev) { var r = el.getBoundingClientRect(); pointer.x = (ev.clientX - r.left) / r.width * 2 - 1; pointer.y = 1 - (ev.clientY - r.top) / r.height * 2; pointer.at = clock; }
    el.addEventListener("pointerdown", function (ev) { at(ev); down = { x: ev.clientX, y: ev.clientY, yaw: yawTo, pitch: pitchTo }; moved = 0; try { el.setPointerCapture(ev.pointerId); } catch (e) { /* fine */ } });
    el.addEventListener("pointermove", function (ev) {
      at(ev); if (!down) return; var dx = ev.clientX - down.x, dy = ev.clientY - down.y; moved = Math.max(moved, Math.hypot(dx, dy)); yawTo = clamp(down.yaw - dx / W * 1.5, -0.95, 0.95); pitchTo = clamp(down.pitch + dy / H * 0.7, -0.18, 0.5);
      /* the finger itself leaves sparks */
      ray.setFromCamera(pointer, camera); var p = ray.ray.origin.clone().addScaledVector(ray.ray.direction, 5.2); sparkle(p, 5, 1.5, 2.2);
    });
    el.addEventListener("pointerup", function (ev) {
      if (!down) return; down = null; if (moved > 9) return; at(ev); ray.setFromCamera(pointer, camera); var hits = ray.intersectObjects(Object.keys(kids).map(function (k) { return kids[k].hit; }), false);
      if (hits.length) { var k = hits[0].object.userData.kid; if (!k.lit && (state === "count")) light(k); else { if (!reduced) k.hop = clock; play("pop"); for (var i = 0; i < 4; i++) sparkle(k.tipW, k.lit ? 40 : 0, 5, 1.7); } return; }
      if (running) rocket(skyPoint(pointer.x, Math.max(pointer.y, 0.15), rnd(-40, -30)), null, rnd(0.8, 1.15) * (camera.aspect < 0.8 ? 0.82 : 1));
    });
    el.addEventListener("pointercancel", function () { down = null; });
    el.addEventListener("wheel", function (ev) { zoomTo = clamp(zoomTo + ev.deltaY * 0.0006, 0.62, 1.15); ev.preventDefault(); }, { passive: false });

    /* ── every frame ── */
    var slow = 0, frames = 0, quality = 0;
    function tick(dt, blind) {
      clock += dt; skyU.time.value = clock; if (finalPass) { finalPass.uniforms.t.value = clock % 7; finalPass.uniforms.fade.value = smooth((clock - bootAt) / 0.8); }
      if (state === "count") {
        var n = Math.ceil(zeroAt - clock), show = clock - T0 > 2.2 || zeroAt - clock < 10.01;
        if (show && n !== left && n > 0 && n <= 10) { left = n; drawCount(n); play("tick", n <= 3); } var f = 1 - ((zeroAt - clock) % 1); counter.material.opacity = show && left <= 10 ? 1 : 0; var s = 1 + 0.10 * Math.pow(1 - f, 3); counter.scale.set(textW * 0.92 * s, textW * 0.46 * s, 1);
        if (clock > idleShow) { idleShow = clock + rnd(1.5, 2.6); if (clock - T0 > 0.8 && zeroAt - clock > 1) randomSky(rnd(0.42, 0.66)); }
        if (clock >= zeroAt) midnight();
      } else if (state === "boom") {
        var m = clock - midAt; counter.material.opacity = Math.max(0, counter.material.opacity - dt * 5); banner.material.opacity = smooth((m - 1.5) / 1.1);
        if (clock > volley) { volley = clock + (m < 7 ? rnd(0.22, 0.42) : rnd(0.9, 1.7)) * (reduced ? 2 : 1); randomSky(); if (m < 6 && Math.random() < 0.4) randomSky(); }
        if (m > 7.5) for (var q in kids) if (kids[q].armTo > 0.9) kids[q].armTo = 0.45;
        if (m > 5.4 && !cardDone) { cardDone = true; if (opts.onCard) opts.onCard(); }
      }
      var op = state === 'boom' ? 1 : 0; if (Math.abs(op - open) > 0.002) { open += (op - open) * Math.min(1, dt * 2.2); frameUp(); }
      moveCamera(dt); stepSky(dt); for (var k in kids) pose(kids[k], dt); stepSparks(dt); stepYear(); stepAir(dt); streaks.flush(); farS.flush(); glow.flush(); farD.flush();
      skyU.flash.value.copy(flash); townMat.color.setRGB(0.66 + flash.r * 0.22, 0.62 + flash.g * 0.22, 0.60 + flash.b * 0.22); burstLight.color.copy(flash); burstLight.intensity = 0.26; burstLight.position.set(clamp(lastBurst.x * 0.4, -6, 6), 7, 5); fuzz.value.setRGB(0.30 + flash.r * 0.42, 0.15 + flash.g * 0.42, 0.08 + flash.b * 0.42);
      hemi.color.setRGB(0.10 + flash.r * 0.16, 0.18 + flash.g * 0.16, 0.30 + flash.b * 0.16);
      if (blind) return;
      if (composer) composer.render(); else renderer.render(scene, camera);
    }
    function loop(now) {
      raf = requestAnimationFrame(loop); var dt = (now - (last || now)) / 1000; last = now; if (document.visibilityState !== "visible") return; 
      /* a phone that cannot keep up gets fewer pixels, not fewer frames */
      if (dt > 0 && dt < 0.5) { slow += dt; if (++frames === 45) { if (slow / 45 > 0.030 && quality < 3) { quality++; PR = Math.max(0.8, PR * 0.76); renderer.setPixelRatio(PR); if (composer) composer.setPixelRatio(PR); if (quality === 2) renderer.shadowMap.autoUpdate = false; resize(); } slow = frames = 0; } }
      tick(Math.min(dt, 0.05));
    }
    function resize() { W = container.clientWidth || 1; H = container.clientHeight || 1; renderer.setSize(W, H); if (composer) composer.setSize(W, H); frameUp(); }
    frameUp();

    return {
      start: function () { if (running || waiting) return; cancelAnimationFrame(raf); last = 0; bootAt = clock; drawCount(10); raf = requestAnimationFrame(loop); T0 = clock; if (ready || failed) begin(); else { waiting = true; setTimeout(function () { if (waiting) begin(); }, 9000); } },
      again: reset, ignite: function () { for (var k in kids) light(kids[k]); }, resize: resize, firework: function () { randomSky(); },
      get state() { return state; }, get ready() { return ready; }, get failed() { return failed; },
      /* for tests: run the clock by hand */
      step: function (s, n) { cancelAnimationFrame(raf); for (var i = 0, m = n || 1; i < m; i++) tick(s, i < m - 1); }, debug: { scene: scene, bloom: bloom, kids: kids, camera: camera, P: P, set: function (y, p, z) { yawTo = yaw = y; pitchTo = pitch = p; zoomTo = zoom = z || 1; } },
      dispose: function () { cancelAnimationFrame(raf); renderer.dispose(); el.remove(); },
    };
  }

  window.NewYearScene = { create: create, supported: function () { try { var c = document.createElement("canvas"); return Boolean(window.WebGLRenderingContext && window.THREE && T.GLTFLoader && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; } } };
})();
