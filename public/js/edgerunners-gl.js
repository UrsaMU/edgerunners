import * as THREE from '/vendor/three/three.module.js';
import { EffectComposer } from '/vendor/three/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/three/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '/vendor/three/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '/vendor/three/postprocessing/OutputPass.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hasGsap = !!window.gsap;
const $ = (s) => document.querySelector(s);

setTimeout(() => {
  if (!window.__booted) {
    document.body.classList.add('nogl');
    const b = $('#boot');
    if (b) b.style.display = 'none';
  }
}, 12000);

const LANES = [
  { p: [[1085, 860], [1100, 1100], [1130, 1350], [1200, 1814]], cubic: 1, col: 0, s: 1.9 },
  { p: [[1105, 860], [1120, 1100], [1150, 1350], [1222, 1814]], cubic: 1, col: 1, s: -1.6 },
  { p: [[772, 980], [757, 1250], [737, 1550], [712, 1814]], cubic: 1, col: 0, s: 1.7 },
  { p: [[790, 980], [775, 1250], [755, 1550], [732, 1814]], cubic: 1, col: 1, s: -1.5 },
  { p: [[1300, 740], [1450, 905], [1600, 1080], [1760, 1300]], cubic: 0, col: 0, s: 2.1 },
  { p: [[1318, 728], [1468, 893], [1618, 1068], [1778, 1288]], cubic: 0, col: 1, s: -1.8 },
  { p: [[700, 945], [850, 950], [1000, 965], [1130, 985]], cubic: 1, col: 2, s: 2.4 },
  { p: [[700, 962], [850, 967], [1000, 982], [1130, 1002]], cubic: 1, col: 1, s: -2.0 },
  { p: [[1460, 1420], [1600, 1320], [1760, 1270], [1960, 1220]], cubic: 1, col: 0, s: 2.2 },
  { p: [[1470, 1440], [1610, 1340], [1770, 1290], [1970, 1240]], cubic: 1, col: 1, s: -1.9 },
  { p: [[1190, 1385], [1520, 1335]], cubic: 0, col: 0, s: 1.6 },
  { p: [[1300, 725], [1450, 715]], cubic: 0, col: 2, s: -1.4 },
  { p: [[660, 1200], [830, 1220]], cubic: 0, col: 0, s: 1.3 },
  { p: [[1350, 820], [1520, 950]], cubic: 0, col: 1, s: -1.5 },
  { p: [[870, 640], [880, 760], [875, 860], [900, 940]], cubic: 1, col: 0, s: 1.5 }
];

