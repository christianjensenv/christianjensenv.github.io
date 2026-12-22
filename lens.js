// Photos drawn as live code. A lens turns the code back into the photo.
(() => {
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
const fail = () => { document.documentElement.classList.add('nogl'); canvas.remove(); };
if (!gl || !window.TEX) return fail();

const frag = `precision highp float;
uniform vec2 R, M; uniform float C, T, P, KA, KB, L, D, S; uniform vec4 RA, RB; uniform sampler2D A, B, G;
const float N = 24.;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float edge(vec4 r, vec2 u) {
  float e = 1.;
  if (r.x > 1.) e *= smoothstep(0., .3, u.x);
  if (r.x + r.z < R.x - 1.) e *= smoothstep(1., .7, u.x);
  if (r.y + r.w < R.y - 1.) e *= smoothstep(1., .75, u.y);
  if (r.y > 1.) e *= smoothstep(0., .1, u.y);
  return e * step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.);
}
vec3 pick(vec2 p, float b) {
  vec2 a = (p - RA.xy) / RA.zw, c = (p - RB.xy) / RB.zw;
  return b < .5 ? texture2D(A, a).rgb * edge(RA, a) : texture2D(B, c).rgb * edge(RB, c);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, R.y - gl_FragCoord.y), cs = vec2(C * .62, C);
  vec2 id = floor(p / cs), c = (id + .5) * cs; float h = hash(id);
  float lp = clamp(P * 1.8 - h * .4 - (1. - c.y / R.y) * .4, 0., 1.);
  float code = max(mix(KA, KB, lp), smoothstep(0., .3, lp) * smoothstep(1., .7, lp));
  float on = mix(KA, KB, smoothstep(.2, .8, P)), d = length(p - M), rad = L * on;
  float in_ = smoothstep(rad + 1., rad - 1., d) * step(.02, on);
  vec2 q = mix(p, M + (p - M) * (.8 + .2 * pow(d / max(rad, 1.), 3.)), in_);
  vec2 ca = (p - M) / max(rad, 1.) * in_ * pow(d / max(rad, 1.), 5.) * 5. * D;
  vec3 photo = vec3(pick(q + ca, lp).r, pick(q, lp).g, pick(q - ca, lp).b);
  vec3 s = (pick(c + cs * vec2(-.25), lp) + pick(c + cs * vec2(.25, -.25), lp) + pick(c + cs * vec2(-.25, .25), lp) + pick(c + cs * .25, lp)) * .25;
  float l = dot(s, vec3(.3, .59, .11)), tick = floor(T * 5. + h * 20.);
  float g = floor(clamp(pow(l, .56) * 1.16 + (hash(id + tick) - .5) * .14 * step(.02, l), 0., .999) * N);
  float ink = texture2D(G, vec2((g + fract(p.x / cs.x)) / N, fract(p.y / cs.y))).r;
  vec3 col = mix(photo, s * .2 + ink * (s * 2.1 + .07), code * (1. - in_));
  float y = p.y / R.y;
  col *= 1. - S * smoothstep(.36, .92, y) * (1. - in_ * .55);
  float a = atan(p.y - M.y, p.x - M.x), t = d - rad;
  float ring = smoothstep(1.6 * D, .6 * D, abs(t));
  float maj = step(.9, fract(a * 12. / 3.14159 + T * .02)), mnr = step(.8, fract(a * 60. / 3.14159 + T * .1));
  ring = max(ring, step(7. * D, t) * step(t, 13. * D) * mnr * .8); ring = max(ring, step(7. * D, t) * step(t, 20. * D) * maj * mnr);
  col = mix(col, vec3(.89, .13, .11), ring * step(.02, on) * on);
  gl_FragColor = vec4(col, 1.);
}`;
const prog = gl.createProgram();
for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, frag]]) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return fail(); }
  gl.attachShader(prog, s);
}
gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); gl.useProgram(prog);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
const u = Object.fromEntries('R M C T P KA KB L D S RA RB A B G'.split(' ').map(n => [n, gl.getUniformLocation(prog, n)]));
gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniform1i(u.G, 2);

