/* The ground: DiDo's water (its caustic shader, ported from dido.js
   `ground`), in daylight. The light and two blooms take the colour of the
   token on screen, read from its own logo; with no clear colour, the plain
   light stays. Behind everything, never on text, a control or data. */
import { REDUCED } from './dom.js';

const PLAIN = [40, 44, 58];
const cv = document.getElementById('water');
let gl = null;
try { gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }); } catch { gl = null; }

const FS = 'precision mediump float;uniform vec2 R;uniform float t;uniform vec3 C1;uniform vec3 C2;uniform float G;uniform vec4 P;uniform float E;uniform vec4 K;uniform vec4 RP[3];'
  + 'float light(vec2 q,float ph){float a=sin(q.x*1.3+t)+sin(q.y*1.7-t*.8)+sin((q.x+q.y)*.9+t*.6)+sin(length(q-vec2(4.5,3.))*1.6-t)+ph;return pow(max(0.,1.-abs(a)*.55),6.);}'
  + 'void main(){vec2 uv=gl_FragCoord.xy/R;uv.y=1.-uv.y;float ar=R.x/R.y;'
  + 'vec2 a=vec2((uv.x-.28+sin(t*.3)*.08)/.36,(uv.y-.22)/.34);vec2 b=vec2((uv.x-.82)/.3,(uv.y-.86+cos(t*.25)*.06)/.3);float ma=exp(-dot(a,a));float mb=.8*exp(-dot(b,b));'
  + 'vec2 p=vec2((uv.x-P.x)*ar,uv.y-P.y);float d2=dot(p,p);float f=E*exp(-d2/.012);'
  + 'vec2 disp=vec2(p.x/ar,p.y)*f*K.x+P.zw*f*K.y;float glow=E*exp(-d2/.03)*K.z;float ph=0.;'
  + 'for(int i=0;i<3;i++){vec2 r=vec2((uv.x-RP[i].x)*ar,uv.y-RP[i].y);float w=length(r)-RP[i].z;float g=exp(-w*w/.0018)*RP[i].w;ph+=g*sin(w*70.);glow+=g*.35*K.z;}'
  + 'float m=ma+mb;vec3 col=(C1*ma+C2*mb)/max(m,.001);'
  + 'float al=light((uv-disp)*vec2(9.,6.),ph)*G*min(1.,m+glow)/255.;gl_FragColor=vec4(col/255.*al,al);}';

const U = {};
if (gl) {
  const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return gl.getShaderParameter(o, gl.COMPILE_STATUS) ? o : null; };
  const vs = sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'), fs = sh(gl.FRAGMENT_SHADER, FS);
  const pr = vs && fs ? gl.createProgram() : null;
  if (pr) {
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr);
    if (gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['R', 't', 'C1', 'C2', 'G', 'P', 'E', 'K', 'RP']) U[n] = gl.getUniformLocation(pr, n);
    } else gl = null;
  } else gl = null;
}

const T = { x: 0.5, y: 0.5, vx: 0, vy: 0, e: 0, rips: [], push: 0.2, drag: 0.02, lamp: 0.25 };
let tx = 0.5, ty = 0.5, has = false, lx = 0.5, ly = 0.5, lt = 0;
const ring = (x, y, a) => { if (T.rips.length >= 3) T.rips.shift(); T.rips.push({ x, y, a, age: 0, rad: 0, amp: 0 }); };
if (gl && !REDUCED) {
  addEventListener('pointermove', e => { tx = e.clientX / innerWidth; ty = e.clientY / innerHeight; if (!has) { T.x = tx; T.y = ty; has = true; } }, { passive: true });
  addEventListener('pointerdown', e => { tx = e.clientX / innerWidth; ty = e.clientY / innerHeight; ring(tx, ty, 0.4); }, { passive: true });
  document.addEventListener('pointerleave', () => { has = false; });
}
function step(dt, now) {
  if (has) { const k = 70, c = 2 * Math.sqrt(k); T.vx += (k * (tx - T.x) - c * T.vx) * dt; T.vy += (k * (ty - T.y) - c * T.vy) * dt; T.x += T.vx * dt; T.y += T.vy * dt; }
  else { T.vx *= 0.9; T.vy *= 0.9; }
  const sp = Math.hypot(T.vx, T.vy);
  T.e = Math.min(0.6, T.e * Math.pow(0.18, dt) + (has ? sp * 0.9 * dt * 8 : 0));
  if (!has) T.e *= Math.pow(0.25, dt);
  if (has && sp > 0.5 && now - lt > 320 && Math.hypot(T.x - lx, T.y - ly) > 0.1) { ring(T.x, T.y, Math.min(0.35, sp * 0.15)); lx = T.x; ly = T.y; lt = now; }
  for (let n = T.rips.length - 1; n >= 0; n--) { const r = T.rips[n]; r.age += dt; r.rad = 0.03 + r.age * 0.3; r.amp = r.a * Math.exp(-r.age * 1.8); if (r.age > 2.2) T.rips.splice(n, 1); }
}
function size() {
  if (!gl) return;
  const w = innerWidth, h = innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 1.5), k = Math.min(dpr, 2200 / Math.max(w, h)) * 0.4;
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k)); gl.viewport(0, 0, cv.width, cv.height);
}
size(); addEventListener('resize', size);