const MAXS = 64, seg = [], inf = [];
LANES.forEach((L, li) => {
  let pts = L.p;
  if (L.cubic) {
    const [a, b, c, d] = L.p;
    pts = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, u = 1 - t;
      pts.push([
        u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]
      ]);
    }
  }
  let cum = 0;
  for (let i = 0; i < pts.length - 1 && seg.length < MAXS; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], len = Math.hypot(x2 - x1, y2 - y1);
    seg.push(new THREE.Vector4(x1, y1, x2, y2));
    inf.push(new THREE.Vector4(cum, len, li * 4 + L.col, L.s));
    cum += len;
  }
});
const segCount = seg.length;
while (seg.length < MAXS) { seg.push(new THREE.Vector4()); inf.push(new THREE.Vector4()); }

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const FRAG = `
precision highp float;
uniform sampler2D uTex, uDepth;
uniform vec2 uRes, uImg, uMouse;
uniform float uTime, uZoom, uGlitch, uIntro, uScroll, uWarp;
uniform vec2 uCenter;
uniform float uFade;
uniform vec4 uSeg[${MAXS}], uInf[${MAXS}];
uniform int uN;
varying vec2 vUv;

float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }

vec2 cover(vec2 uv){
  float sa=uRes.x/uRes.y, ia=uImg.x/uImg.y;
  vec2 s = sa>ia ? vec2(1., ia/sa) : vec2(sa/ia, 1.);
  return (uv-.5)*s/uZoom + uCenter;
}

float flick(float s, float t){
  float a=h11(floor(t*14.+s*7.));
  return (a<.1 ? .12 : (a<.18 ? .5 : 1.)) * (.85+.15*sin(t*3.+s));
}

const vec4 NB[10] = vec4[10](
  vec4(1320.,90.,70.,140.), vec4(1590.,1610.,160.,90.), vec4(2080.,1650.,240.,50.), vec4(2110.,790.,30.,130.),
  vec4(330.,770.,110.,80.), vec4(560.,1040.,80.,45.), vec4(1820.,1090.,40.,80.), vec4(1380.,830.,60.,40.),
  vec4(860.,760.,90.,70.), vec4(1640.,370.,40.,70.));
const vec3 NC[10] = vec3[10](
  vec3(1.,.08,.5), vec3(1.,.08,.5), vec3(0.,.85,1.), vec3(1.,.08,.5), vec3(0.,.85,1.),
  vec3(1.,.08,.5), vec3(0.,.85,1.), vec3(1.,.1,.4), vec3(1.,.55,.1), vec3(0.,.85,1.));

vec3 laneCol(float c){ return c<.5 ? vec3(1.,.85,.55) : (c<1.5 ? vec3(1.,.08,.12) : vec3(.4,1.,1.)); }

void main(){
  float t=uTime;
  vec2 suv=vUv;
  float sl=floor(vUv.y*36.);
  float gh=h11(sl+floor(t*24.));
  suv.x += (gh>.72 ? (gh-.86)*.3 : 0.)*uGlitch;

  vec2 uv=cover(suv);
  uv += vec2(sin(t*.05), cos(t*.037))*.006;

  vec3 col;
  if(uGlitch>.01){
    float k=.007*uGlitch;
    col=vec3(texture2D(uTex,uv+vec2(k,0.)).r, texture2D(uTex,uv).g, texture2D(uTex,uv-vec2(k,0.)).b);
  } else col=texture2D(uTex,uv).rgb;
  if(uWarp>.01){
    vec3 acc=col;
    for(int k=1;k<12;k++){ float f=float(k)/11.; acc+=texture2D(uTex, mix(uv, uCenter, f*uWarp*.4)).rgb; }
    col=acc/12.;
  }
  col*=1.12;

  vec2 P=vec2(uv.x, 1.-uv.y)*uImg;

  for(int i=0;i<10;i++){
    vec2 dd=(P-NB[i].xy)/NB[i].zw;
    float g=exp(-dot(dd,dd)*1.6);
    float f=flick(float(i)*1.37, t);
    col*=1.+g*(f-1.)*.65;
    col+=NC[i]*g*f*.35;
  }

  vec3 tr=vec3(0.);
  for(int i=0;i<${MAXS};i++){
    if(i>=uN) break;
    vec4 s=uSeg[i], f=uInf[i];
    vec2 ab=s.zw-s.xy;
    float h=clamp(dot(P-s.xy,ab)/dot(ab,ab),0.,1.);
    float dist=length(P-s.xy-ab*h);
    if(dist>16.) continue;
    float lane=floor(f.z/4.), lc=mod(f.z,4.);
    float ph=(f.x+h*f.y)/150. - t*f.w*1.35;
    float cell=floor(ph), fr=fract(ph);
    float on=step(.28, h11(cell*1.73+lane*19.1));
    float fr2 = f.w>0. ? fr : 1.-fr;
    float trail = step(fr2,.62)*pow(fr2/.62, 2.2);
    float w = exp(-dist*dist/12.)*1.7 + exp(-dist*dist/70.)*.35;
    tr += laneCol(lc)*trail*on*w;
  }
  col += tr*1.4;

  float rev = step(1.-uIntro, vUv.y);
  col *= rev;
  col += vec3(0.,.9,1.)*exp(-pow((vUv.y-(1.-uIntro))*90.,2.))*step(uIntro,.995)*2.;
  col *= mix(1., .32, uScroll);
  col *= 1.-uFade;
  gl_FragColor=vec4(col,1.);
}`;