function texture(img) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
// Characters from light to heavy
const chars = " .,:;-~=+/<>i(){}[]?*#&@".slice(0, 24).split('');
const sheet = document.createElement('canvas'), x = sheet.getContext('2d'); let glyphs;
function drawGlyphs(px) {
  const w = Math.ceil(px * .62), h = Math.ceil(px); sheet.width = w * 24; sheet.height = h;
  x.fillStyle = '#000'; x.fillRect(0, 0, sheet.width, h); x.fillStyle = '#fff';
  x.font = `700 ${px * .98}px ui-monospace,Menlo,Consolas,monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
  chars.forEach((c, i) => x.fillText(c, (i + .5) * w, h * .53));
  if (glyphs) gl.deleteTexture(glyphs); glyphs = texture(sheet);
}

const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const el = id => document.getElementById(id);
let W, H, dpr, cell;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, innerWidth < 760 ? 2 : 1.5);
  const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
  if (w === W && h === H) return; W = w; H = h; canvas.width = W; canvas.height = H; gl.viewport(0, 0, W, H);
  cell = Math.round((innerWidth < 760 ? 8 : 11) * dpr); drawGlyphs(cell);
}
const wide = () => W / H > 1;
const place = {
  camera: () => { const s = wide() ? Math.max(H * 1.06, W * .6) : W * 1.45; return [W - s * (wide() ? 1.07 : .98), wide() ? -s * .06 : 0, s, s]; },
  marathon: i => cover(i, .5, .3),
  concert: i => { if (!wide()) return cover(i, .9, .4); const w = W * .62, h = w * i.height / i.width; return [W - w, (H - h) * .62, w, h]; }
};
const cover = (i, ax, ay) => { const k = Math.max(W / i.width, H / i.height), w = i.width * k, h = i.height * k; return [(W - w) * ax, (H - h) * ay, w, h]; };

const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const names = ['camera', 'marathon', 'concert'];
Promise.all(names.map(n => load(TEX[n]))).then(imgs => {
  const tex = imgs.map(texture), scenes = [el('top'), el('news'), el('stage')], contact = el('contact'), tool = el('resume');
  let aim = null, mx = null, my, last = 0, moved = 0;
  addEventListener('pointermove', e => { aim = [e.clientX, e.clientY]; moved = performance.now(); }, { passive: true });
  addEventListener('pointerdown', e => { aim = [e.clientX, e.clientY]; moved = performance.now(); }, { passive: true });
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 15) return; last = now;
    resize();
    const vh = innerHeight, covered = tool.getBoundingClientRect().top <= 0 && contact.getBoundingClientRect().top >= vh;
    if (covered) return;
    let a = 0, b = 0, p = 0;
    if (tool.getBoundingClientRect().top > 0) {
      const n = 1 - Math.max(0, Math.min(1, scenes[1].getBoundingClientRect().top / vh)), s = 1 - Math.max(0, Math.min(1, scenes[2].getBoundingClientRect().top / vh));
      if (s > 0) { a = 1; b = 2; p = s; } else { a = 0; b = 1; p = n; }
    }
    const ra = place[names[a]](imgs[a]), rb = place[names[b]](imgs[b]), t = calm ? 0 : now / 1000, r = place.camera();
    // Rest on the face, then follow the pointer or finger
    let gx = r[0] + r[2] * (.76 + .05 * Math.sin(t * .5)), gy = r[1] + r[3] * (.5 + .035 * Math.cos(t * .7));
    if (aim && now - moved < 6000) { gx = aim[0] * dpr; gy = aim[1] * dpr; }
    if (mx === null) { mx = gx; my = gy; }
    const ease = calm ? 1 : .11; mx += (gx - mx) * ease; my += (gy - my) * ease;
    const open = calm ? 1 : Math.min(1, now / 1400), grow = 1 - (1 - open) ** 4;
    gl.uniform2f(u.R, W, H); gl.uniform2f(u.M, mx, my); gl.uniform1f(u.C, cell); gl.uniform1f(u.T, t); gl.uniform1f(u.P, p);
    gl.uniform1f(u.KA, a ? 0 : 1); gl.uniform1f(u.KB, b ? 0 : 1); gl.uniform1f(u.D, dpr); gl.uniform1f(u.S, .94);
    gl.uniform1f(u.L, Math.min(W, H) * (wide() ? .23 : .25) * (.2 + .8 * grow));
    gl.uniform4f(u.RA, ...ra); gl.uniform4f(u.RB, ...rb);
    [tex[a], tex[b], glyphs].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE3);
  }
  resize(); requestAnimationFrame(frame);
}).catch(e => { console.error(e); fail(); });
})();