const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const rp = new Float32Array(12);
let t = Math.random() * 10, prev = 0, last = 0, mix = 0, want = null, from = PLAIN, to = PLAIN, to2 = PLAIN;

function frame(now) {
  if (!gl || document.hidden) return;
  if (last && now - last < 1000 / 30 - 4 && T.e < 0.004 && !T.rips.length && Math.abs(mix - (want ? 1 : 0)) < 0.002) return;
  const dt = Math.min(0.1, (now - (prev || now)) / 1000) || 1 / 30; prev = now; last = now;
  t += (REDUCED ? 0.0025 : 0.0015) * dt / 0.033; step(dt, now);
  mix += ((want ? 1 : 0) - mix) * Math.min(1, dt * 1.6);
  const c1 = lerp(PLAIN, to, mix), c2 = lerp(PLAIN, to2, mix), gain = (84 + (120 - 84) * mix) * 1.1;
  for (let n = 0; n < 3; n++) { const r = T.rips[n]; rp[n * 4] = r ? r.x : 0; rp[n * 4 + 1] = r ? r.y : 0; rp[n * 4 + 2] = r ? r.rad : -9; rp[n * 4 + 3] = r ? r.amp : 0; }
  gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.t, t); gl.uniform3f(U.C1, ...c1); gl.uniform3f(U.C2, ...c2); gl.uniform1f(U.G, gain);
  gl.uniform4f(U.P, T.x, T.y, T.vx, T.vy); gl.uniform1f(U.E, T.e); gl.uniform4f(U.K, T.push, T.drag, T.lamp, 0); gl.uniform4fv(U.RP, rp);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  cv.classList.add('on');
}

/* hue, saturation, lightness -> rgb 0..255 */
export function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}
const hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

export const water = {
  ok: !!gl,
  frame,
  /* a token's colours: one hue (0..360) or two [main, second], or null
     for the plain daylight */
  tint(hue) {
    want = hue == null ? null : hue;
    if (hue != null) {
      const [h1, h2] = Array.isArray(hue) ? hue : [hue, (hue + 24) % 360];
      const a = hsl(h1, 58, 52), b = hsl(h2 ?? (h1 + 24) % 360, 58, 52);
      from = to; to = lerp(a, [0, 0, 0], 0.22); to2 = lerp(b, [0, 0, 0], 0.22);
      document.documentElement.style.setProperty('--tint-a', hex(a));
      document.documentElement.style.setProperty('--tint-b', hex(b));
    }
    document.body.classList.toggle('tinted', hue != null);
    if (REDUCED) frame(performance.now());
  },
};

/* The colours of a logo, as DiDo reads them: the strongest hue among its
   saturated pixels and, when the mark has one, a second clearly different
   hue ([main, second]); null when it has no colour (a black, white or grey
   mark keeps the plain light). */
export function logoHue(url) {
  return new Promise(done => {
    if (!url) return done(null);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 32;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 32, 32);
        const d = g.getImageData(0, 0, 32, 32).data, bins = new Array(24).fill(0);
        let seen = 0, coloured = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue; seen++;
          const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, dl = mx - mn;
          if (dl < 0.18 || l < 0.12 || l > 0.9) continue;
          const s = dl / (1 - Math.abs(2 * l - 1));
          if (s < 0.3) continue;
          let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4;
          h = (h * 60 + 360) % 360; bins[Math.floor(h / 15)] += s; coloured++;
        }
        if (!seen || coloured / seen < 0.08) return done(null);
        let best = 0; for (let i = 1; i < 24; i++) if (bins[i] > bins[best]) best = i;
        const far = i => Math.min(Math.abs(i - best), 24 - Math.abs(i - best)) >= 3;
        let second = -1; for (let i = 0; i < 24; i++) if (far(i) && bins[i] >= bins[best] * 0.2 && (second < 0 || bins[i] > bins[second])) second = i;
        done([best * 15 + 7.5, second < 0 ? (best * 15 + 31.5) % 360 : second * 15 + 7.5]);
      } catch { done(null); }
    };
    img.onerror = () => done(null);
    img.src = '/api/logo?u=' + encodeURIComponent(url);
  });
}