const PVERT = `
uniform float uTime, uPx, uIntro; uniform vec2 uMouse;
attribute vec4 aR;
varying float vA; varying vec3 vC;
void main(){
  float layer=aR.w;
  vec2 p;
  if(layer>.975){
    float dir = aR.z>.5 ? 1. : -1.;
    p = vec2(mod(aR.x*3. + uTime*.05*dir, 3.)-1.5, .25+aR.y*.6);
    gl_PointSize = 6.*uPx;
    float blink = step(fract(uTime*1.3+aR.x*5.), .18);
    vC = mix(vec3(1.,.15,.2), vec3(1.), blink);
    vA = .55 + blink*.8;
  } else {
    p = vec2(aR.x*2.4-1.2, mod(aR.y*2.4 + uTime*(.012+.05*layer), 2.4)-1.2);
    p.x += sin(uTime*.35+aR.y*20.)*.03;
    gl_PointSize = (1.2+layer*4.)*uPx;
    vA = (.18+.55*layer)*(.6+.4*sin(uTime*2.+aR.x*40.));
    vC = aR.z<.33 ? vec3(0.,.9,1.) : (aR.z<.66 ? vec3(1.,.15,.55) : vec3(1.,.7,.3));
  }
  vA *= uIntro;
  gl_Position=vec4(p,0.,1.);
}`;
const PFRAG = `
varying float vA; varying vec3 vC;
void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,0.,d); gl_FragColor=vec4(vC*a*vA,1.); }`;

const bar = $('#bar'), pct = $('#pct'), bytesEl = $('#bytes');
async function loadImage(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Image fetch failed: ' + url);
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !bar) {
    await res.arrayBuffer();
    return await new Promise((r, rej) => {
      const img = new Image();
      img.onload = () => r(img);
      img.onerror = rej;
      img.src = url;
    });
  }
  const reader = res.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (bytesEl) bytesEl.textContent = (got / 1024).toFixed(0) + ' KB' + (total ? ' / ' + (total / 1024).toFixed(0) + ' KB' : '');
    const f = total ? got / total : Math.min(.95, got / 760000);
    if (bar) bar.style.width = (f * 100).toFixed(1) + '%';
    if (pct) pct.textContent = Math.round(f * 100) + '%';
  }
  if (bar) bar.style.width = '100%';
  if (pct) pct.textContent = '100%';
  return await new Promise((r, rej) => {
    const img = new Image();
    img.onload = () => r(img);
    img.onerror = rej;
    img.src = url;
  });
}

let U = null, composer, renderer, pU;
const fadeAt = () => Math.min(1, Math.max(0, (scrollY - innerHeight) / (innerHeight * .75)));
addEventListener('scroll', () => {
  const f = fadeAt();
  const fb = document.getElementById('fallback');
  if (fb) fb.style.opacity = 1 - f;
  if (U && reduce && composer) { U.uFade.value = f; composer.render(); }
}, { passive: true });

const state = { mx: 0, my: 0, tx: 0, ty: 0, t: 0 };

async function initGL(assetsBase) {
  const canvas = $('#gl');
  if (!canvas) return false;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch (e) {
    document.body.classList.add('nogl');
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const [img, dimg] = await Promise.all([
    loadImage(`${assetsBase}/city.jpg`),
    new Promise((r, rej) => {
      const i = new Image();
      i.onload = () => r(i);
      i.onerror = rej;
      i.src = `${assetsBase}/depth.jpg`;
    })
  ]);

  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;

  const dtex = new THREE.Texture(dimg);
  dtex.needsUpdate = true;

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 10);
  const isHero = !!$('#hero');
  const isLogin = !!$('#loginview');

  U = {
    uTex: { value: tex },
    uDepth: { value: dtex },
    uRes: { value: new THREE.Vector2(1, 1) },
    uImg: { value: new THREE.Vector2(2272, 1814) },
    uMouse: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uZoom: { value: 1.08 },
    uGlitch: { value: 0 },
    uIntro: { value: (reduce || !hasGsap || !isHero) ? 1 : 0 },
    uScroll: { value: isLogin ? 0.6 : (isHero ? 0 : 0.5) },
    uWarp: { value: 0 },
    uFade: { value: 0 },
    uCenter: { value: new THREE.Vector2(.5, .5) },
    uSeg: { value: seg },
    uInf: { value: inf },
    uN: { value: segCount }
  };

  scene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, depthTest: false })
  ));

  const N = 7, g = new THREE.BufferGeometry(), aR = new Float32Array(N * 4);
  for (let i = 0; i < N * 4; i++) aR[i] = (i % 4 === 3) ? 1 : Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aR', new THREE.BufferAttribute(aR, 4));
  pU = { uTime: U.uTime, uMouse: U.uMouse, uIntro: U.uIntro, uPx: { value: renderer.getPixelRatio() } };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    vertexShader: PVERT,
    fragmentShader: PFRAG,
    uniforms: pU,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  pts.frustumCulled = false;
  scene.add(pts);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .38, .55, .82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w, h);
    U.uRes.value.set(w, h);
    pU.uPx.value = renderer.getPixelRatio();
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    state.tx = (e.clientX / innerWidth - .5) * 2;
    state.ty = -(e.clientY / innerHeight - .5) * 2;
  }, { passive: true });

  if (reduce) {
    composer.render();
    return true;
  }

  const clock = new THREE.Clock();
  const coarse = matchMedia('(pointer: coarse)').matches;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .05);
    state.t += dt;
    U.uTime.value = state.t;
    if (coarse) {
      state.tx = Math.sin(state.t * .25) * .6;
      state.ty = Math.cos(state.t * .19) * .4;
    }
    state.mx += (state.tx - state.mx) * Math.min(1, dt * 3);
    state.my += (state.ty - state.my) * Math.min(1, dt * 3);
    U.uMouse.value.set(state.mx, state.my);
    U.uFade.value = fadeAt();
    composer.render();
  });
  return true;
}

