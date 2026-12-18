import { FIGHTER_SPRITE_SPECS, getFighterNamedPose, PoseName } from './spriteAtlas';
import { drawLivingStageBack, drawLivingStageFront } from './stageLife';
import { ActiveProjectile, FighterRuntime, Particle, StageDefinition } from './types';

const LOGICAL_W = 1280;
const LOGICAL_H = 720;
const STAGE_W = 1680;

interface ShaderProgram {
  program: WebGLProgram;
  attribs: Record<string, number>;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

interface TextureEntry {
  tex: WebGLTexture;
  w: number;
  h: number;
}

const QUAD_VERTS = new Float32Array([
  // x, y, u, v
  0, 0, 0, 0,
  1, 0, 1, 0,
  0, 1, 0, 1,
  0, 1, 0, 1,
  1, 0, 1, 0,
  1, 1, 1, 1,
]);

const SPRITE_VERT = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform mat3 u_matrix;
uniform vec2 u_resolution;
uniform vec4 u_uvRect;
varying vec2 v_uv;

void main() {
  vec2 world = (u_matrix * vec3(a_pos, 1.0)).xy;
  vec2 clip = (world / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = mix(u_uvRect.xy, u_uvRect.zw, a_uv);
}
`;

const SPRITE_FRAG = `
precision mediump float;
uniform sampler2D u_tex;
uniform vec4 u_tint;
uniform vec3 u_flashColor;
uniform float u_flash;
uniform float u_alpha;
uniform float u_rimGlow;
uniform vec3 u_rimColor;
varying vec2 v_uv;

void main() {
  vec4 c = texture2D(u_tex, v_uv);
  float a = c.a * u_alpha;
  if (a < 0.01) discard;
  vec3 rgb = c.rgb * u_tint.rgb;
  // Optional rim tint during MAX mode / supers
  rgb = mix(rgb, rgb + u_rimColor * 0.45, u_rimGlow * (1.0 - max(rgb.r, max(rgb.g, rgb.b)) * 0.35));
  // GPU hit-flash (white impact / cyan block)
  rgb = mix(rgb, u_flashColor, u_flash);
  gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(a, 0.0, 1.0));
}
`;

const SHAPE_VERT = `
attribute vec2 a_pos;
attribute vec2 a_uv;
uniform mat3 u_matrix;
uniform vec2 u_resolution;
varying vec2 v_uv;

void main() {
  vec2 world = (u_matrix * vec3(a_pos, 1.0)).xy;
  vec2 clip = (world / u_resolution) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const SHAPE_FRAG = `
precision mediump float;
uniform vec4 u_color;
uniform vec4 u_color2;
uniform int u_mode;
// 0=solid rect, 1=radial soft glow, 2=ring, 3=ellipse shadow, 4=arc shield,
// 5=slash crescent, 6=diamond/dagger, 7=arcane magic circle, 8=starburst flare,
// 9=energy pillar, 10=crackling lightning bolt, 11=cosmic vortex mandala
varying vec2 v_uv;

float invSmooth(float lo, float hi, float x) {
  return 1.0 - smoothstep(lo, hi, x);
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = length(p);
  if (u_mode == 0) {
    gl_FragColor = vec4(clamp(u_color.rgb, 0.0, 1.0), clamp(u_color.a, 0.0, 1.0));
  } else if (u_mode == 1) {
    if (r >= 1.0) discard;
    float g = clamp(1.0 - r, 0.0, 1.0);
    float core = g * g;
    float halo = g * (0.7 + 0.3 * g);
    float outA = u_color.a * halo;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, core);
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 2) {
    if (r >= 1.05) discard;
    float ring = invSmooth(0.015, 0.14, abs(r - 0.84));
    float inner = invSmooth(0.01, 0.09, abs(r - 0.60)) * 0.72;
    float outer = invSmooth(0.01, 0.07, abs(r - 0.96)) * 0.55;
    float outA = u_color.a * max(ring, max(inner, outer));
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, clamp(inner + ring * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 3) {
    if (r >= 1.0) discard;
    float s = invSmooth(0.25, 1.0, r);
    float outA = u_color.a * s;
    if (outA < 0.004) discard;
    gl_FragColor = vec4(clamp(u_color.rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 4) {
    if (r >= 1.0) discard;
    float arc = invSmooth(0.015, 0.14, abs(r - 0.78)) * smoothstep(-0.35, 0.2, p.x);
    float outA = u_color.a * arc;
    if (outA < 0.004) discard;
    gl_FragColor = vec4(clamp(u_color.rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 5) {
    if (r >= 1.0) discard;
    float d1 = length(p - vec2(-0.18, 0.0));
    float mask = invSmooth(0.68, 0.98, r) * smoothstep(0.32, 0.66, d1) * smoothstep(-0.42, 0.14, p.x);
    float outA = u_color.a * mask;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, smoothstep(0.45, 0.88, r));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 6) {
    float d = abs(p.x) * 0.58 + abs(p.y) * 1.8;
    float m = invSmooth(0.70, 1.0, d);
    float outA = u_color.a * m;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color2.rgb, u_color.rgb, smoothstep(0.08, 0.75, abs(p.y)));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 7) {
    if (r >= 1.0) discard;
    float a = atan(p.y, p.x);
    float outerRing = invSmooth(0.012, 0.06, abs(r - 0.92));
    float midRing = invSmooth(0.01, 0.05, abs(r - 0.68));
    float innerRing = invSmooth(0.01, 0.045, abs(r - 0.38));
    float star8 = invSmooth(0.01, 0.05, abs(r - (0.60 + 0.30 * cos(a * 8.0))));
    float hex = invSmooth(0.01, 0.04, abs(r - (0.50 + 0.14 * cos(a * 6.0 + 0.52))));
    float runes = invSmooth(0.01, 0.04, abs(r - 0.80)) * smoothstep(0.05, 0.82, cos(a * 16.0));
    float g = clamp(1.0 - r, 0.0, 1.0);
    float glow = g * g * 0.55;
    float sig = max(max(outerRing, midRing), max(innerRing, max(max(star8, hex * 0.85), runes)));
    float total = clamp(sig + glow, 0.0, 1.0);
    float outA = u_color.a * total;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, clamp(sig * 0.85 + glow * 0.5, 0.0, 1.0));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 8) {
    if (r >= 1.0) discard;
    float ax = abs(p.x);
    float ay = abs(p.y);
    float edgeFade = invSmooth(0.76, 1.0, r);
    float rays = max(exp(-ay * 8.5) * clamp(1.0 - ax, 0.0, 1.0), exp(-ax * 8.5) * clamp(1.0 - ay, 0.0, 1.0));
    float diag = max(exp(-abs(p.x - p.y) * 11.0), exp(-abs(p.x + p.y) * 11.0)) * clamp(1.0 - r, 0.0, 1.0) * 0.78;
    float c = clamp(1.0 - r * 1.25, 0.0, 1.0);
    float core = c * c;
    float g = clamp(1.0 - r, 0.0, 1.0);
    float halo = g * g * 0.38;
    float v = clamp(rays + diag + core + halo, 0.0, 1.0) * edgeFade;
    float outA = u_color.a * v;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, clamp(core + rays * 0.5 + diag * 0.3, 0.0, 1.0));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 9) {
    float width = clamp(1.0 - abs(p.x), 0.0, 1.0);
    float wave = sin(p.y * 14.0) * 0.14 + sin(p.y * 29.0) * 0.06 + 0.85;
    float body = smoothstep(0.0, 0.52, width * wave);
    float core = smoothstep(0.42, 0.90, width);
    float vFade = invSmooth(0.72, 1.0, abs(p.y));
    float bands = 0.82 + 0.18 * sin(p.y * 22.0 + p.x * 6.0);
    float outA = u_color.a * body * vFade * bands;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, core);
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else if (u_mode == 10) {
    float zig = sin(p.y * 15.0) * 0.22 + sin(p.y * 37.0) * 0.11 + cos(p.y * 61.0) * 0.05;
    float d = abs(p.x - zig);
    float bolt = invSmooth(0.015, 0.28, d);
    float core = invSmooth(0.008, 0.11, d);
    float fade = invSmooth(0.78, 1.0, abs(p.y));
    float outA = u_color.a * bolt * fade;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, core);
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  } else {
    if (r >= 1.0) discard;
    float a = atan(p.y, p.x);
    float spiral = sin(a * 6.0 + r * 14.0) * 0.5 + 0.5;
    float lotus = invSmooth(0.01, 0.08, abs(r - (0.55 + 0.34 * abs(sin(a * 6.0)))));
    float outer = invSmooth(0.01, 0.06, abs(r - 0.92));
    float arm = (spiral * spiral) * invSmooth(0.08, 1.0, r);
    float c = clamp(1.0 - r * 1.6, 0.0, 1.0);
    float core = c * c;
    float total = clamp(arm * 0.72 + lotus + outer * 0.9 + core * 0.9, 0.0, 1.0);
    float outA = u_color.a * total;
    if (outA < 0.004) discard;
    vec3 rgb = mix(u_color.rgb, u_color2.rgb, clamp(lotus + core + arm * 0.35, 0.0, 1.0));
    gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), clamp(outA, 0.0, 1.0));
  }
}
`;

const POST_VERT = `
attribute vec2 a_pos;
attribute vec2 a_uv;
varying vec2 v_uv;
void main() {
  gl_Position = vec4(a_pos * 2.0 - 1.0, 0.0, 1.0);
  v_uv = a_uv;
}
`;

const POST_FRAG = `
precision mediump float;
uniform sampler2D u_scene;
uniform float u_chroma;
uniform float u_flash;
uniform float u_vignette;
uniform float u_contrast;
uniform float u_time;
uniform float u_dim;
varying vec2 v_uv;

void main() {
  vec2 uv = v_uv;
  vec2 dir = uv - 0.5;
  float dist = length(dir);

  // Chromatic aberration burst on Super Flash, KO, Guard Crush & heavy hits
  vec2 shift = dir * u_chroma * (0.4 + dist * 1.6);
  float r = texture2D(u_scene, clamp(uv + shift, 0.0, 1.0)).r;
  float g = texture2D(u_scene, uv).g;
  float b = texture2D(u_scene, clamp(uv - shift, 0.0, 1.0)).b;
  vec3 col = vec3(r, g, b);

  // Slight Neo-Geo arcade contrast & warmth grade
  col = (col - 0.5) * u_contrast + 0.5;
  col *= u_dim;

  // Impact white/gold screen flash
  col = mix(col, vec3(1.0, 0.96, 0.85), clamp(u_flash, 0.0, 0.65));

  // Cinematic arena vignette
  float vig = 1.0 - smoothstep(0.36, 0.95, dist);
  col *= mix(1.0 - u_vignette, 1.0, vig);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('WebGL shader create failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error(`WebGL shader error: ${info}`);
  }
  return s;
}

function linkProgram(
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string,
  attribNames: string[],
  uniformNames: string[],
): ShaderProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const p = gl.createProgram();
  if (!p) throw new Error('WebGL program create failed');
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error(`WebGL link error: ${info}`);
  }
  const attribs: Record<string, number> = {};
  for (const name of attribNames) attribs[name] = gl.getAttribLocation(p, name);
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  for (const name of uniformNames) uniforms[name] = gl.getUniformLocation(p, name);
  return { program: p, attribs, uniforms };
}

function hexToRgba(hex: string, alpha = 1): [number, number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return [r, g, b, alpha];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (!Number.isFinite(num)) return [1, 1, 1, alpha];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255, alpha];
}

// Column-major 3x3 matrix multiply for WebGL
function mat3Mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(9);
  const a00 = a[0], a01 = a[1], a02 = a[2];
  const a10 = a[3], a11 = a[4], a12 = a[5];
  const a20 = a[6], a21 = a[7], a22 = a[8];
  const b00 = b[0], b01 = b[1], b02 = b[2];
  const b10 = b[3], b11 = b[4], b12 = b[5];
  const b20 = b[6], b21 = b[7], b22 = b[8];
  o[0] = b00 * a00 + b01 * a10 + b02 * a20;
  o[1] = b00 * a01 + b01 * a11 + b02 * a21;
  o[2] = b00 * a02 + b01 * a12 + b02 * a22;
  o[3] = b10 * a00 + b11 * a10 + b12 * a20;
  o[4] = b10 * a01 + b11 * a11 + b12 * a21;
  o[5] = b10 * a02 + b11 * a12 + b12 * a22;
  o[6] = b20 * a00 + b21 * a10 + b22 * a20;
  o[7] = b20 * a01 + b21 * a11 + b22 * a21;
  o[8] = b20 * a02 + b21 * a12 + b22 * a22;
  return o;
}

function makeTransform(
  x: number,
  y: number,
  w: number,
  h: number,
  rot = 0,
  pivotX = 0,
  pivotY = 0,
  scaleX = 1,
  scaleY = 1,
): Float32Array {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  // Translate to (x,y), scale, rotate around pivot, then scale unit quad to (w,h)
  const mT = new Float32Array([1, 0, 0, 0, 1, 0, x, y, 1]);
  const mS = new Float32Array([scaleX, 0, 0, 0, scaleY, 0, 0, 0, 1]);
  const mR = new Float32Array([c, s, 0, -s, c, 0, 0, 0, 1]);
  const mP = new Float32Array([w, 0, 0, 0, h, 0, pivotX, pivotY, 1]);
  return mat3Mul(mat3Mul(mat3Mul(mT, mS), mR), mP);
}

function choosePoseName(f: FighterRuntime, time: number): PoseName {
  const m = f.currentMove;
  const sf = f.stateFrame;

  switch (f.state) {
    case 'IDLE':
    case 'INTRO':
      return 'idle';
    case 'WALK_F':
    case 'WALK_B':
      return Math.floor(time / 9) % 2 === 0 ? 'idle' : f.state === 'WALK_F' ? 'runB' : 'block';
    case 'RUN':
      return Math.floor(time / 5) % 2 === 0 ? 'runA' : 'runB';
    case 'BACKSTEP':
      return 'hitstun';
    case 'CROUCH':
    case 'JUMP_START':
      return 'crouch';
    case 'JUMP':
      return f.vy < 0 ? 'uppercut' : 'kick';
    case 'BLOCK':
      return 'block';
    case 'GUARD_CRUSH':
    case 'HITSTUN':
    case 'THROWN':
      return 'hitstun';
    case 'KNOCKDOWN':
    case 'KO':
      return 'ko';
    case 'WAKEUP':
      return sf < 6 ? 'ko' : 'crouch';
    case 'ROLL_F':
    case 'ROLL_B':
      return 'crouch';
    case 'MAX_ACTIVATE':
    case 'VICTORY':
      return 'special';
    case 'THROW_START':
      return sf < 4 ? 'punch' : 'special';
    case 'ATTACK': {
      if (!m) return 'punch';
      const inStartup = sf < m.startup;
      const inRecovery = sf >= m.startup + m.active;
      const p = m.pose;

      if (inStartup && m.startup >= 6) {
        if (m.crouchOnly || p === 'cr_hk' || p === 'cr_lk' || p === 'cr_lp' || p === 'cr_hp' || p === 'uppercut') {
          return 'crouch';
        }
        return 'idle';
      }

      if (p === 'lp' || p === 'hp' || p === 'dash_punch' || p === 'shoulder' || p === 'cd' || p === 'cmd_overhead' || p === 'cmd_strike') {
        return inRecovery && sf > m.startup + m.active + 6 ? 'idle' : 'punch';
      }
      if (p === 'cr_lp' || p === 'cr_lk' || p === 'cr_hk' || p === 'slide') {
        return inRecovery && sf > m.startup + m.active + 5 ? 'crouch' : 'sweep';
      }
      if (p === 'cr_hp' || p === 'uppercut') {
        return inRecovery && sf > m.startup + m.active + 8 ? 'kick' : 'uppercut';
      }
      if (p === 'lk' || p === 'hk' || p === 'rush_kick' || p === 'air_lk' || p === 'air_hk' || p === 'air_lp' || p === 'air_hp') {
        return inRecovery && sf > m.startup + m.active + 6 ? 'idle' : 'kick';
      }
      if (p === 'rekka_1') return 'punch';
      if (p === 'rekka_2') return 'kick';
      if (p === 'rekka_3') return 'uppercut';
      if (p === 'counter') return 'block';
      if (p === 'fireball' || p === 'super_flame' || p === 'sdm_dragon' || p === 'stomp' || p === 'neo_max') {
        return 'special';
      }
      return 'punch';
    }
    default:
      return 'idle';
  }
}

export interface WebGLRenderState {
  stage: StageDefinition;
  stageImg: HTMLImageElement | null;
  fighters: [FighterRuntime, FighterRuntime];
  projectiles: ActiveProjectile[];
  particles: Particle[];
  weatherParticles: { x: number; y: number; vx: number; vy: number; s: number; a: number; c: string }[];
  camX: number;
  camZoom: number;
  screenShake: number;
  frame: number;
  showHitboxes: boolean;
  superFlashFrames: number;
  superFlashOwner: 0 | 1;
  superFlashIsSdm: boolean;
  superFlashMoveName: string;
  superFlashPortraitCanvas: HTMLCanvasElement;
  chromaStrength: number;
  screenFlash: number;
  isKoSlow: boolean;
}

export class WebGLFightRenderer {
  private gl: WebGLRenderingContext;
  private quadBuf: WebGLBuffer;
  private spriteProg: ShaderProgram;
  private shapeProg: ShaderProgram;
  private postProg: ShaderProgram;

  private fbo: WebGLFramebuffer;
  private fboTex: WebGLTexture;

  private stageTex: TextureEntry | null = null;
  private stageTexSrc: string | null = null;
  private canvasTexCache = new WeakMap<HTMLCanvasElement, TextureEntry>();
  private portraitTex: WebGLTexture;
  private overlayCanvas: HTMLCanvasElement;
  private overlayCtx: CanvasRenderingContext2D;
  private overlayTex: WebGLTexture;
  private destroyed = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl =
      (canvas.getContext('webgl', {
        alpha: false,
        antialias: true,
        premultipliedAlpha: false,
        powerPreference: 'high-performance',
      }) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);

    if (!gl) {
      throw new Error('WebGL unavailable');
    }
    this.gl = gl;

    const quadBuf = gl.createBuffer();
    if (!quadBuf) throw new Error('WebGL buffer failed');
    this.quadBuf = quadBuf;
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, QUAD_VERTS, gl.STATIC_DRAW);

    this.spriteProg = linkProgram(
      gl,
      SPRITE_VERT,
      SPRITE_FRAG,
      ['a_pos', 'a_uv'],
      ['u_matrix', 'u_resolution', 'u_uvRect', 'u_tex', 'u_tint', 'u_flashColor', 'u_flash', 'u_alpha', 'u_rimGlow', 'u_rimColor'],
    );
    this.shapeProg = linkProgram(
      gl,
      SHAPE_VERT,
      SHAPE_FRAG,
      ['a_pos', 'a_uv'],
      ['u_matrix', 'u_resolution', 'u_color', 'u_color2', 'u_mode'],
    );
    this.postProg = linkProgram(
      gl,
      POST_VERT,
      POST_FRAG,
      ['a_pos', 'a_uv'],
      ['u_scene', 'u_chroma', 'u_flash', 'u_vignette', 'u_contrast', 'u_time', 'u_dim'],
    );

    // Offscreen framebuffer for GPU post-processing
    const fbo = gl.createFramebuffer();
    const fboTex = gl.createTexture();
    if (!fbo || !fboTex) throw new Error('WebGL FBO failed');
    this.fbo = fbo;
    this.fboTex = fboTex;
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LOGICAL_W, LOGICAL_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.setLinearClamp();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // Reusable dynamic portrait texture (Super Flash)
    const pTex = gl.createTexture();
    if (!pTex) throw new Error('WebGL portrait tex failed');
    this.portraitTex = pTex;
    gl.bindTexture(gl.TEXTURE_2D, pTex);
    this.setLinearClamp();

    // Dynamic screen-space text/cut-in overlay uploaded to GPU
    this.overlayCanvas = document.createElement('canvas');
    this.overlayCanvas.width = LOGICAL_W;
    this.overlayCanvas.height = LOGICAL_H;
    this.overlayCtx = this.overlayCanvas.getContext('2d')!;
    const oTex = gl.createTexture();
    if (!oTex) throw new Error('WebGL overlay tex failed');
    this.overlayTex = oTex;
    gl.bindTexture(gl.TEXTURE_2D, oTex);
    this.setLinearClamp();
  }

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    const gl = this.gl;
    if (this.stageTex) gl.deleteTexture(this.stageTex.tex);
    gl.deleteTexture(this.fboTex);
    gl.deleteTexture(this.portraitTex);
    gl.deleteTexture(this.overlayTex);
    gl.deleteFramebuffer(this.fbo);
    gl.deleteBuffer(this.quadBuf);
    gl.deleteProgram(this.spriteProg.program);
    gl.deleteProgram(this.shapeProg.program);
    gl.deleteProgram(this.postProg.program);
  }

  private setLinearClamp() {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private bindQuad(prog: ShaderProgram) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.enableVertexAttribArray(prog.attribs.a_pos);
    gl.vertexAttribPointer(prog.attribs.a_pos, 2, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(prog.attribs.a_uv);
    gl.vertexAttribPointer(prog.attribs.a_uv, 2, gl.FLOAT, false, 16, 8);
  }

  private getCanvasTexture(canvas: HTMLCanvasElement, pixelCrisp = false): TextureEntry {
    const cached = this.canvasTexCache.get(canvas);
    if (cached) return cached;
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pixelCrisp ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, pixelCrisp ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const entry = { tex, w: canvas.width, h: canvas.height };
    this.canvasTexCache.set(canvas, entry);
    return entry;
  }

  private ensureStageTexture(stageImg: HTMLImageElement | null, src: string) {
    if (!stageImg || !stageImg.complete || stageImg.naturalWidth === 0) return;
    if (this.stageTex && this.stageTexSrc === src) return;
    const gl = this.gl;
    if (this.stageTex) gl.deleteTexture(this.stageTex.tex);
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stageImg);
    this.setLinearClamp();
    this.stageTex = { tex, w: stageImg.naturalWidth, h: stageImg.naturalHeight };
    this.stageTexSrc = src;
  }

  private drawShape(
    camMat: Float32Array,
    localMat: Float32Array,
    mode: number,
    color: [number, number, number, number],
    color2: [number, number, number, number] = color,
    additive = false,
  ) {
    const gl = this.gl;
    gl.useProgram(this.shapeProg.program);
    this.bindQuad(this.shapeProg);
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.uniformMatrix3fv(this.shapeProg.uniforms.u_matrix, false, mat3Mul(camMat, localMat));
    gl.uniform2f(this.shapeProg.uniforms.u_resolution, LOGICAL_W, LOGICAL_H);
    gl.uniform4fv(this.shapeProg.uniforms.u_color, color);
    gl.uniform4fv(this.shapeProg.uniforms.u_color2, color2);
    gl.uniform1i(this.shapeProg.uniforms.u_mode, mode);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  private drawSprite(
    camMat: Float32Array,
    localMat: Float32Array,
    tex: WebGLTexture,
    alpha = 1,
    tint: [number, number, number, number] = [1, 1, 1, 1],
    flash = 0,
    flashColor: [number, number, number] = [1, 1, 1],
    rimGlow = 0,
    rimColor: [number, number, number] = [1, 0.85, 0.3],
    additive = false,
  ) {
    const gl = this.gl;
    gl.useProgram(this.spriteProg.program);
    this.bindQuad(this.spriteProg);
    gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.spriteProg.uniforms.u_tex, 0);
    gl.uniformMatrix3fv(this.spriteProg.uniforms.u_matrix, false, mat3Mul(camMat, localMat));
    gl.uniform2f(this.spriteProg.uniforms.u_resolution, LOGICAL_W, LOGICAL_H);
    gl.uniform4f(this.spriteProg.uniforms.u_uvRect, 0, 0, 1, 1);
    gl.uniform4fv(this.spriteProg.uniforms.u_tint, tint);
    gl.uniform3fv(this.spriteProg.uniforms.u_flashColor, flashColor);
    gl.uniform1f(this.spriteProg.uniforms.u_flash, flash);
    gl.uniform1f(this.spriteProg.uniforms.u_alpha, alpha);
    gl.uniform1f(this.spriteProg.uniforms.u_rimGlow, rimGlow);
    gl.uniform3fv(this.spriteProg.uniforms.u_rimColor, rimColor);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  private drawFighterWebGL(
    camMat: Float32Array,
    f: FighterRuntime,
    floorY: number,
    time: number,
    showHitboxes: boolean,
  ) {
    const spec = FIGHTER_SPRITE_SPECS[f.def.id];
    const poseName = choosePoseName(f, time);
    const result = getFighterNamedPose(f.def.id, poseName);

    const drawX = f.x + f.shakeOffset;
    const drawY = floorY + f.y;
    const targetH = 228 * spec.heightScale;

    // Ground contact shadow (GPU soft ellipse)
    const airRatio = Math.max(0.24, 1 - Math.abs(f.y) / 360);
    const sw = (poseName === 'ko' ? 196 : 132) * airRatio;
    const sh = 26 * airRatio;
    this.drawShape(
      camMat,
      makeTransform(f.x - sw / 2, floorY + 6 - sh / 2, sw, sh),
      3,
      [0, 0, 0, 0.58],
    );

    // Permanent intimidating Boss aura for Sub-Boss (OMEGA) & Final Boss (KRONOS)
    if (f.bossTier) {
      const isFinal = f.bossTier === 'FINAL_BOSS';
      const bp = 0.88 + 0.16 * Math.sin(time * (isFinal ? 0.28 : 0.21));
      const bRad = (isFinal ? 132 : 112) * bp;
      const cMain: [number, number, number, number] = isFinal
        ? [1.0, 0.72, 0.12, 0.56]
        : [0.82, 0.22, 0.96, 0.50];
      const cEdge: [number, number, number, number] = isFinal
        ? [1.0, 0.22, 0.18, 0.82]
        : [1.0, 0.28, 0.52, 0.76];
      this.drawShape(camMat, makeTransform(drawX, floorY + 2, bRad * 2.1, bRad * 0.58, 0, -bRad * 1.05, -bRad * 0.29), 7, cMain, cEdge, true);
      this.drawShape(camMat, makeTransform(drawX - bRad * 0.78, drawY - 220 * bp, bRad * 1.56, 235 * bp), 9, cMain, cEdge, true);
    }

    // MAX Mode: FULL-SPECTRUM GOLDEN AURA, TWIN FLOOR MANDALAS, 4 ORBITING STARBURSTS & LIGHTNING!
    if (f.maxModeTimer > 0 || f.state === 'MAX_ACTIVATE') {
      const pulse = 1 + Math.sin(time * 0.44) * 0.2;
      const rad = targetH * 1.15 * pulse;
      this.drawShape(camMat, makeTransform(drawX, floorY + 2, rad * 2.5, rad * 0.72, 0, -rad * 1.25, -rad * 0.36), 11, [1.0, 0.55, 0.08, 0.82], [1.0, 0.98, 0.72, 1.0], true);
      this.drawShape(camMat, makeTransform(drawX, floorY + 2, rad * 2.0, rad * 0.55, 0, -rad, -rad * 0.27), 7, [1.0, 0.88, 0.22, 0.85], [1.0, 1.0, 1.0, 1.0], true);
      this.drawShape(camMat, makeTransform(drawX - rad * 1.1, drawY - targetH * 0.55 - rad * 1.1, rad * 2.2, rad * 2.2), 1, [1.0, 0.58, 0.08, 0.72], [1.0, 0.96, 0.65, 1.0], true);
      // Rising aura pillar
      this.drawShape(camMat, makeTransform(drawX - 88, drawY - 420, 176, 460), 9, [1.0, 0.72, 0.12, 0.42], [1.0, 1.0, 0.88, 1.0], true);
      // 4 orbiting elemental starbursts
      for (let i = 0; i < 4; i++) {
        const orbitA = time * 0.16 + i * (Math.PI * 0.5);
        const ox = drawX + Math.cos(orbitA) * 98;
        const oy = drawY - targetH * 0.52 + Math.sin(orbitA) * 76;
        this.drawShape(camMat, makeTransform(ox, oy, 88, 88, time * 0.24 + i, -44, -44), 8, [1.0, 0.85, 0.22, 0.95], [1, 1, 1, 1], true);
      }
      // Crackling golden lightning bolts
      if (Math.floor(time / 2) % 2 === 0) {
        const lx = drawX + Math.sin(time * 0.9) * 65;
        this.drawShape(camMat, makeTransform(lx, drawY - targetH * 0.6, 56, 360, Math.sin(time * 0.5) * 0.25, -28, -180), 10, [1.0, 0.85, 0.2, 0.9], [1, 1, 1, 1], true);
      }
    }

    // Special & Rekka arcane floor sigil + energy aura
    if (f.state === 'ATTACK' && f.currentMove && f.currentMove.type === 'SPECIAL') {
      const mCol = hexToRgba(f.currentMove.effectColor, 0.88);
      const sRad = 155 + Math.sin(time * 0.5) * 20;
      this.drawShape(camMat, makeTransform(drawX, floorY + 2, sRad * 2.1, sRad * 0.58, 0, -sRad * 1.05, -sRad * 0.29), 7, mCol, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(drawX, drawY - targetH * 0.5, sRad * 1.5, sRad * 1.5, time * 0.14, -sRad * 0.75, -sRad * 0.75), 11, [mCol[0], mCol[1], mCol[2], 0.42], [1, 1, 1, 1], true);
    }

    // APOCALYPTIC Cosmic Vortex Mandala, Multi-Pillar Eruption & Lightning Storm during DM / SDM / NEO MAX!
    if (
      f.state === 'ATTACK' &&
      f.currentMove &&
      (f.currentMove.type === 'SUPER_DM' || f.currentMove.type === 'SUPER_SDM' || f.currentMove.type === 'SUPER_NEO')
    ) {
      const m = f.currentMove;
      const isNeo = m.type === 'SUPER_NEO';
      const isSdm = m.type === 'SUPER_SDM';
      const mCol = hexToRgba(m.effectColor, 1.0);
      const secCol: [number, number, number, number] = isNeo ? [1.0, 0.95, 0.45, 1.0] : isSdm ? [1.0, 0.5, 0.12, 1.0] : [0.35, 0.85, 1.0, 1.0];
      const cy = drawY - targetH * 0.52;

      // 1. Massive full-arena Cosmic Vortex Mandala!
      const vRad = isNeo ? 580 : isSdm ? 460 : 340;
      this.drawShape(camMat, makeTransform(drawX, cy, vRad * 2, vRad * 2, time * (isNeo ? 0.12 : 0.08), -vRad, -vRad), 11, [mCol[0], mCol[1], mCol[2], isNeo ? 0.95 : 0.78], [1, 1, 1, 1], true);
      // 2. Counter-rotating Sacred Rune Sigil!
      const sRad = isNeo ? 410 : isSdm ? 320 : 240;
      this.drawShape(camMat, makeTransform(drawX, cy, sRad * 2, sRad * 2, -time * (isNeo ? 0.16 : 0.11), -sRad, -sRad), 7, secCol, [1, 1, 1, 1], true);
      // 3. Giant double ground magic circles
      this.drawShape(camMat, makeTransform(drawX, floorY + 4, vRad * 1.9, vRad * 0.46, 0, -vRad * 0.95, -vRad * 0.23), 7, mCol, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(drawX, floorY + 4, sRad * 1.6, sRad * 0.38, 0, -sRad * 0.8, -sRad * 0.19), 11, secCol, [1, 1, 1, 1], true);

      // 4. Multiple Erupting Plasma Pillars!
      const pillarCount = isNeo ? 5 : isSdm ? 3 : 2;
      for (let i = 0; i < pillarCount; i++) {
        const offset = (i - (pillarCount - 1) / 2) * (isNeo ? 190 : 210);
        const px = drawX + offset;
        const pW = isNeo ? 210 - Math.abs(i - 2) * 28 : 145;
        const pH = isNeo ? 900 : 720;
        const pulseP = 0.85 + Math.sin(time * 0.6 + i * 1.4) * 0.25;
        this.drawShape(camMat, makeTransform(px - (pW * pulseP) / 2, floorY - pH + 35, pW * pulseP, pH), 9, [i % 2 === 0 ? mCol[0] : secCol[0], i % 2 === 0 ? mCol[1] : secCol[1], i % 2 === 0 ? mCol[2] : secCol[2], isNeo ? 0.92 : 0.72], [1, 1, 1, 1], true);
      }

      // 5. Storm of Crackling Arcane Lightning Bolts!
      const boltCount = isNeo ? 7 : isSdm ? 5 : 3;
      for (let i = 0; i < boltCount; i++) {
        const phase = time * 0.7 + i * 2.1;
        const bx = drawX + Math.sin(phase) * (isNeo ? 390 : 260);
        const bang = Math.cos(phase * 1.3) * 0.38;
        this.drawShape(camMat, makeTransform(bx, drawY - 220, isNeo ? 96 : 68, 680, bang, -48, -340), 10, i % 2 === 0 ? mCol : secCol, [1, 1, 1, 1], true);
      }
    }

    if (result) {
      const sprite = result.pose;
      const texEntry = this.getCanvasTexture(sprite.canvas, false);
      const scale = targetH / Math.max(85, sprite.refH);
      const dw = sprite.w * scale;
      const dh = sprite.h * scale;

      let sx = 1;
      let sy = 1;
      let rot = 0;
      let offsetY = 0;

      if (f.state === 'IDLE' || f.state === 'INTRO') {
        const b = Math.sin(time * 0.15 + f.playerIndex * 1.7);
        sy = 1 + b * 0.014;
        sx = 1 - b * 0.01;
      } else if (f.state === 'WALK_F' || f.state === 'WALK_B') {
        offsetY = Math.abs(Math.sin(time * 0.28)) * -5;
      } else if (f.state === 'RUN') {
        offsetY = Math.abs(Math.sin(time * 0.48)) * -7;
      } else if (f.state === 'ROLL_F' || f.state === 'ROLL_B') {
        const dir = f.state === 'ROLL_F' ? 1 : -1;
        rot = dir * f.stateFrame * 0.46;
        sy = 0.88;
      } else if (result.isFallbackKo) {
        rot = -Math.PI * 0.48;
        offsetY = -24;
      }

      const buildSpriteMat = (tx: number, ty: number) => {
        if (f.state === 'ROLL_F' || f.state === 'ROLL_B') {
          const m1 = new Float32Array([1, 0, 0, 0, 1, 0, tx, ty - dh * 0.45, 1]);
          const m2 = makeTransform(0, 0, dw, dh, rot, -dw / 2, -dh * 0.55, f.facing * sx, sy);
          return mat3Mul(m1, m2);
        }
        return makeTransform(tx, ty, dw, dh, rot, -dw / 2, -dh, f.facing * sx, sy);
      };

      const rimColor = hexToRgba(spec.tint ?? (f.def.id === 'omega' ? '#eab308' : f.def.palette.aura));
      const rimGlow = f.maxModeTimer > 0 ? 0.65 : spec.tint || f.def.id === 'omega' ? 0.28 : 0.0;

      // Crisp GPU afterimage ghost trails
      const hasTrail =
        f.state === 'RUN' ||
        f.state === 'ROLL_F' ||
        f.state === 'ROLL_B' ||
        (f.state === 'ATTACK' &&
          f.currentMove &&
          (f.currentMove.type === 'SUPER_DM' ||
            f.currentMove.type === 'SUPER_SDM' ||
            f.currentMove.type === 'SUPER_NEO' ||
            f.currentMove.type === 'SPECIAL'));

      if (hasTrail) {
        const trailTint: [number, number, number, number] =
          f.currentMove?.type === 'SUPER_NEO'
            ? [1.0, 0.92, 0.4, 1]
            : f.currentMove?.type === 'SUPER_SDM'
              ? [1.0, 0.72, 0.25, 1]
              : [rimColor[0], rimColor[1], rimColor[2], 1];
        for (let g = 2; g >= 1; g--) {
          this.drawSprite(
            camMat,
            buildSpriteMat(drawX - f.vx * g * 2.1, drawY + offsetY),
            texEntry.tex,
            0.28 / g,
            trailTint,
            0.15,
            [trailTint[0], trailTint[1], trailTint[2]],
            0,
            [0, 0, 0],
            true,
          );
        }
      }

      const alpha =
        f.wakeupInvuln > 0 && Math.floor(f.wakeupInvuln / 2) % 2 === 0
          ? 0.58
          : f.state === 'ROLL_F' || f.state === 'ROLL_B'
            ? 0.84
            : 1.0;

      const flashAmt = f.flashFrames > 0 ? (f.state === 'BLOCK' ? 0.72 : 0.82) : 0.0;
      const flashRgb: [number, number, number] = f.state === 'BLOCK' ? [0.49, 0.83, 0.99] : [1.0, 1.0, 1.0];

      this.drawSprite(
        camMat,
        buildSpriteMat(drawX, drawY + offsetY),
        texEntry.tex,
        alpha,
        [1, 1, 1, 1],
        flashAmt,
        flashRgb,
        rimGlow,
        [rimColor[0], rimColor[1], rimColor[2]],
      );

      // 4x EXTRAVAGANT GPU magical energy slash, lightning, vortex & starburst on EVERY active move!
      if (
        f.state === 'ATTACK' &&
        f.currentMove &&
        f.stateFrame >= f.currentMove.startup &&
        f.stateFrame < f.currentMove.startup + f.currentMove.active
      ) {
        const m = f.currentMove;
        const isNeo = m.type === 'SUPER_NEO';
        const isSdm = m.type === 'SUPER_SDM';
        const isSuper = m.type === 'SUPER_DM' || isSdm || isNeo;
        const isSpecial = m.type === 'SPECIAL' || m.type === 'BLOWBACK' || m.type === 'COMMAND';
        const rad = Math.max(m.hitbox.w, m.hitbox.h) * (isNeo ? 2.1 : isSdm ? 1.75 : isSuper ? 1.45 : isSpecial ? 1.15 : 0.85);
        if (rad > 10 && (isSuper || isSpecial || m.button === 'HP' || m.button === 'HK')) {
          const cx = f.x + f.facing * (m.hitbox.x + m.hitbox.w * 0.5);
          const cy = drawY + m.hitbox.y + m.hitbox.h * 0.5;
          const col = hexToRgba(m.effectColor, isSuper ? 1.0 : isSpecial ? 0.94 : 0.75);
          const accent: [number, number, number, number] = isNeo ? [1, 0.92, 0.3, 1] : isSpecial ? [0.42, 0.9, 1.0, 0.92] : col;
          const rotTilt = m.pose === 'uppercut' || m.pose === 'rekka_3' ? -0.95 : m.pose === 'slide' ? 0.35 : -0.15;

          // 1. Massive soft radiant aura
          this.drawShape(camMat, makeTransform(cx - rad * 1.15, cy - rad * 1.15, rad * 2.3, rad * 2.3), 1, [col[0], col[1], col[2], isSuper ? 0.9 : 0.65], [1, 1, 1, 1], true);

          // 2. Twin intersecting glowing crescent slashes
          this.drawShape(camMat, makeTransform(cx, cy, rad * 2.5, rad * 2.1, rotTilt, -rad * 1.25, -rad * 1.05, f.facing, 1), 5, col, [1, 1, 1, 1], true);
          this.drawShape(camMat, makeTransform(cx, cy, rad * 2.0, rad * 1.7, rotTilt + 0.65, -rad, -rad * 0.85, f.facing, 1), 5, accent, [1, 1, 1, 1], true);

          // 3. Rotating arcane impact sigil
          if (isSuper || isSpecial) {
            const sigR = isNeo ? 310 : isSuper ? 225 : 138;
            this.drawShape(camMat, makeTransform(cx, cy, sigR * 2, sigR * 2, time * 0.2, -sigR, -sigR), 7, col, [1, 1, 1, 1], true);
          }

          // 4. Giant layered anime starburst flares!
          const starSize = isNeo ? 460 : isSdm ? 360 : isSuper ? 280 : isSpecial ? 195 : 120;
          this.drawShape(camMat, makeTransform(cx, cy, starSize, starSize, time * 0.24, -starSize / 2, -starSize / 2), 8, col, [1, 1, 1, 1], true);
          this.drawShape(camMat, makeTransform(cx, cy, starSize * 0.65, starSize * 0.65, -time * 0.35 + 0.78, -starSize * 0.325, -starSize * 0.325), 8, [1, 1, 1, 1], [1, 1, 1, 1], true);

          // 5. Crackling lightning strike through strike zone on Specials & Supers!
          if (isSuper || isSpecial) {
            this.drawShape(camMat, makeTransform(cx, cy, isSuper ? 120 : 72, isSuper ? 680 : 420, rotTilt * 0.7, -(isSuper ? 60 : 36), -(isSuper ? 340 : 210)), 10, accent, [1, 1, 1, 1], true);
          }
          // 6. Erupting pillar directly on impact zone for Supers!
          if (isSuper) {
            const pW = isNeo ? 340 : isSdm ? 250 : 180;
            const pH = isNeo ? 900 : 680;
            this.drawShape(camMat, makeTransform(cx - pW / 2, drawY - pH + 40, pW, pH), 9, col, [1, 1, 0.9, 1], true);
          }
        }
      }

      // GPU Block Shield OR Massive Double Sacred Geometry Parry Circle!
      const isParryActive =
        f.state === 'ATTACK' &&
        f.currentMove?.isCounterStance &&
        f.stateFrame >= f.currentMove.startup &&
        f.stateFrame < f.currentMove.startup + f.currentMove.active;
      if (f.state === 'BLOCK') {
        const sRad = targetH * 0.48;
        this.drawShape(camMat, makeTransform(drawX, drawY - targetH * 0.52, sRad * 2, sRad * 2, 0, -sRad * 0.65, -sRad, f.facing, 1), 4, [0.49, 0.83, 0.99, 0.95], [1, 1, 1, 1], true);
      } else if (isParryActive) {
        const pRad = targetH * 0.82;
        this.drawShape(camMat, makeTransform(drawX + f.facing * 24, drawY - targetH * 0.52, pRad * 2, pRad * 2, time * 0.16, -pRad, -pRad), 7, [0.18, 0.92, 1.0, 1.0], [1, 1, 1, 1], true);
        this.drawShape(camMat, makeTransform(drawX + f.facing * 24, drawY - targetH * 0.52, pRad * 2.4, pRad * 2.4, -time * 0.12, -pRad * 1.2, -pRad * 1.2), 11, [0.68, 0.45, 1.0, 0.88], [1, 1, 1, 1], true);
        this.drawShape(camMat, makeTransform(drawX + f.facing * 24, drawY - targetH * 0.52, 180, 180, time * 0.3, -90, -90), 8, [0.45, 0.95, 1.0, 1.0], [1, 1, 1, 1], true);
      }
    } else {
      // Lightweight fallback capsule while image finishes loading
      this.drawShape(
        camMat,
        makeTransform(drawX - 36, drawY - 190, 72, 185),
        0,
        hexToRgba(f.def.palette.primary, 0.9),
      );
    }

    // Optional training hitbox/hurtbox debug rectangles
    if (showHitboxes) {
      const hurtH = f.state === 'CROUCH' ? 115 : 178;
      this.drawShape(camMat, makeTransform(f.x - 36, drawY - hurtH, 72, hurtH), 0, [0.13, 0.77, 0.37, 0.22]);
      if (
        f.state === 'ATTACK' &&
        f.currentMove &&
        f.stateFrame >= f.currentMove.startup &&
        f.stateFrame < f.currentMove.startup + f.currentMove.active &&
        f.currentMove.hitbox.w > 0 &&
        f.currentMove.hitbox.h > 0
      ) {
        const hb = f.currentMove.hitbox;
        const hx = f.facing === 1 ? f.x + hb.x : f.x - hb.x - hb.w;
        this.drawShape(camMat, makeTransform(hx, drawY + hb.y, hb.w, hb.h), 0, [0.94, 0.27, 0.27, 0.34]);
      }
    }
  }

  private drawProjectileWebGL(camMat: Float32Array, pr: ActiveProjectile, floorY: number, frame: number) {
    const py = floorY + pr.y;
    const c1 = hexToRgba(pr.color, 1.0);
    const c2 = hexToRgba(pr.secondaryColor, 1.0);

    // Giant comet aura, cosmic trail & ground glow reflection!
    const halo = pr.radius * 3.8;
    this.drawShape(camMat, makeTransform(pr.x - halo, py - halo, halo * 2, halo * 2), 1, [c1[0], c1[1], c1[2], 0.62], c2, true);
    this.drawShape(camMat, makeTransform(pr.x - pr.facing * pr.radius * 2.5 - halo * 0.5, py - pr.radius * 0.9, pr.radius * 4.5, pr.radius * 1.8), 1, [c2[0], c2[1], c2[2], 0.55], [1, 1, 1, 1], true);
    this.drawShape(camMat, makeTransform(pr.x, floorY + 2, halo * 0.9, halo * 0.24, 0, -halo * 0.45, -halo * 0.12), 1, [c1[0], c1[1], c1[2], 0.55], c2, true);

    if (pr.shape === 'orb') {
      const r = pr.radius * 2.6;
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.1, r * 2.1, frame * 0.18, -r * 1.05, -r * 1.05), 11, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, r * 1.8, r * 1.8, -frame * 0.22, -r * 0.9, -r * 0.9), 7, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.4, r * 2.4, frame * 0.3, -r * 1.2, -r * 1.2), 8, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x - r * 0.7, py - r * 0.7, r * 1.4, r * 1.4), 1, [1, 1, 1, 1], c1, true);
    } else if (pr.shape === 'wave' || pr.shape === 'slash') {
      const r = pr.radius * 2.4;
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.2, r * 2.2, 0, -r * 1.1, -r * 1.1, pr.facing, 1), 5, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x - pr.facing * 28, py, r * 1.8, r * 1.8, 0, -r * 0.9, -r * 0.9, pr.facing, 1), 5, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.1, r * 2.1, frame * 0.22, -r * 1.05, -r * 1.05), 8, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, 64, r * 2.3, 0.35 * pr.facing, -32, -r * 1.15), 10, c2, [1, 1, 1, 1], true);
    } else if (pr.shape === 'dagger' || pr.shape === 'lance') {
      const w = pr.radius * 4.8;
      const h = pr.radius * 1.9;
      this.drawShape(camMat, makeTransform(pr.x, py, w, h, 0, -w * 0.5, -h * 0.5, pr.facing, 1), 6, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x + pr.facing * w * 0.25, py, h * 3.1, h * 3.1, frame * 0.32, -h * 1.55, -h * 1.55), 8, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x - pr.facing * w * 0.15, py, h * 1.8, h * 1.8, -frame * 0.25, -h * 0.9, -h * 0.9), 7, c1, [1, 1, 1, 1], true);
    } else if (pr.shape === 'fan') {
      const r = pr.radius * 2.3;
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.2, r * 2.2, frame * 0.48, -r * 1.1, -r * 1.1, pr.facing, 1), 11, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.0, r * 2.0, -frame * 0.35, -r, -r), 7, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py, r * 2.1, r * 2.1, frame * 0.2, -r * 1.05, -r * 1.05), 8, c2, [1, 1, 1, 1], true);
    } else {
      // Apocalyptic towering plasma pillar + ground mandala + twin lightning!
      this.drawShape(camMat, makeTransform(pr.x - pr.radius * 2.1, py - 520, pr.radius * 4.2, 620), 9, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x - pr.radius * 1.1, py - 520, pr.radius * 2.2, 620), 9, c2, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, floorY + 2, pr.radius * 5.2, pr.radius * 1.5, 0, -pr.radius * 2.6, -pr.radius * 0.75), 11, c1, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(pr.x, py - 120, 110, 560, Math.sin(frame * 0.4) * 0.2, -55, -280), 10, c2, [1, 1, 1, 1], true);
    }
  }

  public render(state: WebGLRenderState) {
    const gl = this.gl;
    const identity = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

    // 1. Render scene into offscreen WebGL framebuffer (for post-process chromatic aberration/glow)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, LOGICAL_W, LOGICAL_H);
    gl.enable(gl.BLEND);
    gl.clearColor(0.06, 0.05, 0.09, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const sx = (Math.random() - 0.5) * state.screenShake * 2;
    const sy = (Math.random() - 0.5) * state.screenShake * 2;

    const m1 = new Float32Array([1, 0, 0, 0, 1, 0, LOGICAL_W / 2 + sx, LOGICAL_H * 0.72 + sy, 1]);
    const m2 = new Float32Array([state.camZoom, 0, 0, 0, state.camZoom, 0, 0, 0, 1]);
    const m3 = new Float32Array([1, 0, 0, 0, 1, 0, -state.camX, -LOGICAL_H * 0.72, 1]);
    const camMat = mat3Mul(mat3Mul(m1, m2), m3);

    // Stage background with subtle 2.5D parallax drift (scaled wider so edges never expose blank canvas)
    const [p1Ref, p2Ref] = state.fighters;
    const maxCombo = Math.max(p1Ref.comboCount, p2Ref.comboCount);
    const lowHp = Math.min(p1Ref.hp / p1Ref.maxHp, p2Ref.hp / p2Ref.maxHp) < 0.3 ? 0.35 : 0;
    const excitement = Math.min(
      1,
      Math.max(0, maxCombo * 0.14 + lowHp + (state.superFlashFrames > 0 ? 0.7 : 0) + (state.isKoSlow ? 0.85 : 0)),
    );
    const powerGlow = Math.min(1, Math.max(p1Ref.power, p2Ref.power) / 300);

    this.ensureStageTexture(state.stageImg, state.stage.image);
    const bgParallax = (state.camX - STAGE_W * 0.5) * 0.24;
    if (this.stageTex) {
      this.drawSprite(camMat, makeTransform(-90 + bgParallax, -8, STAGE_W + 180, LOGICAL_H + 16), this.stageTex.tex);
    } else {
      this.drawShape(camMat, makeTransform(-90 + bgParallax, 0, STAGE_W + 180, LOGICAL_H), 0, [0.11, 0.08, 0.15, 1]);
    }

    // Stage ambient tint overlay
    const tintMatch = state.stage.ambientTint.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (tintMatch) {
      this.drawShape(
        camMat,
        makeTransform(-90 + bgParallax, 0, STAGE_W + 180, LOGICAL_H),
        0,
        [Number(tintMatch[1]) / 255, Number(tintMatch[2]) / 255, Number(tintMatch[3]) / 255, tintMatch[4] ? Number(tintMatch[4]) : 0.1],
      );
    }

    // Floor grounding shadow band
    this.drawShape(camMat, makeTransform(0, state.stage.floorY + 2, STAGE_W, 110), 0, [0, 0, 0, 0.28]);

    // Living KOF-style stage environment layer (behind fighters)
    const stageOps = {
      draw: (
        x: number,
        y: number,
        w: number,
        h: number,
        mode: number,
        color: [number, number, number, number],
        color2: [number, number, number, number] = [1, 1, 1, 1],
        additive = false,
        rot = 0,
        pivotX = 0,
        pivotY = 0,
      ) => {
        this.drawShape(camMat, makeTransform(x, y, w, h, rot, pivotX, pivotY), mode, color, color2, additive);
      },
    };
    const stageLifeCtx = {
      stage: state.stage,
      stageW: STAGE_W,
      logicalH: LOGICAL_H,
      frame: state.frame,
      camX: state.camX,
      excitement,
      powerGlow,
      isKoSlow: state.isKoSlow,
      superActive: state.superFlashFrames > 0,
    };
    drawLivingStageBack(stageOps, stageLifeCtx);

    // Super Flash cosmic mandala & 32 blazing speed rays!
    if (state.superFlashFrames > 0) {
      this.drawShape(camMat, makeTransform(0, 0, STAGE_W, LOGICAL_H), 0, state.superFlashIsSdm ? [0.11, 0.02, 0.16, 0.82] : [0.04, 0.04, 0.12, 0.76]);
      const caster = state.fighters[state.superFlashOwner];
      const rayCol = hexToRgba(state.superFlashIsSdm ? '#fbbf24' : caster.def.palette.aura, 0.9);
      const cx = caster.x;
      const cy = state.stage.floorY + caster.y - 115;
      this.drawShape(camMat, makeTransform(cx, cy, 1180, 1180, state.frame * 0.09, -590, -590), 11, rayCol, [1, 1, 1, 1], true);
      this.drawShape(camMat, makeTransform(cx, cy, 780, 780, -state.frame * 0.12, -390, -390), 7, [1, 0.9, 0.35, 0.9], [1, 1, 1, 1], true);
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2 + state.frame * 0.1;
        this.drawShape(camMat, makeTransform(cx, cy, 940, i % 2 === 0 ? 12 : 4, ang, 38, -6), 0, [rayCol[0], rayCol[1], rayCol[2], i % 2 === 0 ? 0.9 : 0.42], rayCol, true);
      }
    }

    // Fighters (draw attacker on top)
    const [p1, p2] = state.fighters;
    const p1OnTop = p1.state === 'ATTACK' && p2.state !== 'ATTACK';
    if (p1OnTop) {
      this.drawFighterWebGL(camMat, p2, state.stage.floorY, state.frame, state.showHitboxes);
      this.drawFighterWebGL(camMat, p1, state.stage.floorY, state.frame, state.showHitboxes);
    } else {
      this.drawFighterWebGL(camMat, p1, state.stage.floorY, state.frame, state.showHitboxes);
      this.drawFighterWebGL(camMat, p2, state.stage.floorY, state.frame, state.showHitboxes);
    }

    // Projectiles
    for (const pr of state.projectiles) {
      this.drawProjectileWebGL(camMat, pr, state.stage.floorY, state.frame);
    }

    // Combat particles (massive concentric shockwaves, mandalas, starbursts & glowing comets)
    for (const p of state.particles) {
      if (p.type === 'text') continue;
      const col = hexToRgba(p.color, p.alpha);
      if (p.type === 'ring') {
        const r = Math.max(12, p.size * 1.45);
        this.drawShape(camMat, makeTransform(p.x - r, p.y - r, r * 2, r * 2), 2, col, [1, 1, 1, 1], true);
        if (r > 28) {
          this.drawShape(camMat, makeTransform(p.x, p.y, r * 2.2, r * 2.2, state.frame * 0.16, -r * 1.1, -r * 1.1), 11, [col[0], col[1], col[2], p.alpha * 0.72], [1, 1, 1, 1], true);
          this.drawShape(camMat, makeTransform(p.x, p.y, r * 1.7, r * 1.7, -state.frame * 0.14, -r * 0.85, -r * 0.85), 7, [col[0], col[1], col[2], p.alpha * 0.78], [1, 1, 1, 1], true);
        }
      } else if (p.type === 'spark') {
        const w = p.size * 4.8;
        const h = Math.max(6, p.size * 1.1);
        this.drawShape(camMat, makeTransform(p.x, p.y, w, h, p.angle ?? 0, -w * 0.5, -h * 0.5), 1, col, [1, 1, 1, 1], true);
        const s = Math.max(16, p.size * 3.1);
        this.drawShape(camMat, makeTransform(p.x, p.y, s, s, (p.angle ?? 0) + state.frame * 0.18, -s / 2, -s / 2), 8, col, [1, 1, 1, 1], true);
      } else if (p.type === 'smoke') {
        const r = p.size * 1.25;
        this.drawShape(camMat, makeTransform(p.x - r, p.y - r, r * 2, r * 2), 3, [col[0], col[1], col[2], p.alpha * 0.58]);
      }
    }

    // Foreground atmospheric depth mist & stage weather (rain / petals / embers)
    drawLivingStageFront(stageOps, stageLifeCtx);
    for (const w of state.weatherParticles) {
      const wc = hexToRgba(w.c, w.a);
      if (state.stage.weather === 'rain') {
        this.drawShape(camMat, makeTransform(w.x, w.y, 1.8, w.s, 0.25), 0, wc);
      } else {
        this.drawShape(camMat, makeTransform(w.x - w.s * 0.6, w.y - w.s * 0.6, w.s * 1.2, w.s * 1.2), 1, wc, wc, true);
      }
    }

    // Floating combat callouts & Super Flash Cut-In Banner via crisp dynamic overlay texture
    const hasFloatingText = state.particles.some((p) => p.type === 'text' && p.text);
    const hasSuper = state.superFlashFrames > 0;
    if (hasFloatingText || hasSuper) {
      const octx = this.overlayCtx;
      octx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      if (hasFloatingText) {
        octx.save();
        octx.translate(LOGICAL_W / 2 + sx, LOGICAL_H * 0.72 + sy);
        octx.scale(state.camZoom, state.camZoom);
        octx.translate(-state.camX, -LOGICAL_H * 0.72);
        for (const p of state.particles) {
          if (p.type !== 'text' || !p.text) continue;
          octx.save();
          octx.globalAlpha = p.alpha;
          octx.font = 'italic 800 34px "Barlow Condensed", sans-serif';
          octx.textAlign = 'center';
          octx.strokeStyle = '#09070d';
          octx.lineWidth = 7;
          octx.strokeText(p.text, p.x, p.y);
          octx.fillStyle = p.color;
          octx.fillText(p.text, p.x, p.y);
          octx.restore();
        }
        octx.restore();
      }

      if (hasSuper) {
        const bandY = LOGICAL_H * 0.34;
        const bandH = 195;
        const isNeoBanner = state.superFlashMoveName.startsWith('NEO MAX');
        octx.fillStyle = isNeoBanner
          ? 'rgba(180, 83, 9, 0.90)'
          : state.superFlashIsSdm
            ? 'rgba(146, 64, 14, 0.88)'
            : 'rgba(153, 27, 27, 0.85)';
        octx.beginPath();
        octx.moveTo(0, bandY);
        octx.lineTo(LOGICAL_W, bandY - 28);
        octx.lineTo(LOGICAL_W, bandY + bandH - 28);
        octx.lineTo(0, bandY + bandH);
        octx.closePath();
        octx.fill();

        // Crisp square framed portrait
        const slideX = state.superFlashOwner === 0 ? 110 : LOGICAL_W - 340;
        const py = bandY - 28;
        octx.strokeStyle = isNeoBanner ? '#fef08a' : '#fbbf24';
        octx.lineWidth = 6;
        octx.fillStyle = '#09070d';
        octx.fillRect(slideX - 4, py - 4, 238, 238);
        octx.drawImage(state.superFlashPortraitCanvas, slideX, py, 230, 230);
        octx.strokeRect(slideX - 4, py - 4, 238, 238);

        octx.textAlign = state.superFlashOwner === 0 ? 'left' : 'right';
        const tx = state.superFlashOwner === 0 ? 378 : LOGICAL_W - 378;
        if (isNeoBanner) {
          octx.font = 'italic 800 28px "Barlow Condensed", sans-serif';
          octx.fillStyle = '#fde047';
          octx.fillText('★ HIDDEN SUPER ★', tx, bandY + 46);
        }
        octx.font = 'italic 800 58px "Barlow Condensed", sans-serif';
        octx.strokeStyle = '#09070d';
        octx.lineWidth = 10;
        octx.strokeText(state.superFlashMoveName.toUpperCase(), tx, bandY + 104);
        octx.fillStyle = isNeoBanner ? '#fef08a' : state.superFlashIsSdm ? '#fde68a' : '#f8fafc';
        octx.fillText(state.superFlashMoveName.toUpperCase(), tx, bandY + 104);
      }

      gl.bindTexture(gl.TEXTURE_2D, this.overlayTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.overlayCanvas);
      this.drawSprite(identity, makeTransform(0, 0, LOGICAL_W, LOGICAL_H), this.overlayTex);
    }

    // 2. Final WebGL post-processing pass onto screen canvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.disable(gl.BLEND);
    gl.useProgram(this.postProg.program);
    this.bindQuad(this.postProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
    gl.uniform1i(this.postProg.uniforms.u_scene, 0);
    gl.uniform1f(this.postProg.uniforms.u_chroma, state.chromaStrength);
    gl.uniform1f(this.postProg.uniforms.u_flash, state.screenFlash);
    gl.uniform1f(this.postProg.uniforms.u_vignette, state.isKoSlow ? 0.52 : state.superFlashFrames > 0 ? 0.45 : 0.24);
    gl.uniform1f(this.postProg.uniforms.u_contrast, 1.07);
    gl.uniform1f(this.postProg.uniforms.u_time, state.frame * 0.016);
    gl.uniform1f(this.postProg.uniforms.u_dim, state.isKoSlow ? 0.92 : 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}
