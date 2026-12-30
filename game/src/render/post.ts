import type { PostPass, PostState } from '../core/contracts';

const VERT = `#version 300 es
out vec2 u; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); u = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
/* One pass. Bloom reads the small mip levels of the uploaded frame, so it needs no extra buffers. The drain keeps the
   light and shade and throws the hues away: ink to ochre, with only the hottest light left as bone. */
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D T; uniform vec2 R; uniform vec4 A, B; in vec2 u; out vec4 o;
const vec3 L = vec3(.299, .587, .114);
vec3 hot(vec2 p, float l){ vec3 c = textureLod(T, p, l).rgb; float k = dot(c, L); return c * smoothstep(.62, 1.02, k + .18 * max(c.r - c.b, 0.)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  float drain = A.x, flash = A.y, inv = A.z, ab = A.w, vig = B.x, grain = B.y, bloom = B.z, t = B.w;
  vec2 q = u - .5; vec3 c = textureLod(T, u, 0.).rgb;
  if (ab > .002) { vec2 d = q * (.004 + dot(q, q) * .05) * ab; c.r = textureLod(T, u + d, 0.).r; c.b = textureLod(T, u - d, 0.).b; }
  if (bloom > .002) {
    vec2 s = 20. / R * (R.y / 1080.), w = s * 3.4; float l = log2(max(R.y, 2.) / 1080. * 16.); l = max(l, 1.);
    vec3 b = hot(u, l) * 2. + hot(u + s * vec2(1., .3), l) + hot(u + s * vec2(-.3, 1.), l) + hot(u - s * vec2(1., .3), l) + hot(u - s * vec2(-.3, 1.), l);
    b += hot(u + w * vec2(.9, -.5), l + 2.) + hot(u + w * vec2(.5, .9), l + 2.) + hot(u - w * vec2(.9, -.5), l + 2.) + hot(u - w * vec2(.5, .9), l + 2.);
    b *= .1 * bloom; c = c + b * (1.08 - c);
  }
  if (drain > .002) {
    float k = dot(c, vec3(.36, .5, .14)); k = pow(smoothstep(.03, 1.02, k), .82);
    vec3 d = mix(vec3(.075, .03, .045), vec3(.9, .55, .13), smoothstep(.0, .72, k)); d = mix(d, vec3(1., .93, .74), smoothstep(.70, 1., k)*.9);
    c = mix(c, d, drain);
  }
  float e = dot(q * vec2(1.05, 1.), q * vec2(1.05, 1.)); c = mix(c, c * vec3(.10, .05, .15), clamp(vig, 0., 1.) * smoothstep(.10, .56, e));
  c = mix(c, vec3(1., .985, .95), flash);
  c = mix(c, 1. - c, inv);
  if (grain > .002) { float f = floor(t * 24.); float n = hash(floor(gl_FragCoord.xy * (1080. / R.y) * .75) + f * vec2(17.3, 9.1)) - .5; float k = dot(c, L); c += n * grain * .16 * (.35 + 2.6 * k * (1. - k)); }
  o = vec4(c, 1.);
}`;

export function createPostPass(canvas: HTMLCanvasElement): PostPass {
  const none: PostPass = { ok: false, resize() {}, present() {} };
  let gl: WebGL2RenderingContext | null = null;
  try { gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); } catch { /* blocked */ }
  if (!gl) return none;
  const G = gl; let tex: WebGLTexture | null = null, uR: WebGLUniformLocation | null = null, uA: WebGLUniformLocation | null = null, uB: WebGLUniformLocation | null = null, tw = 0, th = 0, live = false;
  function build(): boolean {
    const sh = (type: number, src: string) => { const s = G.createShader(type)!; G.shaderSource(s, src); G.compileShader(s); if (!G.getShaderParameter(s, G.COMPILE_STATUS)) throw new Error(G.getShaderInfoLog(s) || 'shader'); return s; };
    try {
      const p = G.createProgram()!; G.attachShader(p, sh(G.VERTEX_SHADER, VERT)); G.attachShader(p, sh(G.FRAGMENT_SHADER, FRAG)); G.linkProgram(p);
      if (!G.getProgramParameter(p, G.LINK_STATUS)) throw new Error(G.getProgramInfoLog(p) || 'link');
      G.useProgram(p); uR = G.getUniformLocation(p, 'R'); uA = G.getUniformLocation(p, 'A'); uB = G.getUniformLocation(p, 'B');
      G.bindVertexArray(G.createVertexArray()); tex = G.createTexture(); G.bindTexture(G.TEXTURE_2D, tex);
      G.texParameteri(G.TEXTURE_2D, G.TEXTURE_WRAP_S, G.CLAMP_TO_EDGE); G.texParameteri(G.TEXTURE_2D, G.TEXTURE_WRAP_T, G.CLAMP_TO_EDGE);
      G.texParameteri(G.TEXTURE_2D, G.TEXTURE_MIN_FILTER, G.LINEAR_MIPMAP_NEAREST); G.texParameteri(G.TEXTURE_2D, G.TEXTURE_MAG_FILTER, G.LINEAR);
      G.pixelStorei(G.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); tw = th = 0; return live = true;     // premultiplied is how the canvas already stores it: no conversion
    } catch (e) { if (!G.isContextLost()) console.error('full-screen pass:', e); return live = false; }
  }
  if (!build()) return none;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); live = false; });
  canvas.addEventListener('webglcontextrestored', build);
  return {
    ok: true,
    resize(w, h) { if (canvas.width !== w) canvas.width = w; if (canvas.height !== h) canvas.height = h; },
    present(src, p: PostState) {
      if (!live) return;
      const w = src.width, h = src.height; if (!w || !h) return;
      if (w === tw && h === th) G.texSubImage2D(G.TEXTURE_2D, 0, 0, 0, G.RGBA, G.UNSIGNED_BYTE, src);
      else { G.texImage2D(G.TEXTURE_2D, 0, G.RGBA, G.RGBA, G.UNSIGNED_BYTE, src); tw = w; th = h; G.generateMipmap(G.TEXTURE_2D); }
      if (p.bloom > .002) G.generateMipmap(G.TEXTURE_2D);
      G.viewport(0, 0, canvas.width, canvas.height); G.uniform2f(uR, canvas.width, canvas.height);
      G.uniform4f(uA, p.drain, p.flash, p.invert, p.aberration); G.uniform4f(uB, p.vignette, p.grain, p.bloom, p.time % 600);
      G.drawArrays(G.TRIANGLES, 0, 3);
    },
  };
}