function introHero(firstBoot) {
  const boot = $('#boot');
  const ttl = $('#title');
  if (!ttl) return null;
  if (!hasGsap || reduce) {
    if (boot) boot.style.display = 'none';
    ttl.classList.add('lit');
    return null;
  }
  ttl.classList.remove('lit');
  const split = window.SplitText ? new SplitText('#title', { type: 'chars' }) : null;
  const tl = gsap.timeline();
  if (firstBoot && boot) {
    tl.to(boot, {
      autoAlpha: 0,
      duration: .35,
      ease: 'steps(5)',
      onComplete: () => { boot.style.display = 'none'; }
    });
  } else if (boot) {
    boot.style.display = 'none';
  }
  if (U) {
    tl.fromTo(U.uGlitch, { value: 1 }, { value: 0, duration: 1.1, ease: 'power2.out' }, '<')
      .fromTo(U.uIntro, { value: 0 }, { value: 1, duration: 1.3, ease: 'power2.inOut' }, '<');
  }
  tl.from('header .sam', { scale: 2.2, autoAlpha: 0, rotation: -12, duration: .5, ease: 'steps(6)' }, '-=.8')
    .from('header .logo, header nav a', { y: -30, autoAlpha: 0, stagger: .06, duration: .5, ease: 'power3.out' }, '-=.7')
    .from('.tag', { x: -40, autoAlpha: 0, duration: .4, ease: 'steps(6)' }, '-=.3');
  if (split) {
    tl.from(split.chars, { yPercent: 110, autoAlpha: 0, color: '#ffffff', filter: 'blur(10px)', stagger: { each: .05, from: 'random' }, duration: .55, ease: 'power4.out' }, '-=.2');
  } else {
    tl.from('#title', { y: 30, autoAlpha: 0, duration: .5, ease: 'power3.out' }, '-=.2');
  }
  tl.add(() => ttl.classList.add('lit'))
    .from('.sub', { autoAlpha: 0, letterSpacing: '1em', duration: .8, ease: 'power3.out' }, '-=.4')
    .from('.lede, .ctas a', { y: 24, autoAlpha: 0, stagger: .08, duration: .5 }, '-=.5')
    .from('.uplink .fr', { scaleX: 0, transformOrigin: 'left center', duration: .6, ease: 'power2.inOut' }, '-=.6')
    .from('.uplink .hud', { scale: .4, autoAlpha: 0, rotation: (i) => i ? 160 : -10, x: (i) => i ? -40 : 60, duration: .6, ease: 'back.out(2)', stagger: .1 }, '-=.3')
    .from('.ticker', { y: 40, autoAlpha: 0, duration: .5, ease: 'power3.out' }, '-=.3');
  return tl;
}

function glitchLoop() {
  if (!hasGsap || reduce) return;
  gsap.delayedCall(gsap.utils.random(4.5, 9), () => {
    if (U) gsap.fromTo(U.uGlitch, { value: gsap.utils.random(.5, 1) }, { value: 0, duration: .45, ease: 'power2.out' });
    glitchLoop();
  });
}

