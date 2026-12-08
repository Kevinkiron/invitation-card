/* ══════════════════════════════════════════════════════════════════════
   KOCHI NEW YEAR — the live 3D scene after the New Year film.

   Fort Kochi beach at midnight on 31 December, the Cochin Carnival way:
   the Chinese fishing nets against the sea, coconut palms, a promenade of
   old lamp posts, festoon lights over the crowd, light beams sweeping the
   sky — and the giant Pappanji, the old man of the year that is leaving,
   in his red coat, fur trim, spectacles and floppy hat, while the
   countdown runs above him. Tap him (or wait for zero): he catches fire,
   bursts apart in fireworks, the crowd jumps, the new year lights up the
   sky, and the card is handed over.

   three.js r128 (vendor/three.min.js) with its bloom post-processing
   (vendor/three-post.js), MIT. Every model is built here from shaped,
   textured geometry — sculpted by noise, painted with canvas textures —
   so there is nothing extra to download.

   KochiScene.create(container, opts) → { start, again, ignite, resize, firework, state, dispose }
     opts.to       the guest's name   opts.year  the year that is coming
     opts.sfx      { launch(pan), boom(pan,size), tick(hi), cheer(), fire(on) }
     opts.onCard   called once, a few seconds after the burst
   ══════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";
  var T = window.THREE;

  /* ── a little noise, to sculpt fur, beards and folds ── */
  function hash(x, y, z) { var s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    function h(a, b, c) { return hash(xi + a, yi + b, zi + c); }
    var x00 = h(0, 0, 0) + (h(1, 0, 0) - h(0, 0, 0)) * u, x10 = h(0, 1, 0) + (h(1, 1, 0) - h(0, 1, 0)) * u;
    var x01 = h(0, 0, 1) + (h(1, 0, 1) - h(0, 0, 1)) * u, x11 = h(0, 1, 1) + (h(1, 1, 1) - h(0, 1, 1)) * u;
    var y0 = x00 + (x10 - x00) * v, y1 = x01 + (x11 - x01) * v;
    return y0 + (y1 - y0) * w;
  }
  function fbm(x, y, z) { return vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15; }
  /* push every vertex out along its normal by noise: fur, fluff, cloth */
  function sculpt(geo, amp, freq, bias) {
    geo.computeVertexNormals();
    var p = geo.attributes.position, n = geo.attributes.normal;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      var d = (fbm(x * freq + 11, y * freq + 7, z * freq + 3) - (bias == null ? 0.45 : bias)) * amp;
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /* ── painted textures ── */
  function canvasTex(w, h, paint, repeat) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    var t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding; t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  function speckle(g, w, h, n, colors, rmax) {
    for (var i = 0; i < n; i++) { g.fillStyle = colors[(Math.random() * colors.length) | 0]; var r = Math.random() * rmax; g.fillRect(Math.random() * w, Math.random() * h, r + 0.6, r + 0.6); }
  }
  var TEX = {};
  function textures() {
    TEX.velvet = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = "#b0141c"; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 9000, ["rgba(90,0,8,.35)", "rgba(220,40,50,.25)", "rgba(60,0,4,.25)"], 1.2);
      for (var y = 0; y < h; y += 3) { g.fillStyle = "rgba(0,0,0," + (0.04 + Math.random() * 0.04) + ")"; g.fillRect(0, y, w, 1); }
    }, [3, 3]);
    TEX.fur = canvasTex(256, 256, function (g, w, h) {
      g.fillStyle = "#efe9df"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 2600; i++) {
        var x = Math.random() * w, y = Math.random() * h, l = 4 + Math.random() * 9, a = Math.random() * 6.28;
        g.strokeStyle = Math.random() < 0.5 ? "rgba(255,255,255,.7)" : "rgba(170,160,150,.35)"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
      }
    }, [4, 4]);
    TEX.skin = canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = "#e9b994"; g.fillRect(0, 0, w, h); speckle(g, w, h, 1500, ["rgba(200,120,100,.18)", "rgba(255,220,200,.15)"], 1.5);
    }, [2, 2]);
    TEX.leather = canvasTex(128, 128, function (g, w, h) {
      g.fillStyle = "#16110e"; g.fillRect(0, 0, w, h); speckle(g, w, h, 1800, ["rgba(70,55,45,.4)", "rgba(0,0,0,.4)"], 1.4);
    }, [2, 2]);
    TEX.sand = canvasTex(512, 512, function (g, w, h) {
      g.fillStyle = "#5d4a37"; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 30000, ["rgba(120,98,74,.5)", "rgba(40,30,22,.45)", "rgba(160,135,105,.35)"], 1.6);
      for (var i = 0; i < 40; i++) { g.strokeStyle = "rgba(35,26,18,.25)"; g.lineWidth = 2; g.beginPath(); var y = Math.random() * h; g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 10, w * 0.6, y - 10, w, y + 4); g.stroke(); }
    }, [24, 6]);
    TEX.bark = canvasTex(64, 256, function (g, w, h) {
      g.fillStyle = "#4a3828"; g.fillRect(0, 0, w, h);
      for (var y = 0; y < h; y += 7 + Math.random() * 4) { g.fillStyle = "rgba(20,12,6,.55)"; g.fillRect(0, y, w, 2); g.fillStyle = "rgba(120,95,70,.35)"; g.fillRect(0, y + 2, w, 1); }
      speckle(g, w, h, 600, ["rgba(0,0,0,.25)", "rgba(140,110,80,.2)"], 1.2);
    }, [2, 5]);
    TEX.wood = canvasTex(64, 256, function (g, w, h) {
      g.fillStyle = "#3a2a1c"; g.fillRect(0, 0, w, h);
      for (var x = 0; x < w; x += 2) { g.fillStyle = "rgba(" + (Math.random() < 0.5 ? "0,0,0" : "120,90,60") + "," + (Math.random() * 0.25) + ")"; g.fillRect(x, 0, 1, h); }
    }, [1, 4]);
    TEX.frond = canvasTex(512, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      var cy = h / 2;
      for (var i = 0; i < 70; i++) {
        var x = 18 + i * (w - 30) / 70, len = (h * 0.48) * Math.sin(Math.min(1, (i + 4) / 74) * Math.PI) * (0.85 + Math.random() * 0.2);
        [-1, 1].forEach(function (s) {
          var grd = g.createLinearGradient(x, cy, x + 18, cy + s * len);
          grd.addColorStop(0, "#2f5a22"); grd.addColorStop(1, "#1b3a14");
          g.strokeStyle = grd; g.lineWidth = 3.2; g.lineCap = "round";
          g.beginPath(); g.moveTo(x, cy); g.quadraticCurveTo(x + 10, cy + s * len * 0.5, x + 20, cy + s * len); g.stroke();
        });
      }
      g.strokeStyle = "#6b5a2a"; g.lineWidth = 4; g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.stroke();
    });
    TEX.net = canvasTex(256, 256, function (g, w, h) {
      g.clearRect(0, 0, w, h); g.strokeStyle = "rgba(190,175,150,.75)"; g.lineWidth = 1.6;
      for (var i = 0; i <= 16; i++) { var p = i * w / 16; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
    }, [2, 2]);
    TEX.straw = canvasTex(256, 64, function (g, w, h) {
      g.fillStyle = "#7a5a2c"; g.fillRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) { g.strokeStyle = Math.random() < 0.5 ? "rgba(210,170,90,.5)" : "rgba(60,40,15,.5)"; g.beginPath(); var x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + 10 + Math.random() * 14, y + (Math.random() - 0.5) * 3); g.stroke(); }
    }, [6, 1]);
    TEX.glow = canvasTex(64, 64, function (g) {
      var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.22, "rgba(255,255,255,.85)"); r.addColorStop(0.5, "rgba(255,255,255,.25)"); r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    });
    TEX.flame = canvasTex(64, 64, function (g) {
      var r = g.createRadialGradient(32, 36, 0, 32, 32, 30);
      r.addColorStop(0, "rgba(255,230,190,.75)"); r.addColorStop(0.25, "rgba(255,160,60,.5)"); r.addColorStop(0.6, "rgba(220,60,10,.14)"); r.addColorStop(1, "rgba(120,20,0,0)");
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    });
    TEX.smoke = canvasTex(64, 64, function (g) {
      var r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, "rgba(95,85,90,.32)"); r.addColorStop(1, "rgba(60,55,65,0)");
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    });
  }

  function textSprite(w, h, scale) {
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    s.scale.set(scale * w / h, scale, 1); s.renderOrder = 10;
    s.userData = { canvas: c, ctx: c.getContext("2d"), tex: tex };
    return s;
  }
  function drawText(s, lines) {
    var d = s.userData, g = d.ctx, W = d.canvas.width, H = d.canvas.height;
    g.clearRect(0, 0, W, H);
    lines.forEach(function (l) {
      g.font = l.font; g.textAlign = "center"; g.textBaseline = "middle";
      var gr = g.createLinearGradient(0, l.y - l.size / 2, 0, l.y + l.size / 2);
      gr.addColorStop(0, "#fffbe6"); gr.addColorStop(0.55, "#f6d57a"); gr.addColorStop(1, "#d89f35");
      g.shadowColor = "rgba(255,170,60,.9)"; g.shadowBlur = l.blur || 26;
      g.fillStyle = l.color || gr; g.fillText(l.text, W / 2, l.y);
      g.shadowBlur = 0; g.fillText(l.text, W / 2, l.y);
    });
    d.tex.needsUpdate = true;
  }

  var PAL = [0xffd678, 0xff8fa0, 0xfff5dc, 0x8fd8ff, 0xff7a46, 0xc8a0ff, 0x9dff9a, 0xffb347];

  function create(container, opts) {
    opts = opts || {};
    var sfx = opts.sfx || {};
    var W = container.clientWidth || 1, H = container.clientHeight || 1;
    var mobile = Math.min(W, H) < 600;
    textures();

    var renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    var PR = Math.min(mobile ? 1.75 : 1.5, window.devicePixelRatio || 1);
    renderer.setPixelRatio(PR);
    renderer.setSize(W, H);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:pointer";
    container.appendChild(renderer.domElement);

    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x120f24, 0.0075);
    var camera = new T.PerspectiveCamera(50, W / H, 0.1, 700);
    var target = new T.Vector3(0, 9, -6);

    /* bloom: every bulb, flame, firework and the moon glows */
    var composer = null, bloom = null;
    if (T.EffectComposer && T.UnrealBloomPass) {
      composer = new T.EffectComposer(renderer);
      composer.addPass(new T.RenderPass(scene, camera));
      bloom = new T.UnrealBloomPass(new T.Vector2(W, H), 0.85, 0.5, 0.82);
      composer.addPass(bloom);
      if (T.GammaCorrectionShader) composer.addPass(new T.ShaderPass(T.GammaCorrectionShader));
    }

    /* ── sky with drifting cloud, stars, moon ── */
    var skyMat = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { flash: { value: 0 }, flashCol: { value: new T.Color(1, 0.8, 0.5) }, time: { value: 0 } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: [
        "uniform float flash; uniform vec3 flashCol; uniform float time; varying vec3 vP;",
        "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }",
        "float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }",
        "float fbm(vec2 p){ float s=0.0, a=0.5; for(int k=0;k<5;k++){ s+=a*n(p); p*=2.03; a*=0.5; } return s; }",
        "void main(){",
        "  float y = clamp(vP.y, 0.0, 1.0);",
        "  vec3 top = vec3(0.012,0.016,0.06), mid = vec3(0.05,0.04,0.12), hor = vec3(0.22,0.12,0.2);",
        "  vec3 c = mix(hor, mid, smoothstep(0.0,0.18,y)); c = mix(c, top, smoothstep(0.15,0.75,y));",
        "  vec2 uv = vP.xz/(vP.y+0.25)*1.6 + vec2(time*0.012, 0.0);",
        "  float cl = smoothstep(0.5, 0.85, fbm(uv)) * smoothstep(0.02, 0.25, y) * (1.0 - smoothstep(0.55, 0.9, y));",
        "  c = mix(c, vec3(0.12,0.1,0.18) + flashCol*flash*0.6, cl*0.6);",
        "  c += flashCol*flash*0.18*(1.0-y);",
        "  gl_FragColor = vec4(c,1.0);",
        "}",
      ].join("\n"),
    });
    scene.add(new T.Mesh(new T.SphereGeometry(450, 32, 16), skyMat));
    var sp = [], sc = [];
    for (var i = 0; i < 2200; i++) {
      var th = Math.random() * Math.PI * 2, ph = Math.acos(0.1 + Math.random() * 0.88), r = 420;
      sp.push(r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th));
      var b = 0.4 + Math.random() * 0.6; sc.push(b, b, b * (0.9 + Math.random() * 0.2));
    }
    var starGeo = new T.BufferGeometry();
    starGeo.setAttribute("position", new T.Float32BufferAttribute(sp, 3));
    starGeo.setAttribute("color", new T.Float32BufferAttribute(sc, 3));
    scene.add(new T.Points(starGeo, new T.PointsMaterial({ size: 1.3, vertexColors: true, transparent: true, depthWrite: false, fog: false, sizeAttenuation: false })));
    var moon = new T.Mesh(new T.SphereGeometry(7, 32, 20), new T.MeshBasicMaterial({ color: 0xfff1cf, fog: false }));
    moon.position.set(-170, 125, -300); scene.add(moon);
    var halo = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0xb9c6ff, transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    halo.scale.set(80, 80, 1); halo.position.copy(moon.position); scene.add(halo);

    /* ── light ── */
    scene.add(new T.HemisphereLight(0x5060a0, 0x2a1a10, 0.5));
    var moonLight = new T.DirectionalLight(0xaabbff, 0.45); moonLight.position.set(-60, 80, -120); scene.add(moonLight);
    var key = new T.SpotLight(0xffd2a0, 1.9, 80, 0.42, 0.55, 1.1); key.position.set(-12, 9, 14); key.target.position.set(0, 9, -6); scene.add(key, key.target);
    var key2 = new T.SpotLight(0xff9f78, 1.5, 80, 0.42, 0.55, 1.1); key2.position.set(13, 7, 12); key2.target.position.set(0, 9, -6); scene.add(key2, key2.target);
    var rim = new T.SpotLight(0x8fb0ff, 2.4, 90, 0.5, 0.6, 1.1); rim.position.set(0, 18, -30); rim.target.position.set(0, 8, -6); scene.add(rim, rim.target);
    var fireLight = new T.PointLight(0xff7a2a, 0, 80, 1.5); fireLight.position.set(0, 6, -3.5); scene.add(fireLight);
    var skyFlash = new T.PointLight(0xffd8a0, 0, 260, 1.1); skyFlash.position.set(0, 30, -10); scene.add(skyFlash);

    /* ── beach, promenade, sea ── */
    var sand = new T.Mesh(new T.PlaneGeometry(360, 90, 60, 12), new T.MeshStandardMaterial({ map: TEX.sand, roughness: 1, color: 0x9a8268 }));
    var sp2 = sand.geometry.attributes.position;
    for (var s = 0; s < sp2.count; s++) sp2.setZ(s, (fbm(sp2.getX(s) * 0.08, sp2.getY(s) * 0.08, 0) - 0.5) * 0.8);
    sand.geometry.computeVertexNormals();
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0, 18); scene.add(sand);

    var seaMat = new T.ShaderMaterial({
      fog: true,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { time: { value: 0 }, flash: { value: 0 }, flashCol: { value: new T.Color(1, 0.8, 0.5) }, fireGlow: { value: 0 } }]),
      vertexShader: [
        "uniform float time; varying vec3 vW; varying float vWave;",
        "#include <fog_pars_vertex>",
        "void main(){ vec3 p = position; float w = sin(p.x*0.08+time*0.8)*0.25 + sin(p.y*0.13 - time*1.1)*0.18 + sin((p.x+p.y)*0.21+time*1.7)*0.08; p.z += w; vWave = w;",
        " vec4 wp = modelMatrix*vec4(p,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;",
        " #include <fog_vertex>",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform float time; uniform float flash; uniform vec3 flashCol; uniform float fireGlow; varying vec3 vW; varying float vWave;",
        "#include <fog_pars_fragment>",
        "float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }",
        "void main(){",
        "  vec3 deep = vec3(0.01,0.03,0.07);",
        "  float dist = clamp((-vW.z-20.0)/260.0, 0.0, 1.0);",
        "  vec3 c = mix(deep, vec3(0.12,0.08,0.16), pow(dist,1.5));",
        "  vec2 g = vec2(vW.x*0.9, vW.z*0.35 + time*1.4);",
        "  float sp = step(0.985, h(floor(g))) * (0.5+0.5*sin(time*6.0+h(floor(g))*40.0));",
        "  float moonCol = exp(-abs(vW.x + 80.0 + (vW.z+260.0)*0.3)*0.05) * smoothstep(-20.0,-200.0,vW.z);",
        "  float warm = exp(-abs(vW.x)*0.12) * smoothstep(-20.0,-120.0,vW.z) * (0.35 + fireGlow);",
        "  c += vec3(0.75,0.8,1.0)*moonCol*(0.25+sp*1.6);",
        "  c += vec3(1.0,0.55,0.2)*warm*(0.3+sp*2.0);",
        "  c += vec3(1.0,0.85,0.6)*sp*0.25*(1.0-dist);",
        "  c += flashCol*flash*0.35*(0.4+sp);",
        "  c += vec3(0.05,0.06,0.09)*vWave;",
        "  gl_FragColor = vec4(c,1.0);",
        "  #include <fog_fragment>",
        "}",
      ].join("\n"),
    });
    var sea = new T.Mesh(new T.PlaneGeometry(900, 320, 120, 40), seaMat);
    sea.rotation.x = -Math.PI / 2; sea.position.set(0, -0.15, -186); scene.add(sea);
    /* the far shore of Vypeen: a band of tiny lights */
    var cp = [], cc = [];
    for (var k = 0; k < 600; k++) {
      cp.push((Math.random() - 0.5) * 700, 0.4 + Math.pow(Math.random(), 3) * 8, -335 - Math.random() * 12);
      var warmC = Math.random() < 0.8; cc.push(1, warmC ? 0.72 : 0.92, warmC ? 0.4 : 1);
    }
    var cityGeo = new T.BufferGeometry();
    cityGeo.setAttribute("position", new T.Float32BufferAttribute(cp, 3));
    cityGeo.setAttribute("color", new T.Float32BufferAttribute(cc, 3));
    scene.add(new T.Points(cityGeo, new T.PointsMaterial({ size: 1.6, map: TEX.glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })));
    /* a couple of boats out on the water, lanterns lit */
    [[-60, -120], [45, -150], [10, -210]].forEach(function (b) {
      var boat = new T.Group();
      var hull = new T.Mesh(new T.CylinderGeometry(0.9, 0.5, 9, 10, 1, false, 0, Math.PI), new T.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.9 }));
      hull.rotation.z = Math.PI / 2; hull.rotation.y = Math.PI / 2; boat.add(hull);
      var lamp = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0xffb060, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      lamp.scale.set(2.4, 2.4, 1); lamp.position.set(0, 1.6, 0); boat.add(lamp);
      boat.position.set(b[0], 0.2, b[1]); boat.rotation.y = Math.random() * 3; scene.add(boat);
    });

    /* ── Chinese fishing nets (cheena vala) ── */
    var woodMat = new T.MeshStandardMaterial({ map: TEX.wood, color: 0x8a6a4a, roughness: 0.9 });
    var ropeMat = new T.LineBasicMaterial({ color: 0x6a5a48, transparent: true, opacity: 0.8 });
    function beam(a, b, r0, r1) {
      var d = new T.Vector3().subVectors(b, a), len = d.length();
      var m = new T.Mesh(new T.CylinderGeometry(r1 || r0, r0, len, 8), woodMat);
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
      return m;
    }
    function fishingNet(x, z, rot, sc) {
      var g = new T.Group();
      var pivot = new T.Vector3(0, 3.2, 0), tip = new T.Vector3(0, 7.5, -17), tail = new T.Vector3(0, 9.5, 9);
      /* the frame of stilts, the cantilever, the rope rigging */
      [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]].forEach(function (o) { g.add(beam(new T.Vector3(o[0], -1, o[1]), new T.Vector3(o[0] * 0.6, 3.4, o[1] * 0.6), 0.22)); });
      var deck = new T.Mesh(new T.BoxGeometry(5, 0.35, 4.2), woodMat); deck.position.set(0, 3.3, 0); g.add(deck);
      [-1.4, 1.4].forEach(function (o) { g.add(beam(new T.Vector3(o, 3.4, 0.5), tip.clone().add(new T.Vector3(o * 0.15, 0, 0)), 0.24, 0.12)); });
      [-1.0, 1.0].forEach(function (o) { g.add(beam(new T.Vector3(o, 3.4, 0.5), tail.clone().add(new T.Vector3(o * 0.2, 0, 0)), 0.2, 0.12)); });
      g.add(beam(tip.clone().add(new T.Vector3(-4, 0, 0)), tip.clone().add(new T.Vector3(4, 0, 0)), 0.12));
      [-4, 4].forEach(function (o) {
        g.add(beam(tip.clone(), tip.clone().add(new T.Vector3(o, -1.3, -2.5)), 0.1));
        g.add(beam(tip.clone(), tip.clone().add(new T.Vector3(o, -1.3, 2.5)), 0.1));
      });
      /* the net: a sagging square, hung from four corners */
      var netGeo = new T.PlaneGeometry(9, 7, 16, 14);
      var np = netGeo.attributes.position;
      for (var i = 0; i < np.count; i++) { var u = np.getX(i) / 4.5, v = np.getY(i) / 3.5; np.setZ(i, -(1 - u * u) * (1 - v * v) * 2.6); }
      netGeo.computeVertexNormals();
      var net = new T.Mesh(netGeo, new T.MeshStandardMaterial({ map: TEX.net, transparent: true, alphaTest: 0.2, side: T.DoubleSide, roughness: 1, color: 0xcab89a }));
      net.rotation.x = -Math.PI / 2; net.position.copy(tip).add(new T.Vector3(0, -1.6, 0)); g.add(net);
      var rig = [];
      [[-4.5, -3.5], [4.5, -3.5], [-4.5, 3.5], [4.5, 3.5]].forEach(function (c) { rig.push(tip.x, tip.y, tip.z, c[0], tip.y - 1.6, tip.z + c[1]); });
      /* the counterweight stones hanging on ropes from the tail */
      for (var j = 0; j < 6; j++) {
        var stone = new T.Mesh(sculpt(new T.IcosahedronGeometry(0.42, 2), 0.25, 2), new T.MeshStandardMaterial({ color: 0x5b5650, roughness: 1 }));
        stone.position.set(-1.2 + j * 0.48, 5.2 - (j % 2) * 0.8, 7.2 - j * 0.25); g.add(stone);
        rig.push(stone.position.x, stone.position.y, stone.position.z, tail.x, tail.y, tail.z);
      }
      rig.push(tail.x, tail.y, tail.z, tip.x, tip.y + 2, tip.z * 0.4, tip.x, tip.y + 2, tip.z * 0.4, tip.x, tip.y, tip.z);
      g.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(rig, 3)), ropeMat));
      var lantern = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0xffc070, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      lantern.scale.set(2.2, 2.2, 1); lantern.position.set(2.4, 4.4, 1.5); g.add(lantern);
      g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(sc); scene.add(g);
    }
    fishingNet(-38, -30, 0.45, 1.2);
    fishingNet(-22, -36, 0.2, 1.1);
    fishingNet(30, -34, -0.35, 1.15);

    /* ── coconut palms ── */
    var trunkMat = new T.MeshStandardMaterial({ map: TEX.bark, roughness: 1 });
    var frondMat = new T.MeshStandardMaterial({ map: TEX.frond, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.85, color: 0x9ab88a });
    function frondGeo(len, wid) {
      var g = new T.PlaneGeometry(len, wid, 24, 2); g.translate(len / 2, 0, 0);
      var p = g.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), t = x / len, y = p.getY(i);
        p.setXYZ(i, x, -Math.pow(t, 1.8) * len * 0.42 + Math.abs(y) * 0.25 * t, y * (1 - t * 0.55));
      }
      g.rotateX(Math.PI / 2 * 0.15);
      g.computeVertexNormals();
      return g;
    }
    var FROND = frondGeo(6.5, 2.2);
    var nutMat = new T.MeshStandardMaterial({ color: 0x4a5a20, roughness: 0.7 });
    function palm(x, z, h, lean) {
      var g = new T.Group();
      var curve = new T.CatmullRomCurve3([new T.Vector3(0, 0, 0), new T.Vector3(lean * 0.25, h * 0.35, 0), new T.Vector3(lean * 0.75, h * 0.75, 0), new T.Vector3(lean, h, 0)]);
      var trunk = new T.Mesh(new T.TubeGeometry(curve, 24, 0.36, 8), trunkMat);
      var tp = trunk.geometry.attributes.position;
      for (var i = 0; i < tp.count; i++) { var yy = tp.getY(i) / h; var c2 = curve.getPoint(Math.min(1, Math.max(0, yy))); tp.setX(i, c2.x + (tp.getX(i) - c2.x) * (1.25 - yy * 0.45)); tp.setZ(i, c2.z + (tp.getZ(i) - c2.z) * (1.25 - yy * 0.45)); }
      trunk.geometry.computeVertexNormals();
      g.add(trunk);
      var top = curve.getPoint(1);
      for (var f = 0; f < 15; f++) {
        var fr = new T.Mesh(FROND, frondMat);
        fr.position.copy(top);
        fr.rotation.set(0, f / 15 * Math.PI * 2 + Math.random() * 0.3, (Math.random() - 0.2) * 0.5 + (f % 3 === 0 ? 0.35 : 0));
        fr.scale.setScalar(0.8 + Math.random() * 0.4);
        g.add(fr);
      }
      for (var n = 0; n < 5; n++) { var nut = new T.Mesh(new T.SphereGeometry(0.32, 10, 8), nutMat); nut.position.copy(top).add(new T.Vector3(Math.cos(n * 1.3) * 0.45, -0.45 - Math.random() * 0.2, Math.sin(n * 1.3) * 0.45)); g.add(nut); }
      g.position.set(x, 0, z); scene.add(g);
      return g;
    }
    var palms = [palm(-18, -10, 12, 1.8), palm(-26, -3, 14, -1.4), palm(-14, -20, 10, 0.9), palm(19, -11, 13, -1.6), palm(27, -3, 11, 1.7), palm(14, -21, 10.5, -0.7), palm(-34, -14, 12, 1.2), palm(36, -16, 13, -1.1)];

    /* ── the promenade: old iron lamp posts along the sea wall ── */
    var ironMat = new T.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.5, metalness: 0.6 });
    for (var lp = -5; lp <= 5; lp++) {
      if (Math.abs(lp) < 1) continue;
      var post = new T.Group();
      post.add(new T.Mesh(new T.CylinderGeometry(0.09, 0.16, 5.5, 8), ironMat)).position.y = 2.75;
      var head = new T.Mesh(new T.CylinderGeometry(0.35, 0.22, 0.7, 6), new T.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffb055, emissiveIntensity: 2.2 }));
      head.position.y = 5.8; post.add(head);
      var cap = new T.Mesh(new T.ConeGeometry(0.45, 0.4, 6), ironMat); cap.position.y = 6.35; post.add(cap);
      var lg = new T.Sprite(new T.SpriteMaterial({ map: TEX.glow, color: 0xffb860, transparent: true, opacity: 0.8, depthWrite: false, blending: T.AdditiveBlending }));
      lg.scale.set(3.2, 3.2, 1); lg.position.y = 5.8; post.add(lg);
      post.position.set(lp * 7, 0, -19); scene.add(post);
    }
    var wall = new T.Mesh(new T.BoxGeometry(150, 0.9, 0.9), new T.MeshStandardMaterial({ color: 0x4a443e, roughness: 1 }));
    wall.position.set(0, 0.45, -19.6); scene.add(wall);

    /* ── festoon lights over the plaza ── */
    var bulbPos = [], bulbCol = [], wire = [], cols = [[1, 0.82, 0.5], [1, 0.25, 0.25], [0.35, 1, 0.45], [1, 0.7, 0.15], [0.45, 0.65, 1], [1, 0.4, 0.8]];
    function festoon(a, b, sag, n) {
      var prev = null;
      for (var i = 0; i <= n; i++) {
        var t = i / n, p = new T.Vector3().lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * sag;
        bulbPos.push(p.x, p.y - 0.12, p.z);
        var c = cols[(i + Math.abs(Math.round(a.x))) % cols.length]; bulbCol.push(c[0], c[1], c[2]);
        if (prev) wire.push(prev.x, prev.y, prev.z, p.x, p.y, p.z);
        prev = p;
      }
    }
    [[-22, 14, -13, 22, 14, -13], [-24, 12, 2, 24, 12, 2], [-18, 13, -13, -20, 11, 9], [18, 13, -13, 20, 11, 9], [-22, 14, -13, 0, 17.5, -9], [22, 14, -13, 0, 17.5, -9], [-24, 12, 2, 0, 16, -4], [24, 12, 2, 0, 16, -4]].forEach(function (s) {
      festoon(new T.Vector3(s[0], s[1], s[2]), new T.Vector3(s[3], s[4], s[5]), 1.8, 40);
    });
    var bulbGeo = new T.BufferGeometry();
    bulbGeo.setAttribute("position", new T.Float32BufferAttribute(bulbPos, 3));
    bulbGeo.setAttribute("color", new T.Float32BufferAttribute(bulbCol, 3));
    var bulbs = new T.Points(bulbGeo, new T.PointsMaterial({ size: 0.75, map: TEX.glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(bulbs);
    scene.add(new T.LineSegments(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(wire, 3)), new T.LineBasicMaterial({ color: 0x15120f })));

    /* ── light beams sweeping the sky ── */
    var beamMat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { col: { value: new T.Color(0.6, 0.7, 1) }, a: { value: 0.16 } },
      vertexShader: "varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform vec3 col; uniform float a; varying float vY; void main(){ gl_FragColor = vec4(col, a*pow(1.0-vY,1.6)); }",
    });
    var beams = [];
    [[-30, -24, 0x9fb4ff], [30, -24, 0xffc890], [-12, -26, 0xd0a0ff], [12, -26, 0x9fffd8]].forEach(function (b, i) {
      var geo = new T.CylinderGeometry(3.2, 0.25, 90, 16, 1, true); geo.translate(0, 45, 0);
      /* uv.y runs 0 at the lamp to 1 at the far end */
      var uv = geo.attributes.uv; for (var k2 = 0; k2 < uv.count; k2++) uv.setY(k2, 1 - uv.getY(k2));
      var m = new T.Mesh(geo, beamMat.clone()); m.material.uniforms.col.value = new T.Color(b[2]);
      m.position.set(b[0], 0, b[1]); m.userData.ph = i * 1.7; scene.add(m); beams.push(m);
    });

    /* ── the crowd, some with their phones up ── */
    var personGeo = new T.LatheGeometry([[0, 0], [0.24, 0.02], [0.26, 0.85], [0.3, 1.15], [0.36, 1.38], [0.3, 1.47], [0.11, 1.52], [0.1, 1.6], [0.16, 1.7], [0.17, 1.82], [0.12, 1.93], [0, 1.97]].map(function (p) { return new T.Vector2(p[0], p[1]); }), 10);
    personGeo.scale(1, 1, 0.65);
    var crowdN = mobile ? 150 : 220;
    var crowdMat = new T.MeshStandardMaterial({ color: 0x0b0a10, roughness: 0.9 });
    var crowd = new T.InstancedMesh(personGeo, crowdMat, crowdN);
    var armGeo = new T.LatheGeometry([[0, 0], [0.085, 0.03], [0.075, 0.3], [0.062, 0.55], [0.085, 0.6], [0.09, 0.66], [0.06, 0.71], [0, 0.72]].map(function (p) { return new T.Vector2(p[0], p[1]); }), 8);
    var arms = new T.InstancedMesh(armGeo, crowdMat, crowdN);
    var people = [], phonePos = [];
    for (var pi = 0; pi < crowdN; pi++) {
      var px = (Math.random() - 0.5) * 40, pz = 4 + Math.random() * 13;
      if (Math.abs(px) < 4 && pz < 7) pz += 4;
      var hs = 0.85 + Math.random() * 0.3, up = Math.random() < 0.3;
      people.push({ x: px, z: pz, s: hs, phase: Math.random() * 6.28, up: up, ry: (Math.random() - 0.5) * 0.6 });
      if (up) phonePos.push(px + (0.22 + 0.2) * hs, (1.42 + 0.68) * hs, pz - 0.05);
    }
    var dummy = new T.Object3D();
    function placeCrowd(time, excite) {
      for (var i = 0; i < crowdN; i++) {
        var p = people[i];
        var bob = excite > 0 ? Math.max(0, Math.sin(time * 8 + p.phase)) * 0.5 * excite : Math.sin(time * 1.4 + p.phase) * 0.025;
        dummy.position.set(p.x, bob, p.z); dummy.scale.set(p.s, p.s, p.s); dummy.rotation.set(0, p.ry, 0); dummy.updateMatrix();
        crowd.setMatrixAt(i, dummy.matrix);
        var raise = p.up || excite > 0.3;
        dummy.position.set(p.x + 0.22 * p.s, 1.42 * p.s + bob, p.z);
        dummy.rotation.set(0, p.ry, raise ? -0.3 + Math.sin(time * 6 + p.phase) * 0.18 * excite : 2.95);
        dummy.updateMatrix(); arms.setMatrixAt(i, dummy.matrix);
      }
      crowd.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true;
    }
    placeCrowd(0, 0);
    scene.add(crowd, arms);
    var phones = new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(phonePos, 3)),
      new T.PointsMaterial({ size: 0.45, map: TEX.glow, color: 0xd8e8ff, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(phones);

    /* ── Pappanji ── */
    var papp = new T.Group(), parts = [];
    var M = {
      red: new T.MeshStandardMaterial({ map: TEX.velvet, color: 0xffffff, roughness: 0.78, emissive: 0x1a0000 }),
      fur: new T.MeshStandardMaterial({ map: TEX.fur, color: 0xcfc9bf, roughness: 1 }),
      skin: new T.MeshStandardMaterial({ map: TEX.skin, color: 0xf0e0d4, roughness: 0.62, emissive: 0x0c0402 }),
      cheek: new T.MeshStandardMaterial({ color: 0xe8867a, roughness: 0.6 }),
      boot: new T.MeshStandardMaterial({ map: TEX.leather, color: 0xffffff, roughness: 0.35, metalness: 0.1 }),
      belt: new T.MeshStandardMaterial({ map: TEX.leather, color: 0xffffff, roughness: 0.4 }),
      gold: new T.MeshStandardMaterial({ color: 0xe0b04a, roughness: 0.25, metalness: 0.9, emissive: 0x2a1600 }),
      eyeW: new T.MeshStandardMaterial({ color: 0xcfcac2, roughness: 0.5 }),
      eyeD: new T.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.1 }),
      glass: new T.MeshStandardMaterial({ color: 0x9fb8c8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.25 }),
    };
    function part(geo, mat, x, y, z, rx, ry, rz) {
      var m = new T.Mesh(geo, mat.clone()); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0);
      papp.add(m); parts.push(m); return m;
    }
    function lathe(pts, seg, phiStart, phiLen) { return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg || 40, phiStart, phiLen); }
    function fluffyTorus(R, r, amp) { return sculpt(new T.TorusGeometry(R, r, 18, 64), amp || r * 0.7, 2.6 / r); }

    /* boots, with turned-down fur tops */
    [-1, 1].forEach(function (sd) {
      var boot = part(lathe([[0, 0], [0.75, 0], [0.82, 0.25], [0.72, 0.6], [0.62, 1.5], [0.66, 1.9], [0, 1.9]], 28), M.boot, sd * 0.95, 0, 0.1);
      boot.scale.set(1, 1, 1.35);
      part(new T.BoxGeometry(1.45, 0.5, 1.2), M.boot, sd * 0.95, 0.25, 0.85).geometry.translate(0, 0, 0);
      part(fluffyTorus(0.68, 0.24), M.fur, sd * 0.95, 1.95, 0.1, Math.PI / 2);
    });
    /* trousers */
    [-1, 1].forEach(function (sd) { part(lathe([[0.62, 0], [0.7, 0.8], [0.78, 1.8], [0.82, 2.4], [0, 2.4]], 28), M.red, sd * 0.95, 2.0, 0.05); });
    /* the coat: a big round body */
    var coat = part(lathe([[0, 0], [2.45, 0], [2.55, 0.35], [2.6, 1.0], [2.55, 1.8], [2.4, 2.6], [2.1, 3.4], [1.75, 4.0], [1.1, 4.45], [0.5, 4.62], [0, 4.65]], 48), M.red, 0, 4.1, 0);
    sculpt(coat.geometry, 0.08, 1.2, 0.5);
    part(fluffyTorus(2.5, 0.42, 0.3), M.fur, 0, 4.2, 0, Math.PI / 2);
    var strip = part(sculpt(new T.BoxGeometry(0.9, 4.2, 0.6, 4, 24, 4), 0.25, 2.2), M.fur, 0, 6.3, 2.2, -0.2);
    strip.geometry.computeVertexNormals();
    var beltG = new T.TorusGeometry(2.48, 0.3, 12, 64); beltG.scale(1, 1, 0.6);
    part(beltG, M.belt, 0, 5.95, 0, Math.PI / 2);
    var buckle = new T.Shape(); buckle.moveTo(-0.6, -0.45); buckle.lineTo(0.6, -0.45); buckle.lineTo(0.6, 0.45); buckle.lineTo(-0.6, 0.45); buckle.lineTo(-0.6, -0.45);
    var hole = new T.Path(); hole.moveTo(-0.35, -0.22); hole.lineTo(0.35, -0.22); hole.lineTo(0.35, 0.22); hole.lineTo(-0.35, 0.22); hole.lineTo(-0.35, -0.22); buckle.holes.push(hole);
    part(new T.ExtrudeGeometry(buckle, { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), M.gold, 0, 5.95, 2.42, -0.05);
    /* shoulders, collar of fur */
    part(fluffyTorus(1.05, 0.38, 0.28), M.fur, 0, 8.65, 0.05, Math.PI / 2);
    /* arms raised in a wave, fur cuffs, white gloves with thumbs */
    var armParts = { L: [], R: [] };
    [-1, 1].forEach(function (sd) {
      var key2 = sd < 0 ? "L" : "R";
      var sh = new T.Vector3(sd * 1.7, 8.15, 0.1), el = new T.Vector3(sd * 3.3, 9.0, 0.5), wr = new T.Vector3(sd * 4.1, 10.7, 0.6);
      var sleeve = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3([sh, el, wr]), 20, 0.62, 16), M.red.clone());
      var sp3 = sleeve.geometry.attributes.position;
      sculpt(sleeve.geometry, 0.08, 1.5, 0.5);
      papp.add(sleeve); parts.push(sleeve); armParts[key2].push(sleeve);
      var cuff = part(fluffyTorus(0.62, 0.24), M.fur, wr.x, wr.y, wr.z); cuff.lookAt(wr.clone().add(new T.Vector3().subVectors(wr, el))); cuff.rotateX(Math.PI / 2); armParts[key2].push(cuff);
      var glove = part(new T.SphereGeometry(0.62, 20, 16), M.fur, wr.x + sd * 0.25, wr.y + 0.6, wr.z); glove.scale.set(0.9, 1.15, 0.75); armParts[key2].push(glove);
      var thumb = part(new T.SphereGeometry(0.22, 12, 10).scale(1, 1.8, 1), M.fur, wr.x - sd * 0.42, wr.y + 0.5, wr.z + 0.15, 0, 0, sd * 0.8); armParts[key2].push(thumb);
    });
    /* head */
    var headY = 10.0;
    var headM = part(new T.SphereGeometry(1.3, 40, 32), M.skin, 0, headY, 0.15); headM.scale.set(1, 1.05, 0.98);
    [-1, 1].forEach(function (sd) {
      part(new T.SphereGeometry(0.36, 20, 16), M.cheek, sd * 0.68, headY - 0.18, 1.0).scale.set(1, 0.8, 0.6);
      part(new T.SphereGeometry(0.24, 18, 14), M.eyeW, sd * 0.45, headY + 0.32, 1.12).scale.set(1, 1.1, 0.6);
      part(new T.SphereGeometry(0.12, 14, 10), M.eyeD, sd * 0.45, headY + 0.3, 1.25);
      /* fluffy eyebrows */
      part(sculpt(new T.SphereGeometry(0.34, 18, 12), 0.18, 4), M.fur, sd * 0.48, headY + 0.72, 1.05, 0, 0, sd * -0.25).scale.set(1.35, 0.5, 0.6);
      /* round spectacles */
      part(new T.TorusGeometry(0.33, 0.045, 10, 32), M.gold, sd * 0.45, headY + 0.32, 1.3);
      part(new T.CylinderGeometry(0.33, 0.33, 0.02, 32), M.glass, sd * 0.45, headY + 0.32, 1.3, Math.PI / 2);
      part(new T.CylinderGeometry(0.03, 0.03, 1.0, 6), M.gold, sd * 0.95, headY + 0.36, 0.85, Math.PI / 2);
      part(new T.SphereGeometry(0.3, 16, 12), M.skin, sd * 1.25, headY + 0.05, 0.1).scale.set(0.5, 1, 0.7); /* ears */
    });
    part(new T.CylinderGeometry(0.03, 0.03, 0.22, 6), M.gold, 0, headY + 0.34, 1.33, 0, 0, Math.PI / 2);
    var nose = part(new T.SphereGeometry(0.3, 24, 18), M.skin, 0, headY - 0.02, 1.38); nose.scale.set(1, 0.95, 0.9);
    /* the beard: a big cloud of white, sculpted into tufts */
    var beard = part(sculpt(lathe([[0.0, -2.7], [0.55, -2.55], [1.05, -2.1], [1.38, -1.4], [1.5, -0.7], [1.48, -0.1], [1.36, 0.35]], 40, -Math.PI * 0.62, Math.PI * 1.24), 0.42, 1.6, 0.4), M.fur, 0, headY - 0.25, 0.25);
    beard.rotation.y = 0;
    [[-0.7, -1.4, 1.0], [0.7, -1.4, 1.0], [0, -2.0, 0.9], [-0.35, -2.5, 0.6], [0.35, -2.5, 0.6], [0, -1.1, 1.25]].forEach(function (b) {
      part(sculpt(new T.SphereGeometry(0.6, 20, 16), 0.3, 2.5), M.fur, b[0], headY + b[1], b[2]).scale.set(1, 1.2, 0.75);
    });
    /* the moustache: two curling sweeps */
    [-1, 1].forEach(function (sd) {
      var curve = new T.CatmullRomCurve3([new T.Vector3(0, headY - 0.32, 1.42), new T.Vector3(sd * 0.55, headY - 0.42, 1.32), new T.Vector3(sd * 1.0, headY - 0.3, 1.05), new T.Vector3(sd * 1.2, headY + 0.0, 0.85)]);
      var tg = new T.TubeGeometry(curve, 24, 0.24, 12);
      var tp = tg.attributes.position, tn = 0;
      for (var i = 0; i < tp.count; i++) { var t = Math.floor(i / 13) / 24; var sc = 1.15 - t * 0.75; var c2 = curve.getPoint(Math.min(1, t)); tp.setXYZ(i, c2.x + (tp.getX(i) - c2.x) * sc, c2.y + (tp.getY(i) - c2.y) * sc, c2.z + (tp.getZ(i) - c2.z) * sc); }
      tg.computeVertexNormals(); sculpt(tg, 0.06, 6);
      var mo = new T.Mesh(tg, M.fur.clone()); papp.add(mo); parts.push(mo);
    });
    /* the floppy hat, flopping over to one side, with a fur band and a pompom */
    var hatCurve = new T.CatmullRomCurve3([new T.Vector3(0, headY + 1.0, 0.05), new T.Vector3(0.1, headY + 2.2, -0.15), new T.Vector3(0.6, headY + 3.1, -0.35), new T.Vector3(1.5, headY + 3.0, -0.3), new T.Vector3(2.0, headY + 2.3, -0.1)]);
    var hatG = new T.TubeGeometry(hatCurve, 40, 1.3, 32);
    var hp = hatG.attributes.position;
    for (var hi = 0; hi < hp.count; hi++) { var tt = Math.floor(hi / 33) / 40; var sc2 = Math.max(0.06, 1 - Math.pow(tt, 0.85) * 0.94); var c3 = hatCurve.getPoint(Math.min(1, tt)); hp.setXYZ(hi, c3.x + (hp.getX(hi) - c3.x) * sc2, c3.y + (hp.getY(hi) - c3.y) * sc2, c3.z + (hp.getZ(hi) - c3.z) * sc2); }
    hatG.computeVertexNormals(); sculpt(hatG, 0.06, 1.4, 0.5);
    var hat = new T.Mesh(hatG, M.red.clone()); papp.add(hat); parts.push(hat);
    part(fluffyTorus(1.34, 0.42, 0.32), M.fur, 0, headY + 1.05, 0.05, Math.PI / 2 - 0.08);
    var pom = part(sculpt(new T.SphereGeometry(0.62, 28, 20), 0.4, 2.2), M.fur, 2.08, headY + 1.9, -0.08);
    /* a straw-bound plinth under him */
    var plinth = new T.Mesh(new T.CylinderGeometry(3.6, 4.0, 1.0, 40), new T.MeshStandardMaterial({ map: TEX.straw, color: 0xffffff, roughness: 1 }));
    plinth.position.y = -0.3;
    papp.add(plinth);
    papp.position.set(0, 0.7, -6);
    papp.scale.setScalar(1.12);
    scene.add(papp);
    parts.forEach(function (m) { m.userData.home = { p: m.position.clone(), r: m.rotation.clone() }; m.userData.baseColor = m.material.color.clone(); m.userData.op = m.material.opacity; m.userData.tr = m.material.transparent; m.userData.em = m.material.emissive ? m.material.emissive.clone() : null; });

    /* ── the countdown in the sky ── */
    var counter = textSprite(1024, 512, 4.6);
    counter.position.set(0, 19.6, -6); scene.add(counter);
    var banner = textSprite(2048, 512, 4.4);
    banner.position.set(0, 17.8, -6); banner.material.opacity = 0; scene.add(banner);

    /* ── fire, smoke, embers ── */
    function particleSystem(n, tex, size, blending) {
      var geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3).fill(-999), 3));
      geo.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ size: size, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: blending || T.AdditiveBlending }));
      pts.frustumCulled = false; scene.add(pts);
      var data = []; for (var i = 0; i < n; i++) data.push({ life: 1, max: 0, vx: 0, vy: 0, vz: 0 });
      return { pts: pts, geo: geo, data: data, n: n, next: 0 };
    }
    var FIRE = particleSystem(mobile ? 1100 : 1600, TEX.flame, 3.0);
    var SMOKE = particleSystem(160, TEX.smoke, 7, T.NormalBlending);
    var EMBER = particleSystem(300, TEX.glow, 0.35);
    var fireOn = 0;
    function spawn(sys, i, kind) {
      var d = sys.data[i], p = sys.geo.attributes.position.array, a = Math.random() * Math.PI * 2;
      if (kind === "fire") {
        var hgt = Math.pow(Math.random(), 0.8) * 14 * Math.min(1, fireOn), prof = hgt < 4.5 ? 1.4 : hgt < 9.5 ? 3.3 - Math.abs(hgt - 7) * 0.25 : 1.8, rr = prof * (0.75 + Math.random() * 0.45);
        if (hgt > 8.5 && hgt < 11 && Math.random() < 0.5) { rr = 4.2 + Math.random() * 0.8; }
        a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
        p[i * 3] = Math.cos(a) * rr * 1.12; p[i * 3 + 1] = 0.8 + hgt * 1.12; p[i * 3 + 2] = -6 - Math.sin(a) * rr * 1.12;
        d.vx = (Math.random() - 0.5) * 0.9; d.vy = 2.4 + Math.random() * 4.5; d.vz = (Math.random() - 0.5) * 0.9; d.max = 0.45 + Math.random() * 0.8;
      } else if (kind === "smoke") {
        p[i * 3] = (Math.random() - 0.5) * 3; p[i * 3 + 1] = 6 + Math.random() * 8; p[i * 3 + 2] = -6 + (Math.random() - 0.5) * 2;
        d.vx = 0.6 + Math.random() * 0.8; d.vy = 1.6 + Math.random() * 1.6; d.vz = (Math.random() - 0.5) * 0.6; d.max = 3.5 + Math.random() * 2.5;
      } else {
        p[i * 3] = (Math.random() - 0.5) * 4; p[i * 3 + 1] = 2 + Math.random() * 12; p[i * 3 + 2] = -6 + (Math.random() - 0.5) * 3;
        d.vx = (Math.random() - 0.5) * 5; d.vy = 3 + Math.random() * 7; d.vz = (Math.random() - 0.5) * 5; d.max = 1.5 + Math.random() * 2;
      }
      d.life = 0;
    }
    function stepSystem(sys, dt, rate, kind) {
      var p = sys.geo.attributes.position.array, c = sys.geo.attributes.color.array;
      sys.next += rate * dt;
      for (var i = 0; i < sys.n; i++) {
        var d = sys.data[i];
        if (d.life >= d.max) { if (sys.next >= 1) { spawn(sys, i, kind); sys.next -= 1; } else { p[i * 3 + 1] = -999; continue; } }
        d.life += dt; var k = d.life / d.max;
        if (kind === "ember") d.vy -= 6 * dt;
        p[i * 3] += d.vx * dt; p[i * 3 + 1] += d.vy * dt; p[i * 3 + 2] += d.vz * dt;
        if (kind === "fire") {
          var f = Math.sin(Math.PI * Math.min(1, k * 1.15));
          c[i * 3] = f * 0.95; c[i * 3 + 1] = f * (0.62 - k * 0.45); c[i * 3 + 2] = f * (0.22 - k * 0.2);
        } else if (kind === "smoke") {
          var s = Math.sin(Math.PI * k) * 0.6; c[i * 3] = s; c[i * 3 + 1] = s; c[i * 3 + 2] = s;
        } else { var e = 1 - k; c[i * 3] = e * 1.4; c[i * 3 + 1] = e * 0.7; c[i * 3 + 2] = e * 0.2; }
      }
      sys.next = Math.min(sys.next, sys.n);
      sys.geo.attributes.position.needsUpdate = true; sys.geo.attributes.color.needsUpdate = true;
    }

    /* ── fireworks ── */
    var bursts = [], rockets = [];
    function burstAt(pos, color, big) {
      var kind = Math.random(), n = Math.round((mobile ? 140 : 190) * (big || 1) * (0.8 + Math.random() * 0.4));
      var geo = new T.BufferGeometry(), p = new Float32Array(n * 3), lp = new Float32Array(n * 6), col = new Float32Array(n * 3), lc = new Float32Array(n * 6), v = [];
      var c1 = new T.Color(color), c2 = new T.Color(PAL[(Math.random() * PAL.length) | 0]);
      var speed = (10 + Math.random() * 5) * (big ? 1.25 : 1), ring = kind < 0.2, willow = kind > 0.8;
      var axis = new T.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5).normalize();
      for (var i = 0; i < n; i++) {
        var dir = new T.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
        if (ring) dir.sub(axis.clone().multiplyScalar(dir.dot(axis))).normalize();
        v.push(dir.multiplyScalar(speed * (ring ? 1 : 0.6 + Math.random() * 0.4) * (willow ? 0.75 : 1)));
        p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z;
        var cc2 = willow ? new T.Color(1, 0.75, 0.35) : (i % 3 ? c1 : c2);
        col[i * 3] = cc2.r * 1.6; col[i * 3 + 1] = cc2.g * 1.6; col[i * 3 + 2] = cc2.b * 1.6;
        for (var q = 0; q < 2; q++) { lc[i * 6 + q * 3] = cc2.r * (q ? 1.2 : 0.05); lc[i * 6 + q * 3 + 1] = cc2.g * (q ? 1.2 : 0.05); lc[i * 6 + q * 3 + 2] = cc2.b * (q ? 1.2 : 0.05); lp[i * 6 + q * 3] = pos.x; lp[i * 6 + q * 3 + 1] = pos.y; lp[i * 6 + q * 3 + 2] = pos.z; }
      }
      geo.setAttribute("position", new T.BufferAttribute(p, 3));
      geo.setAttribute("color", new T.BufferAttribute(col, 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ size: 0.9, map: TEX.glow, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      var lgeo = new T.BufferGeometry();
      lgeo.setAttribute("position", new T.BufferAttribute(lp, 3));
      lgeo.setAttribute("color", new T.BufferAttribute(lc, 3));
      var lines = new T.LineSegments(lgeo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      pts.frustumCulled = lines.frustumCulled = false;
      scene.add(pts, lines);
      bursts.push({ pts: pts, lines: lines, v: v, n: n, age: 0, life: (willow ? 3.4 : 2.3) + Math.random() * 0.8, tw: Math.random() < 0.4, willow: willow, trail: willow ? 0.22 : 0.1 });
      var pan = Math.max(-1, Math.min(1, pos.clone().project(camera).x));
      sfx.boom && sfx.boom(pan, big ? 1.3 : Math.min(1.2, 32 / camera.position.distanceTo(pos)));
      flash = Math.min(1.6, flash + (big ? 1 : 0.5));
      skyFlash.color.copy(c1); skyFlash.position.copy(pos);
      skyMat.uniforms.flashCol.value.copy(c1); seaMat.uniforms.flashCol.value.copy(c1);
    }
    function rocket(to, color, big) {
      var from = new T.Vector3(to.x * 0.55 + (Math.random() - 0.5) * 6, 0.5, Math.min(0, to.z + 10));
      var geo = new T.BufferGeometry(), p = new Float32Array(3 * 10);
      for (var i = 0; i < 10; i++) { p[i * 3] = from.x; p[i * 3 + 1] = from.y; p[i * 3 + 2] = from.z; }
      geo.setAttribute("position", new T.BufferAttribute(p, 3));
      var pts = new T.Points(geo, new T.PointsMaterial({ size: 0.7, map: TEX.glow, color: 0xffe0a8, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      pts.frustumCulled = false; scene.add(pts);
      rockets.push({ pts: pts, from: from, to: to, t: 0, dur: 1.0 + Math.random() * 0.4, color: color || PAL[(Math.random() * PAL.length) | 0], big: big });
      sfx.launch && sfx.launch(Math.max(-1, Math.min(1, to.clone().project(camera).x)));
    }
    function randomSky(spread) { return new T.Vector3((Math.random() - 0.5) * (spread || 50), 19 + Math.random() * 17, -16 - Math.random() * 28); }

    /* ── the story of the night ── */
    var state = "count", countFrom = 10, countStart = 0, lastSec = -1, burnAt = 0, boomAt = 0, cardGiven = false, excite = 0, flash = 0, shake = 0, lastAuto = 0;
    function showCount(n) {
      drawText(counter, [
        { text: "MIDNIGHT IN", font: "700 56px Lato, sans-serif", y: 78, size: 56, blur: 16 },
        { text: String(n), font: "500 330px 'Cormorant Garamond', Georgia, serif", y: 300, size: 280 },
      ]);
    }
    function ignite() {
      if (state !== "count") return;
      state = "burn"; burnAt = clock; fireOn = 0.01;
      counter.material.opacity = 0;
      sfx.fire && sfx.fire(true);
    }
    function explode() {
      state = "boom"; boomAt = clock; shake = 1; excite = 1;
      sfx.fire && sfx.fire(false);
      sfx.cheer && sfx.cheer();
      var centre = new T.Vector3(0, 7, -6);
      parts.forEach(function (m) {
        var wp = m.getWorldPosition(new T.Vector3()), dir = wp.sub(centre);
        dir.y = Math.abs(dir.y) + 1.5; dir.normalize();
        m.userData.v = dir.multiplyScalar(9 + Math.random() * 11);
        m.userData.w = new T.Vector3((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
        m.material.transparent = true;
      });
      burstAt(new T.Vector3(0, 11, -6), 0xffd678, 2.4);
      for (var e = 0; e < 120; e++) spawn(EMBER, e, "ember");
      for (var i = 0; i < 14; i++) (function (i) { setTimeout(function () { rocket(randomSky(60), null, i % 4 === 0); }, 250 + i * 200); })(i);
      drawText(banner, [
        { text: opts.year || "2027", font: "500 240px 'Cormorant Garamond', Georgia, serif", y: 170, size: 210 },
        { text: "Happy New Year, " + (opts.to || "") + "!", font: "400 150px 'Great Vibes', cursive", y: 405, size: 140 },
      ]);
    }
    function reset() {
      state = "count"; countStart = clock; lastSec = -1; cardGiven = false; excite = 0; fireOn = 0;
      parts.forEach(function (m) { m.position.copy(m.userData.home.p); m.rotation.copy(m.userData.home.r); m.material.opacity = m.userData.op; m.material.transparent = m.userData.tr; m.material.color.copy(m.userData.baseColor); if (m.userData.em) m.material.emissive.copy(m.userData.em); m.visible = true; m.userData.v = null; });
      plinth.material.color.setHex(0xffffff);
      counter.material.opacity = 1; banner.material.opacity = 0;
    }

    /* ── camera: a slow push in, then drag to look around ── */
    var yaw = 0, pitch = 0, yawTo = 0, pitchTo = 0, dist = 26, distTo = 26, intro = 0;
    function placeCamera(dt) {
      yaw += (yawTo - yaw) * Math.min(1, dt * 4); pitch += (pitchTo - pitch) * Math.min(1, dt * 4);
      intro = Math.min(1, intro + dt / 3.4);
      var e = 1 - Math.pow(1 - intro, 3);
      dist += (distTo - dist) * Math.min(1, dt * 3);
      var d = dist + (1 - e) * 24;
      var y0 = 4.4 + (1 - e) * 9 + pitch * 10;
      camera.position.set(target.x + Math.sin(yaw + (1 - e) * 0.35) * d, y0, target.z + Math.cos(yaw + (1 - e) * 0.35) * d);
      if (shake > 0.01) { camera.position.x += (Math.random() - 0.5) * shake * 0.6; camera.position.y += (Math.random() - 0.5) * shake * 0.6; }
      camera.lookAt(target.x, target.y + (1 - e) * 2, target.z);
    }

    var ray = new T.Raycaster(), ndc = new T.Vector2(), downAt = null, moved = 0;
    var el = renderer.domElement;
    function toNdc(ev) { var r = el.getBoundingClientRect(); ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); }
    el.addEventListener("pointerdown", function (ev) { downAt = { x: ev.clientX, y: ev.clientY, yaw: yawTo, pitch: pitchTo }; moved = 0; try { el.setPointerCapture(ev.pointerId); } catch (x) {} });
    el.addEventListener("pointermove", function (ev) {
      if (!downAt) return;
      var dx = ev.clientX - downAt.x, dy = ev.clientY - downAt.y; moved = Math.max(moved, Math.hypot(dx, dy));
      yawTo = Math.max(-0.8, Math.min(0.8, downAt.yaw - dx / el.clientWidth * 1.6));
      pitchTo = Math.max(-0.25, Math.min(0.55, downAt.pitch + dy / el.clientHeight * 0.9));
    });
    el.addEventListener("pointerup", function (ev) {
      if (!downAt) return;
      var tap = moved < 10; downAt = null;
      if (!tap) return;
      toNdc(ev); ray.setFromCamera(ndc, camera);
      if (state === "count" && ray.intersectObjects(parts.concat([plinth]), false).length) { ignite(); return; }
      var to = ray.ray.at(Math.max(25, Math.min(48, 30 / Math.max(0.2, ray.ray.direction.y + 0.35))), new T.Vector3());
      to.y = Math.max(15, Math.min(38, to.y));
      rocket(to);
    });
    el.addEventListener("wheel", function (ev) { distTo = Math.max(15, Math.min(36, distTo + ev.deltaY * 0.01)); ev.preventDefault(); }, { passive: false });

    /* ── the loop ── */
    var clock = 0, last = 0, running = false, raf = 0, tmp = new T.Vector3();
    var black = new T.Color(0x1a0a04);
    function loop(now) {
      raf = requestAnimationFrame(loop);
      var dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
      if (document.visibilityState !== "visible") return;
      clock += dt;
      skyMat.uniforms.time.value = clock; seaMat.uniforms.time.value = clock;

      if (state === "count") {
        var left = Math.max(0, Math.ceil(countFrom - (clock - countStart)));
        if (left !== lastSec) { lastSec = left; if (left > 0) { showCount(left); sfx.tick && sfx.tick(left <= 3); } }
        if (left === 0) ignite();
        counter.position.y = 19.6 + Math.sin(clock * 2) * 0.12;
        papp.rotation.y = Math.sin(clock * 0.5) * 0.05;
        armParts.L.forEach(function (m) { m.rotation.z = m.userData.home.r.z + Math.sin(clock * 2.2) * 0.05; });
        armParts.R.forEach(function (m) { m.rotation.z = m.userData.home.r.z - Math.sin(clock * 2.2 + 1) * 0.05; });
        pom.position.x = pom.userData.home.p.x + Math.sin(clock * 1.8) * 0.06;
      }
      if (state === "burn") {
        fireOn = Math.min(1.3, fireOn + dt * 0.7);
        var fl = 0.75 + Math.random() * 0.5; parts.forEach(function (m) { if (m.material.emissive) m.material.emissive.setRGB(0.32 * fireOn * fl, 0.08 * fireOn * fl, 0.0); m.material.color.lerp(black, dt * 0.55); });
        papp.rotation.z = Math.sin(clock * 13) * 0.006 * fireOn;
        if (clock - burnAt > 2.8) explode();
      }
      var since = clock - boomAt;
      if (fireOn > 0) {
        fireLight.intensity = (state === "boom" ? Math.max(0, 5 - since * 1.4) : 4.5 * fireOn) * (0.8 + Math.random() * 0.4);
        stepSystem(FIRE, dt, state === "burn" ? 950 * fireOn : Math.max(0, 300 - since * 80), "fire");
        stepSystem(SMOKE, dt, state === "burn" ? 18 * fireOn : Math.max(0, 22 - since * 2.5), "smoke");
        stepSystem(EMBER, dt, state === "boom" ? Math.max(0, 40 - since * 8) : 6 * fireOn, "ember");
        seaMat.uniforms.fireGlow.value = fireLight.intensity * 0.25;
      }
      if (state === "boom") {
        parts.forEach(function (m) {
          if (!m.userData.v || !m.visible) return;
          m.userData.v.y -= 9.8 * dt; m.position.addScaledVector(m.userData.v, dt / papp.scale.x);
          m.rotation.x += m.userData.w.x * dt; m.rotation.y += m.userData.w.y * dt; m.rotation.z += m.userData.w.z * dt;
          m.material.opacity = Math.max(0, m.userData.op * (1 - since / 1.7));
          if (m.material.opacity <= 0) m.visible = false;
        });
        plinth.material.color.lerp(new T.Color(0x221208), dt);
        banner.material.opacity = Math.min(1, Math.max(0, since - 0.6));
        banner.position.y = 17.8 + Math.sin(clock * 1.6) * 0.15;
        excite = Math.max(0.12, 1 - since / 9);
        if (!cardGiven && since > 4.2) { cardGiven = true; opts.onCard && opts.onCard(); }
        if (since > 3 && clock - lastAuto > (since < 14 ? 1.0 : 3.0)) { lastAuto = clock; rocket(randomSky(64)); }
      }
      placeCrowd(clock, excite);

      for (var r = rockets.length - 1; r >= 0; r--) {
        var R = rockets[r]; R.t += dt; var kk = Math.min(1, R.t / R.dur), ee = 1 - Math.pow(1 - kk, 2);
        var arr = R.pts.geometry.attributes.position.array;
        for (var q = 9; q > 0; q--) { arr[q * 3] = arr[(q - 1) * 3]; arr[q * 3 + 1] = arr[(q - 1) * 3 + 1]; arr[q * 3 + 2] = arr[(q - 1) * 3 + 2]; }
        tmp.lerpVectors(R.from, R.to, ee); tmp.x += Math.sin(R.t * 22) * 0.05;
        arr[0] = tmp.x; arr[1] = tmp.y; arr[2] = tmp.z;
        R.pts.geometry.attributes.position.needsUpdate = true;
        if (kk >= 1) { scene.remove(R.pts); R.pts.geometry.dispose(); R.pts.material.dispose(); rockets.splice(r, 1); burstAt(R.to, R.color, R.big); }
      }
      for (var b = bursts.length - 1; b >= 0; b--) {
        var B = bursts[b]; B.age += dt;
        var P = B.pts.geometry.attributes.position.array, L = B.lines.geometry.attributes.position.array;
        var drag = Math.pow(B.willow ? 0.25 : 0.32, dt), g = B.willow ? 5.5 : 4.2;
        for (var n = 0; n < B.n; n++) {
          var v = B.v[n]; v.multiplyScalar(drag); v.y -= g * dt;
          P[n * 3] += v.x * dt; P[n * 3 + 1] += v.y * dt; P[n * 3 + 2] += v.z * dt;
          L[n * 6] = P[n * 3] - v.x * B.trail; L[n * 6 + 1] = P[n * 3 + 1] - v.y * B.trail; L[n * 6 + 2] = P[n * 3 + 2] - v.z * B.trail;
          L[n * 6 + 3] = P[n * 3]; L[n * 6 + 4] = P[n * 3 + 1]; L[n * 6 + 5] = P[n * 3 + 2];
        }
        B.pts.geometry.attributes.position.needsUpdate = true; B.lines.geometry.attributes.position.needsUpdate = true;
        var life = 1 - B.age / B.life;
        B.pts.material.opacity = Math.max(0, life) * (B.tw && B.age > 0.6 ? 0.55 + 0.45 * Math.sin(B.age * 34) : 1);
        B.lines.material.opacity = Math.max(0, life * 0.9);
        if (B.age >= B.life) { scene.remove(B.pts, B.lines); B.pts.geometry.dispose(); B.lines.geometry.dispose(); B.pts.material.dispose(); B.lines.material.dispose(); bursts.splice(b, 1); }
      }
      flash *= Math.pow(0.07, dt); shake *= Math.pow(0.05, dt);
      skyMat.uniforms.flash.value = flash * 0.6; seaMat.uniforms.flash.value = flash; skyFlash.intensity = flash * 6;
      bulbs.material.size = 0.72 + Math.sin(clock * 3) * 0.06;
      phones.material.opacity = 0.6 + Math.sin(clock * 5) * 0.25;
      beams.forEach(function (m) { var ph = m.userData.ph; m.rotation.z = Math.sin(clock * 0.35 + ph) * 0.45; m.rotation.x = -0.25 + Math.cos(clock * 0.27 + ph) * 0.2; m.material.uniforms.a.value = 0.1 + 0.05 * excite; });
      palms.forEach(function (p, i) { p.rotation.z = Math.sin(clock * 0.7 + i) * 0.012; });

      placeCamera(dt);
      if (composer) composer.render(); else renderer.render(scene, camera);
    }

    function resize() {
      W = container.clientWidth || 1; H = container.clientHeight || 1;
      renderer.setSize(W, H); if (composer) { composer.setSize(W, H); }
      camera.aspect = W / H;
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
