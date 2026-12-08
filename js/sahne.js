/* Cihangir Reklam Ajansı: "Altın Elmanın Yolculuğu"
   Kaydırınca oynayan durak videoları ve duraklar arası altın kum geçişi (WebGL). */
(() => {
  'use strict';

  const html = document.documentElement;
  const hikaye = document.getElementById('hikaye');
  const sahne = document.getElementById('sahne');
  const perde = document.getElementById('perde');
  const kum = document.getElementById('kum');
  const izler = document.getElementById('izler');
  const cetvel = document.querySelectorAll('.cetvel li');
  const cetvelKutu = document.querySelector('.cetvel');

  const DURAK_SAYISI = 5;
  const BEKLEME_SN = 1.5;   // her videonun ilk 1,5 saniyesi "nefes alan" bekleme
  const azHareket = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Zaman çizelgesi: uzunluklar ekran yüksekliğinin yüzdesi (vh)
  // tur: oku = yazı okunur, video 0–1,5 sn; yaklas = kamera altın nesneye iner; gec = kum geçişi
  const CIZELGE = [
    { tur: 'oku', durak: 0, pano: '0a', boy: 110, ilk: true },
    { tur: 'oku', durak: 0, pano: '0b', boy: 120 },
    { tur: 'yaklas', durak: 0, boy: 100 },
    { tur: 'gec', durak: 0, boy: 90 },
    { tur: 'oku', durak: 1, pano: '1', boy: 140, id: 'durak-2' },
    { tur: 'yaklas', durak: 1, boy: 100 },
    { tur: 'gec', durak: 1, boy: 90 },
    { tur: 'oku', durak: 2, pano: '2', boy: 130, id: 'durak-3' },
    { tur: 'yaklas', durak: 2, boy: 100 },
    { tur: 'gec', durak: 2, boy: 90 },
    { tur: 'oku', durak: 3, pano: '3', boy: 140, id: 'durak-4' },
    { tur: 'yaklas', durak: 3, boy: 100 },
    { tur: 'gec', durak: 3, boy: 90 },
    { tur: 'oku', durak: 4, pano: '4a', boy: 120, id: 'durak-5' },
    { tur: 'oku', durak: 4, pano: '4b', boy: 140 },
    { tur: 'yaklas', durak: 4, boy: 100 },
    { tur: 'gec', durak: 4, boy: 100, son: true }   // son durak → dinlenme tuvali
  ];

  // Her durakta "oku" bölümleri videonun 0–1,5 sn'sini paylaşır
  let bas = 0;
  CIZELGE.forEach(s => { s.bas = bas; bas += s.boy; });
  const TOPLAM = bas;
  for (let d = 0; d < DURAK_SAYISI; d++) {
    const okular = CIZELGE.filter(s => s.durak === d && s.tur === 'oku');
    const top = okular.reduce((t, s) => t + s.boy, 0);
    let b = 0;
    okular.forEach(s => { s.vBas = b / top; s.vBit = (b + s.boy) / top; b += s.boy; });
  }

  // Menü bağlantıları için durak işaretleri
  CIZELGE.filter(s => s.id).forEach(s => {
    const a = document.createElement('span');
    a.id = s.id;
    a.style.cssText = `position:absolute;left:0;top:calc(${s.bas}vh + 2px);width:1px;height:1px`;
    izler.appendChild(a);
  });
  izler.style.cssText = `position:relative;height:${TOPLAM}vh`;

  const panolar = {};
  document.querySelectorAll('.pano[data-pano]').forEach(p => { panolar[p.dataset.pano] = p; });

  const cihaz = () => (matchMedia('(max-aspect-ratio: 1/1)').matches ? 'tel' : 'pc');
  let tur = cihaz();
  const yol = (d, ek) => `medya/${tur}/durak-${d + 1}${ek}`;
  const TUVAL = 'gorseller/tuval.webp';

  // ---------- WebGL var mı? Yoksa ya da bozulursa yumuşak geçiş (crossfade) kullanılır ----------
  // Not: "Hareketi azalt" açık olsa bile hikâye çalışır; geçiş sadece kaydırınca ilerler.
  const glAyar = { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false };
  let gl = null;
  try { gl = kum.getContext('webgl', glAyar) || kum.getContext('experimental-webgl', glAyar); } catch (e) { gl = null; }

  // ---------- Videolar ve resimler ----------
  const katmanlar = [];   // durak başına { video, resim }
  function katmanKur() {
    perde.innerHTML = '';
    katmanlar.length = 0;
    for (let d = 0; d < DURAK_SAYISI; d++) {
      const resim = new Image();
      resim.alt = '';
      resim.decoding = 'async';
      resim.src = yol(d, '-ilk.webp');
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'none';
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.dataset.src = yol(d, '.mp4');
      perde.append(resim, video);
      katmanlar.push({ video, resim, yuklendi: false, hazir: false });
    }
  }
  function videoYukle(d) {
    const k = katmanlar[d];
    if (!k || k.yuklendi) return;
    k.yuklendi = true;
    const v = k.video;
    v.preload = 'auto';
    v.src = v.dataset.src;
    v.addEventListener('loadeddata', () => { k.hazir = true; }, { once: true });
    // iOS Safari veriyi ancak oynatma denemesinden sonra indirir
    v.addEventListener('loadedmetadata', () => {
      const s = v.play();
      if (s && s.then) s.then(() => v.pause()).catch(() => {});
    }, { once: true });
    v.load();
  }
  katmanKur();

  // ---------- WebGL kum ----------
  const VS = `
    attribute vec2 aPos; attribute vec4 aR;
    uniform float uP; uniform vec2 uGor; uniform float uHucre;
    uniform vec4 uKapA; uniform vec4 uKapB;
    varying vec2 vA; varying vec2 vB; varying float vT; varying float vS;
    void main(){
      float d = distance(aPos, vec2(0.5));
      float gecikme = d * 0.45 + aR.x * 0.25;
      float t = clamp(uP * 1.7 - gecikme, 0.0, 1.0);
      t = t * t * (3.0 - 2.0 * t);
      float s = sin(3.14159 * t);
      vec2 yon = aPos - 0.5 + (aR.yz - 0.5) * 0.7;
      yon = yon / max(length(yon), 0.0001);
      float a = (aR.w - 0.5) * 3.2 * t;
      yon = vec2(yon.x * cos(a) - yon.y * sin(a), yon.x * sin(a) + yon.y * cos(a));
      vec2 kay = yon * s * (0.04 + 0.22 * aR.y * aR.y);
      kay.y -= s * 0.05 * aR.z;
      vec2 p = aPos + vec2(kay.x * uGor.y / uGor.x, kay.y);
      gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
      gl_PointSize = uHucre * (1.25 - 0.25 * s);
      vA = (aPos - 0.5) * uKapA.xy + 0.5;
      vB = (aPos - 0.5) * uKapB.xy + 0.5;
      vT = t; vS = s;
    }`;
  const FS = `
    precision mediump float;
    uniform sampler2D uA; uniform sampler2D uB;
    varying vec2 vA; varying vec2 vB; varying float vT; varying float vS;
    void main(){
      if (vS > 0.25) { vec2 q = gl_PointCoord - 0.5; if (dot(q, q) > 0.25) discard; }
      vec3 a = texture2D(uA, vA).rgb;
      vec3 b = texture2D(uB, vB).rgb;
      vec3 c = mix(a, b, smoothstep(0.42, 0.58, vT));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      vec3 altin = vec3(0.93, 0.76, 0.45) * (0.45 + 1.1 * l);
      gl_FragColor = vec4(mix(c, altin, vS * 0.75), 1.0);
    }`;
  function golge(tip, kaynak) {
    const s = gl.createShader(tip);
    gl.shaderSource(s, kaynak); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  let prog, U, bufPos, bufR, aPos, aR;
  if (gl) {
    try {
      prog = gl.createProgram();
      gl.attachShader(prog, golge(gl.VERTEX_SHADER, VS));
      gl.attachShader(prog, golge(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      const yer = n => gl.getUniformLocation(prog, n);
      U = { p: yer('uP'), gor: yer('uGor'), hucre: yer('uHucre'), kapA: yer('uKapA'), kapB: yer('uKapB'), a: yer('uA'), b: yer('uB') };
      gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1);
      bufPos = gl.createBuffer(); bufR = gl.createBuffer();
      aPos = gl.getAttribLocation(prog, 'aPos'); aR = gl.getAttribLocation(prog, 'aR');
    } catch (e) { gl = null; }
  }
  // Telefon arka plana atınca WebGL kaybolabilir: o zaman yumuşak geçişe düş
  kum.addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; kum.style.opacity = 0; }, false);
  // Yedek geçiş katmanı: sonraki durağın resmi yavaşça belirir
  const gecis = new Image();
  gecis.alt = ''; gecis.className = 'gecis'; gecis.decoding = 'async';
  perde.after(gecis);
  let noktaSayisi = 0, gorG = 1, gorY = 1, olcek = 1;

  function boyutla() {
    if (!gl) return;
    olcek = Math.min(window.devicePixelRatio || 1, 1.5);
    gorG = sahne.clientWidth; gorY = sahne.clientHeight;
    kum.width = Math.round(gorG * olcek); kum.height = Math.round(gorY * olcek);
    gl.viewport(0, 0, kum.width, kum.height);
    const hucre = gorG < 700 ? 4 : 3;              // css piksel
    const sx = Math.ceil(gorG / hucre), sy = Math.ceil(gorY / hucre);
    noktaSayisi = sx * sy;
    const pos = new Float32Array(noktaSayisi * 2), r = new Float32Array(noktaSayisi * 4);
    let i = 0;
    for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++, i++) {
      pos[i * 2] = (x + 0.5) / sx; pos[i * 2 + 1] = (y + 0.5) / sy;
      r[i * 4] = Math.random(); r[i * 4 + 1] = Math.random(); r[i * 4 + 2] = Math.random(); r[i * 4 + 3] = Math.random();
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, bufPos); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufR); gl.bufferData(gl.ARRAY_BUFFER, r, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aR); gl.vertexAttribPointer(aR, 4, gl.FLOAT, false, 0, 0);
    gl.uniform2f(U.gor, gorG, gorY);
    gl.uniform1f(U.hucre, hucre * olcek);
  }

  const dokular = new Map();   // adres → { tex, en, boy } ya da 'yukleniyor'
  function doku(adres) {
    const v = dokular.get(adres);
    if (v && v !== 'yukleniyor') return v;
    if (!gl) return null;
    if (!v) {
      dokular.set(adres, 'yukleniyor');
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        if (!gl) { dokular.delete(adres); return; }
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        dokular.set(adres, { tex, en: im.naturalWidth, boy: im.naturalHeight });
      };
      im.onerror = () => dokular.delete(adres);
      im.src = adres;
    }
    return null;
  }
  function kapla(d) {   // object-fit: cover
    const ta = d.en / d.boy, va = gorG / gorY;
    return va > ta ? [1, ta / va] : [va / ta, 1];
  }
  function kumCiz(p, A, B) {
    const ka = kapla(A), kb = kapla(B);
    gl.uniform4f(U.kapA, ka[0], ka[1], 0, 0);
    gl.uniform4f(U.kapB, kb[0], kb[1], 0, 0);
    gl.uniform1f(U.p, p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.tex);
    gl.clearColor(0.07, 0.13, 0.30, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, noktaSayisi);
  }

  // ---------- Kaydırma döngüsü ----------
  let hedef = 0, simdi = 0, ilkKare = true, gorunenDurak = -1;
  const yumusak = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function kaydirmaOku() {
    const ust = hikaye.getBoundingClientRect().top;
    const vh = window.innerHeight / 100;
    hedef = Math.min(TOPLAM, Math.max(0, -ust / vh));
  }

  function durakGoster(d, sahneDurak) {
    katmanlar.forEach((k, i) => {
      const goster = i === d;
      k.video.classList.toggle('gorunur', goster && k.hazir);
      k.resim.classList.toggle('gorunur', goster && !k.hazir);
    });
    if (gorunenDurak !== sahneDurak) {
      gorunenDurak = sahneDurak;
      cetvel.forEach((li, i) => li.classList.toggle('aktif', i === sahneDurak));
    }
  }

  function videoSar(d, sn) {
    const k = katmanlar[d];
    if (!k || !k.hazir) return;
    const v = k.video;
    const sure = (isFinite(v.duration) && v.duration > 0) ? v.duration - 0.05 : 5;
    const t = Math.min(sure, Math.max(0, sn));
    if (!v.seeking && Math.abs(v.currentTime - t) > 1 / 60) v.currentTime = t;
  }

  function kare() {
    simdi = ilkKare ? hedef : simdi + (hedef - simdi) * 0.14;
    if (Math.abs(hedef - simdi) < 0.01) simdi = hedef;
    ilkKare = false;

    // Hangi bölümdeyiz?
    let s = CIZELGE[CIZELGE.length - 1];
    for (const x of CIZELGE) { if (simdi < x.bas + x.boy) { s = x; break; } }
    const p = Math.min(1, Math.max(0, (simdi - s.bas) / s.boy));
    const d = s.durak;

    // Yakındaki videoları önceden yükle
    videoYukle(d);
    if (s.tur !== 'oku' || p > 0.3) videoYukle(d + 1);

    // Yazı panoları
    for (const x of CIZELGE) {
      if (x.tur !== 'oku') continue;
      const pano = panolar[x.pano];
      let a = 0;
      if (x === s) {
        const giris = x.ilk ? 1 : yumusak(0, 0.16, p);
        a = giris * (1 - yumusak(0.84, 1, p));
      }
      pano.style.opacity = a.toFixed(3);
      pano.style.transform = innerWidth / innerHeight <= 1
        ? `translateY(${((1 - a) * 18).toFixed(1)}px)`
        : `translateY(calc(-50% + ${((1 - a) * 18).toFixed(1)}px))`;
      pano.classList.toggle('acik', a > 0.01);
    }

    // Sahne
    if (s.tur === 'oku') {
      durakGoster(d, d);
      videoSar(d, BEKLEME_SN * (s.vBas + (s.vBit - s.vBas) * p));
      kum.style.opacity = 0; gecis.style.opacity = 0;
    } else if (s.tur === 'yaklas') {
      durakGoster(d, d);
      const v = katmanlar[d].video;
      const sure = isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
      videoSar(d, BEKLEME_SN + (sure - BEKLEME_SN) * yumusak(0, 1, p));
      kum.style.opacity = 0; gecis.style.opacity = 0;
    } else {
      const hedefResim = s.son ? TUVAL : yol(d + 1, '-ilk.webp');
      if (gl) {
        // Kum geçişi: önceki durağın son karesi → sonraki durağın ilk karesi (ya da tuval)
        gecis.style.opacity = 0;
        const A = doku(yol(d, '-son.webp'));
        const B = doku(hedefResim);
        if (s.son) durakGoster(d, d);
        else if (p < 0.5) durakGoster(d, d); else durakGoster(d + 1, d + 1);
        if (p < 0.5) videoSar(d, 99); else if (!s.son) videoSar(d + 1, 0);
        if (A && B) {
          kumCiz(p, A, B);
          kum.style.opacity = s.son ? Math.min(1, p * 20) : (Math.min(1, p * 20) * Math.min(1, (1 - p) * 20));
        } else {
          kum.style.opacity = 0;
        }
      } else {
        // Yedek: önceki durak durur, sonraki durağın resmi yavaşça belirir
        kum.style.opacity = 0;
        if (gecis.dataset.adres !== hedefResim) { gecis.dataset.adres = hedefResim; gecis.src = hedefResim; }
        const g = yumusak(0.15, 0.85, p);
        if (s.son || g < 1) { durakGoster(d, d); videoSar(d, 99); gecis.style.opacity = g.toFixed(3); }
        else { durakGoster(d + 1, d + 1); videoSar(d + 1, 0); gecis.style.opacity = 0; }
      }
    }
    if (gl && s.son && p >= 0.999 && A_B_hazir(d)) kum.style.opacity = 1;

    cetvelKutu.classList.toggle('gizli', hedef >= TOPLAM - 1);
    requestAnimationFrame(kare);
  }
  function A_B_hazir(d) {
    const a = dokular.get(yol(d, '-son.webp')), b = dokular.get(TUVAL);
    return a && a !== 'yukleniyor' && b && b !== 'yukleniyor';
  }

  // Bir sonraki geçişin resimlerini erken iste
  for (let d = 0; d < DURAK_SAYISI; d++) { doku(yol(d, '-son.webp')); doku(d < DURAK_SAYISI - 1 ? yol(d + 1, '-ilk.webp') : TUVAL); }

  boyutla();
  kaydirmaOku();
  addEventListener('scroll', kaydirmaOku, { passive: true });
  let boyutZaman;
  addEventListener('resize', () => {
    clearTimeout(boyutZaman);
    boyutZaman = setTimeout(() => {
      const yeni = cihaz();
      if (yeni !== tur) {
        tur = yeni;
        dokular.forEach(v => v && v.tex && gl && gl.deleteTexture(v.tex));
        dokular.clear();
        katmanKur();
        for (let d = 0; d < DURAK_SAYISI; d++) { doku(yol(d, '-son.webp')); doku(d < DURAK_SAYISI - 1 ? yol(d + 1, '-ilk.webp') : TUVAL); }
      }
      boyutla();
      kaydirmaOku();
    }, 150);
  });
  requestAnimationFrame(kare);
  tozBaslat();

  // ---------- Dinlenme alanında yavaşça yağan altın toz ----------
  function tozBaslat() {
    const c = document.getElementById('toz');
    if (!c || azHareket) return;
    const x = c.getContext('2d');
    const alan = c.parentElement;
    let parcalar = [], calis = false, en = 0, boy = 0;
    function kur() {
      const o = Math.min(devicePixelRatio || 1, 2);
      en = window.innerWidth; boy = window.innerHeight;
      c.width = en * o; c.height = boy * o;
      x.setTransform(o, 0, 0, o, 0, 0);
      const n = Math.round(Math.min(160, en * boy / 9000));
      parcalar = Array.from({ length: n }, () => ({ x: Math.random() * en, y: Math.random() * boy, r: 0.6 + Math.random() * 1.6, h: 0.15 + Math.random() * 0.45, s: Math.random() * 6.28 }));
    }
    function ciz() {
      if (!calis) return;
      x.clearRect(0, 0, en, boy);
      for (const q of parcalar) {
        q.y += q.h; q.s += 0.01; q.x += Math.sin(q.s) * 0.2;
        if (q.y > boy + 4) { q.y = -4; q.x = Math.random() * en; }
        x.fillStyle = `rgba(227,196,138,${0.35 + 0.35 * Math.sin(q.s * 3) ** 2})`;
        x.beginPath(); x.arc(q.x, q.y, q.r, 0, 6.283); x.fill();
      }
      requestAnimationFrame(ciz);
    }
    kur();
    addEventListener('resize', kur);
    new IntersectionObserver(e => {
      const g = e[0].isIntersecting;
      if (g && !calis) { calis = true; requestAnimationFrame(ciz); } else if (!g) calis = false;
    }).observe(alan);
  }
})();