function hoverFx() {
  if (!hasGsap || reduce) return;
  document.querySelectorAll('.uplink').forEach((c) => {
    const huds = c.querySelectorAll('.hud');
    c.addEventListener('pointerenter', () => {
      gsap.fromTo(huds, { x: () => gsap.utils.random(-6, 6), y: () => gsap.utils.random(-4, 4) }, { x: 0, y: 0, duration: .3, ease: 'steps(6)' });
      const fr = c.querySelector('.fr');
      if (fr) gsap.fromTo(fr, { opacity: 1 }, { opacity: .6, duration: .5, ease: 'steps(5)' });
    });
  });
}

(async () => {
  const canvas = $('#gl');
  const assetsBase = canvas ? canvas.dataset.assets : '';
  const boot = $('#boot');
  let skipped = false, tl = null;
  let alreadyBooted = false;
  try { alreadyBooted = !!sessionStorage.getItem('edgerunners_booted'); } catch (e) {}

  const skipBtn = $('#skip');
  if (skipBtn) {
    skipBtn.addEventListener('click', () => {
      skipped = true;
      if (tl) tl.progress(1);
    });
  }

  if (boot && !alreadyBooted && hasGsap && !reduce) {
    gsap.fromTo('#bootlogo', { opacity: 0 }, { opacity: 1, duration: .6, ease: 'steps(8)' });
    gsap.from('#boot .bl', { autoAlpha: 0, x: -10, stagger: .18, duration: .2, ease: 'steps(3)' });
  }

  const ok = assetsBase ? await initGL(assetsBase).catch((e) => {
    console.error(e);
    document.body.classList.add('nogl');
    return false;
  }) : false;

  if (!ok && U) U.uIntro.value = 1;
  window.__booted = true;

  if ($('#hero')) {
    if (alreadyBooted && U) U.uIntro.value = 1;
    tl = introHero(!alreadyBooted && !window.__pendingDive);
    if (tl && skipped) tl.progress(1);
    try { sessionStorage.setItem('edgerunners_booted', '1'); } catch (e) {}
  } else if ($('#mw-body') && hasGsap && !reduce && !window.__pendingScrub) {
    gsap.fromTo('#mw-body', { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: .5, ease: 'power3.out' });
    gsap.fromTo('.portlet', { autoAlpha: 0, x: 20 }, { autoAlpha: 1, x: 0, stagger: .06, duration: .4, delay: .1, ease: 'steps(6)' });
  } else if ($('#loginview') && hasGsap && !reduce) {
    gsap.fromTo('.lg-panel', { clipPath: 'inset(0% 0% 100% 0%)' }, {
      clipPath: 'inset(0% 0% 0% 0%)',
      duration: .5,
      ease: 'steps(10)',
      onComplete: () => { const p = $('.lg-panel'); if (p) p.style.clipPath = ''; }
    });
    gsap.from('.lg-side', { autoAlpha: 0, x: 18, duration: .4, delay: .15, ease: 'steps(6)' });
    gsap.from('.lg-kv p, .lg-term .lg-tline', { autoAlpha: 0, x: -8, stagger: .12, duration: .25, delay: .3, ease: 'steps(4)' });
  }

  if (window.__pendingDive && hasGsap && !reduce) {
    window.__pendingDive = false;
    const flash = $('#flash');
    const dtl = gsap.timeline();
    if (flash) dtl.fromTo(flash, { opacity: 1 }, { opacity: 0, duration: .6, ease: 'power2.out' }, 0);
    if (U) {
      dtl.fromTo(U.uZoom, { value: 2.6 }, { value: 1.08, duration: 1.2, ease: 'expo.out' }, 0)
        .fromTo(U.uWarp, { value: .9 }, { value: 0, duration: 1, ease: 'power2.out' }, 0)
        .fromTo(U.uGlitch, { value: 1 }, { value: 0, duration: .7, ease: 'power2.out' }, 0);
    }
  }

  hoverFx();
  glitchLoop();
})();

const FOCUS = { x: 1110 / 2272, y: 1 - 960 / 1814 };

function playScrubIn() {
  const pg = $('#mw-page'), bar = $('#scanbar');
  if (!pg || !bar || !hasGsap || reduce) return;
  const H = pg.offsetHeight;
  const end = Math.min(H, innerHeight - pg.getBoundingClientRect().top + 40);
  const sc = { y: 0 };
  const h = $('#firstHeading');
  if (h && window.ScrambleTextPlugin) {
    gsap.registerPlugin(ScrambleTextPlugin);
    const txt = h.lastChild && h.lastChild.nodeType === 3 ? h.lastChild : null;
    if (txt) {
      const w = document.createElement('span');
      w.textContent = txt.nodeValue;
      txt.replaceWith(w);
      gsap.to(w, { duration: .7, ease: 'none', scrambleText: { text: w.textContent, chars: '01<>/\\[]{}=+*#', revealDelay: .15, speed: .8 } });
    } else {
      gsap.to(h, { duration: .7, scrambleText: { text: h.textContent, chars: '01<>/\\[]{}=+*#', revealDelay: .15 } });
    }
  }
  gsap.set(bar, { top: pg.offsetTop, y: 0, opacity: 1 });
  gsap.set(pg, { clipPath: `inset(0px 0px ${H}px 0px)` });
  const tl = gsap.timeline({
    onComplete: () => {
      pg.style.clipPath = '';
      gsap.to(bar, { opacity: 0, duration: .15 });
    }
  });
  tl.to(sc, {
    y: end,
    duration: .65,
    ease: 'power2.inOut',
    onUpdate: () => {
      gsap.set(bar, { y: sc.y });
      pg.style.clipPath = `inset(0px 0px ${Math.max(0, H - sc.y)}px 0px)`;
    }
  }, 0);
  if (U) tl.fromTo(U.uGlitch, { value: .8 }, { value: 0, duration: .35, ease: 'power2.out' }, 0);
}

function setupPageTransitions() {
  let tx = null;
  try {
    tx = sessionStorage.getItem('edgerunners_tx');
    sessionStorage.removeItem('edgerunners_tx');
  } catch (e) {}

  if (tx === 'dive' && hasGsap && !reduce) {
    window.__pendingDive = true;
    const flash = $('#flash');
    if (flash) gsap.set(flash, { opacity: 1 });
  } else if (tx === 'scrub' && $('#page2')) {
    window.__pendingScrub = true;
    playScrubIn();
  }

  if (!hasGsap || reduce) return;
  let navigating = false;

  document.addEventListener('click', (e) => {
    if (navigating || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a) return;
    if (a.target && a.target !== '_self') return;
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    let url;
    try { url = new URL(href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    if (/Userlogout|action=submit/i.test(url.href)) return;

    e.preventDefault();
    navigating = true;

    const isCurrentlyWiki = !!$('#page2');
    const isTargetSpecialOrMain = /Main_Page|Special:UserLogin|Special:CreateAccount|Special:UserLogout/i.test(url.pathname + url.search) || url.pathname === '/';

    if (isCurrentlyWiki && !isTargetSpecialOrMain) {
      const pg = $('#mw-page');
      try { sessionStorage.setItem('edgerunners_tx', 'scrub'); } catch (err) {}
      const tl = gsap.timeline({ onComplete: () => { location.href = url.href; } });
      if (U) tl.to(U.uGlitch, { value: .8, duration: .12, ease: 'steps(2)' }, 0);
      if (pg) {
        tl.fromTo(pg, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: .28, ease: 'steps(7)' }, 0);
      } else {
        tl.to({}, { duration: .15 });
      }
      return;
    }

    const cur = $('#hero') || $('#page2') || $('#loginview');
    try { sessionStorage.setItem('edgerunners_tx', 'dive'); } catch (err) {}
    const tl = gsap.timeline({ onComplete: () => { location.href = url.href; } });
    if (cur) tl.to(cur, { autoAlpha: 0, scale: 1.08, filter: 'blur(12px)', duration: .45, ease: 'power2.in' }, 0);
    if (U) {
      tl.to(U.uCenter.value, { x: FOCUS.x, y: FOCUS.y, duration: .85, ease: 'power2.inOut' }, 0)
        .to(U.uZoom, { value: 5.5, duration: .85, ease: 'power3.in' }, 0)
        .to(U.uWarp, { value: 1, duration: .85, ease: 'power3.in' }, 0)
        .to(U.uGlitch, { value: 1, duration: .2, ease: 'steps(4)' }, .6);
    }
    const flash = $('#flash');
    if (flash) tl.to(flash, { opacity: 1, duration: .12, ease: 'none' }, .75);
  });
}

setupPageTransitions();
