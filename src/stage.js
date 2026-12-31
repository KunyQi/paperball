// One transparent WebGL canvas over the page, shared by every sheet in motion. It exists only while something moves.
// Each frame has two passes: every sheet as the light sees it, into one tile of a shadow atlas, then the picture itself.

import { allow } from './reel.js';
import { TILE, creases } from './crease.js';

const EYE = 1500;    // distance of the viewer from the page, in CSS pixels. At z = 0 the picture matches the page 1:1.
const ATLAS = 2048;
const CREASES = 1024; // three to a CSS pixel, so that no crease shows its steps on a sharp screen
const MARGIN = 1.02;  // room around a ball in its portrait
const STRIDE = 7;    // floats per vertex: position, normal, hollow
const THINK = [0.8, 3]; // milliseconds in one frame, at least and at most, for all who look for a way together: a fifth of it, in between

const LIGHT = normalize([-0.40, -0.60, 0.92]); // from over the left shoulder
const RIGHT = normalize([LIGHT[2], 0, -LIGHT[0]]);
const UP = [LIGHT[1] * RIGHT[2] - LIGHT[2] * RIGHT[1], LIGHT[2] * RIGHT[0] - LIGHT[0] * RIGHT[2], LIGHT[0] * RIGHT[1] - LIGHT[1] * RIGHT[0]];

function normalize(v) { const l = Math.hypot(...v); return v.map(n => n / l); }
const vec3 = v => `vec3(${v.map(n => n.toFixed(6)).join(', ')})`;
const FACE = `mat3(${[0, 1, 2].map(i => [RIGHT[i], UP[i], LIGHT[i]].map(n => n.toFixed(6)).join(', ')).join(', ')})`; // world to light

const DEPTH_VERTEX = `#version 300 es
in vec3 point;
in vec3 point0;
in vec2 uv;
uniform float blend;
uniform mat3 turn;
uniform float size;
uniform float extent;
uniform vec4 tile;
out vec2 at;
void main() {
  vec3 l = ${FACE} * (turn * mix(point0, point, blend) * size) / extent;
  at = uv;
  gl_Position = vec4((l.xy * 0.42 + 0.5) * tile.z * 2.0 + tile.xy * 2.0 - 1.0, -l.z, 1.0);
}`;

const DEPTH_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 at;
uniform sampler2D picture;
out vec4 color;
void main() {
  if (texture(picture, at).a < 0.4) discard;
  color = vec4(1.0);
}`;

const VERTEX = `#version 300 es
in vec3 point;
in vec3 point0;
in vec2 uv;
in vec3 bend;
in vec3 bend0;
in float hollow;
in float hollow0;
uniform float blend;
uniform vec2 view;
uniform vec3 center;
uniform mat3 turn;
uniform float size;
uniform float extent;
uniform vec4 tile;
out vec3 world;
out vec2 at;
out vec3 normal;
out float cave;
out vec3 inLight;
void main() {
  vec3 local = turn * mix(point0, point, blend) * size;
  world = center + local;
  at = uv;
  normal = turn * mix(bend0, bend, blend);
  cave = mix(hollow0, hollow, blend);
  vec3 l = ${FACE} * local / extent;
  inLight = vec3((l.xy * 0.42 + 0.5) * tile.z + tile.xy, 0.5 - 0.5 * l.z);
  float w = (${EYE}.0 - world.z) / ${EYE}.0;
  vec2 ndc = (world.xy - view / 2.0) / (view / 2.0);
  gl_Position = vec4(ndc.x, -ndc.y, -world.z / 3000.0 * w, w);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world;
in vec2 at;
in vec3 normal;
in float cave;
in vec3 inLight;
uniform sampler2D picture;
uniform sampler2D folds;
uniform sampler2DShadow depth;
uniform vec3 back;
uniform vec4 paper;     // size in crease tiles, then an offset into them
uniform float relief;   // 0: flat as the page, 1: fully shaded
uniform float crumpled; // 0: sheet, 1: ball
uniform float rim;
uniform float soft;
uniform float bias;
out vec4 color;
const vec3 light = ${vec3(LIGHT)};

float shadow() {
  float sum = 0.0;
  for (int i = 0; i < 12; i++) {
    float r = sqrt((float(i) + 0.5) / 12.0), a = float(i) * 2.39996;
    sum += texture(depth, vec3(inLight.xy + vec2(cos(a), sin(a)) * r * soft, inLight.z - bias));
  }
  return sum / 12.0;
}

/** The print, averaged over the whole screen pixel where it has more detail than the screen; otherwise as it is. */
vec4 inked() {
  vec2 dx = dFdx(at), dy = dFdy(at), full = vec2(textureSize(picture, 0));
  float spare = clamp(max(length(dx * full), length(dy * full)) - 1.0, 0.0, 1.0);
  if (spare < 0.01) return texture(picture, at);
  dx *= 0.15 * spare; dy *= 0.15 * spare; // a little less than the whole pixel keeps small type crisp
  return (texture(picture, at + dx + dy, -spare) + texture(picture, at + dx - dy, -spare) + texture(picture, at - dx + dy, -spare) + texture(picture, at - dx - dy, -spare)) / 4.0;
}

void main() {
  if (world.y > rim) discard;
  vec4 ink = inked();
  if (ink.a < 0.02) discard;
  vec3 print = ink.rgb / ink.a;
  if (relief <= 0.0) { color = ink; return; }

  // Smooth bending from the mesh, a share of its hard facets, and fine creases from the texture.
  vec3 px = dFdx(world), py = dFdy(world);
  vec3 facet = normalize(cross(py, px)); // screen y points up, page y down
  vec3 n = normalize(normal);
  if (dot(facet, n) < 0.0) facet = -facet;
  n = normalize(mix(n, facet, 0.42));
  vec2 q = at * paper.xy + paper.zw, qx = dFdx(q), qy = dFdy(q);
  vec4 fold = texture(folds, q);
  vec2 slope = (fold.rg - 0.502) * 4.0 * mix(0.34, 0.9, crumpled) * relief;
  vec3 t1 = cross(py, n), t2 = cross(n, px);
  vec3 t = t1 * qx.x + t2 * qy.x, b = t1 * qx.y + t2 * qy.y;
  float scale = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-12));
  float hand = sign(dot(cross(px, py), n) + 1e-9);
  n = normalize(n - (t * slope.x + b * slope.y) * scale * hand);

  bool reverse = n.z < 0.0;
  float dent = cave;
  if (dot(normal, vec3(0.0, 0.0, ${EYE}.0) - vec3(0.0, 0.0, world.z)) < 0.0) { n = -n; dent = -dent; reverse = true; } else reverse = false;
  // The back of the sheet: plain stock with a trace of the print showing through.
  vec3 stock = pow(reverse ? mix(back, print, 0.16) : print, vec3(2.2));

  float facing = dot(n, light), open = shadow();
  float sun = max(facing, 0.0) * mix(1.0, open, relief);
  float sky = 0.5 + 0.5 * n.z - 0.18 * n.y;                       // the room above, brighter towards the window
  float through = max(-facing, 0.0) * 0.16 * (1.0 - 0.7 * crumpled); // thin paper lets some light pass
  float nook = 1.0 - clamp(dent, 0.0, 1.0) * 0.55 * relief;       // little light finds its way into a fold
  vec3 key = vec3(1.0, 0.975, 0.93) * 1.05, fill = vec3(0.90, 0.95, 1.0) * 0.40;
  vec3 lit = key * (sun + through) + fill * sky * nook;
  vec3 flatLit = key * light.z + fill;                            // what a sheet lying on the page receives
  vec3 gain = lit / flatLit * mix(1.0, nook, 0.45);
  gain += (fold.b - 0.12) * 0.10 * relief;                        // fibres break along a crease and catch the light
  gain = mix(gain, gain / (1.0 + max(gain - 0.94, 0.0) * 1.1), relief); // white paper must not burn out
  float grain = fract(sin(dot(floor(at * paper.xy * 340.0), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gain *= 1.0 + grain * 0.035 * relief;
  vec3 shaded = pow(max(stock * mix(vec3(1.0), gain, relief), 0.0), vec3(1.0 / 2.2));
  color = vec4(shaded * ink.a, ink.a);
}`;

const CAST_VERTEX = `#version 300 es
in vec2 corner;
uniform vec2 view;
uniform vec4 box;
out vec2 page;
void main() {
  page = box.xy + corner * box.zw;
  vec2 ndc = (page - view / 2.0) / (view / 2.0);
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
}`;

// The shadow on the page is the sheet's own outline, sharp where the paper touches and softer the higher it is.
const CAST_FRAGMENT = `#version 300 es
precision highp float;
in vec2 page;
uniform sampler2D outline;
uniform vec3 center;
uniform float extent;
uniform vec4 tile;
uniform float blur;
uniform float strength;
out vec4 color;
void main() {
  vec3 l = ${FACE} * (vec3(page, 0.0) - center) / extent;
  vec2 here = l.xy * 0.42 + 0.5;
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
  float lod = max(log2(blur * tile.w * 0.34), 0.0), sum = 0.0;
  for (int i = 0; i < 20; i++) {
    float r = sqrt((float(i) + 0.5) / 20.0) * blur, a = float(i) * 2.39996 + spin;
    vec2 p = here + vec2(cos(a), sin(a)) * r;
    if (p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98) sum += textureLod(outline, p * tile.z + tile.xy, min(lod, 4.0)).r;
  }
  color = vec4(0.0, 0.0, 0.0, sum / 20.0 * strength);
}`;

let canvas = null, gl = null, making = null, paper = null, cast = null, dark = null, quad = null, atlas = null, folds = null;
const actors = new Set(), fresh = new Set(); // what has come since the last frame: no time has passed for it yet
let frame = 0, last = 0, usual = 1 / 60, watching = false; // `usual` is the time from one frame to the next, in seconds
let shown = 0; // seconds

const slots = { point: 0, uv: 1, bend: 2, hollow: 3, point0: 4, bend0: 5, hollow0: 6, corner: 0 }; // 0: the state before

/** Starts building a program. The browser does that on the side for as long as nobody asks how it went. */
function program(vertex, fragment) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
    return shader;
  });
  for (const [name, slot] of Object.entries(slots)) if (vertex.includes(` ${name};`)) gl.bindAttribLocation(p, slot, name);
  gl.linkProgram(p);
  return { p, shaders };
}

function finish({ p, shaders }) {
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`crumple: ${gl.getProgramInfoLog(p)} ${shaders.map(shader => gl.getShaderInfoLog(shader)).join(' ')}`);
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i);
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

function texture(unit, target, filters) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(target, t);
  for (const [name, value] of Object.entries(filters)) gl.texParameteri(target, gl[`TEXTURE_${name}`], value);
  return t;
}

/** False when the browser has no WebGL 2; callers then fall back to a fade. */
export function ready() {
  if (gl && !making && !gl.isContextLost()) return true;
  try {
    making ??= setUp();
    let part;
    do part = making.next(); while (!part.done);
    making = null;
    return part.value;
  } catch (error) { console.warn(error); gl = making = null; return false; }
}

/** The same as ready(), but a piece at a time whenever `idle()` allows. */
export async function assemble(idle) {
  if (gl) return ready();
  making = setUp();
  try {
    while (making) {
      const part = making.next();
      if (part.done) { making = null; return part.value; }
      do await idle(); while (making && part.value && !part.value());
    }
  } catch { making = null; }
  return ready(); // somebody could not wait and has finished it already
}

function* setUp() {
  gl = null;
  canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;pointer-events:none;z-index:2147483647;margin:0;border:0;padding:0;background:none';
  gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return false;
  const aside = gl.getExtension('KHR_parallel_shader_compile');
  const started = [program(VERTEX, FRAGMENT), program(CAST_VERTEX, CAST_FRAGMENT), program(DEPTH_VERTEX, DEPTH_FRAGMENT)];
  yield () => !aside || started.every(({ p }) => gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR));
  [paper, cast, dark] = started.map(finish);
  yield;
  const pattern = creases(CREASES);
  yield;

  quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(slots.corner);
  gl.vertexAttribPointer(slots.corner, 2, gl.FLOAT, false, 0, 0);

  // Texture units: 0 the print, 1 creases, 2 depth from the light, 3 outline from the light.
  folds = texture(1, gl.TEXTURE_2D, { MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR });
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, CREASES, CREASES, 0, gl.RGBA, gl.UNSIGNED_BYTE, pattern);
  gl.generateMipmap(gl.TEXTURE_2D);
  const edge = { WRAP_S: gl.CLAMP_TO_EDGE, WRAP_T: gl.CLAMP_TO_EDGE };
  const depth = texture(2, gl.TEXTURE_2D, { MIN_FILTER: gl.LINEAR, MAG_FILTER: gl.LINEAR, COMPARE_MODE: gl.COMPARE_REF_TO_TEXTURE, ...edge });
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, ATLAS, ATLAS);
  const outline = texture(3, gl.TEXTURE_2D, { MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, MAG_FILTER: gl.LINEAR, ...edge });
  gl.texStorage2D(gl.TEXTURE_2D, 6, gl.R8, ATLAS, ATLAS);
  atlas = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, atlas);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outline, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  for (const { p, u } of [paper, cast, dark]) {
    gl.useProgram(p);
    for (const [name, unit] of [['picture', 0], ['folds', 1], ['depth', 2], ['outline', 3]]) if (u[name]) gl.uniform1i(u[name], unit);
  }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return true;
}

/** Uploads a sheet and its print. */
export function load(sheet, print) {
  const uvs = gl.createBuffer(), index = gl.createBuffer();
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, uvs);
  gl.bufferData(gl.ARRAY_BUFFER, sheet.uv, gl.STATIC_DRAW);
  const skins = sheet.skins.map(({ vertices, stamp }) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.DYNAMIC_DRAW);
    return { buffer, stamp };
  });
  // The two states take turns at being the newer one, so there is one arrangement for either case.
  const vaos = skins.map((_, newer) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [suffix, { buffer }] of [['', skins[newer]], ['0', skins[1 - newer]]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const [name, length, offset] of [['point', 3, 0], ['bend', 3, 12], ['hollow', 1, 24]]) {
        gl.enableVertexAttribArray(slots[name + suffix]);
        gl.vertexAttribPointer(slots[name + suffix], length, gl.FLOAT, false, STRIDE * 4, offset);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, uvs);
    gl.enableVertexAttribArray(slots.uv);
    gl.vertexAttribPointer(slots.uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    if (!newer) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sheet.index, gl.STATIC_DRAW);
    return vao;
  });
  gl.bindVertexArray(null);

  const picture = texture(0, gl.TEXTURE_2D, { MIN_FILTER: gl.LINEAR_MIPMAP_LINEAR, WRAP_S: gl.CLAMP_TO_EDGE, WRAP_T: gl.CLAMP_TO_EDGE });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, print);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  return {
    vaos, skins, picture,
    free() {
      for (const vao of vaos) gl.deleteVertexArray(vao);
      for (const buffer of [skins[0].buffer, skins[1].buffer, uvs, index]) gl.deleteBuffer(buffer);
      gl.deleteTexture(picture);
    },
  };
}

/** Sets the uniforms that both passes over a sheet share, and draws it. */
function drawSheet({ u }, pose) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, pose.gpu.picture);
  gl.bindVertexArray(pose.gpu.vaos[pose.sheet.skins.indexOf(pose.sheet.now)]);
  gl.uniform1f(u.blend, pose.blend);
  gl.uniformMatrix3fv(u.turn, false, pose.turn);
  gl.uniform1f(u.size, pose.size);
  gl.uniform1f(u.extent, pose.extent);
  gl.uniform4f(u.tile, ...pose.tile);
  gl.drawElements(gl.TRIANGLES, pose.sheet.index.length, gl.UNSIGNED_SHORT, 0);
}

function drawShadow({ center: [x, y, z], extent, tile, shadow, low, size }, view) {
  if (shadow <= 0) return;
  // The lowest point of the sheet touches the page; without this, paper that bends backwards would cast a shadow upwards.
  const { u } = cast, height = Math.max(z, 0) + Math.max(-low, 0) * size, blur = 2.5 + height * 0.2 + extent * 0.02;
  const reach = extent / LIGHT[2] * 1.05 + blur * 1.6;
  gl.uniform2f(u.view, ...view);
  gl.uniform4f(u.box, x - (LIGHT[0] / LIGHT[2]) * height, y - (LIGHT[1] / LIGHT[2]) * height, reach, reach);
  gl.uniform3f(u.center, x, y, height);
  gl.uniform1f(u.extent, extent);
  gl.uniform4f(u.tile, ...tile);
  gl.uniform1f(u.blur, (blur / extent) * 0.42);
  gl.uniform1f(u.strength, shadow);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

/** `still` draws into the top left corner instead, because giving the canvas another size takes longer than a frame. */
function draw(poses, view, density, still = false) {
  const grid = Math.max(Math.ceil(Math.sqrt(poses.length)), 2), side = Math.floor(ATLAS / grid);
  poses.forEach((pose, i) => {
    const span = Math.max(Math.hypot(pose.turn[0], pose.turn[1], pose.turn[2]), Math.hypot(pose.turn[3], pose.turn[4], pose.turn[5]));
    const { before, now, skins } = pose.sheet, between = name => before[name] + (now[name] - before[name]) * pose.blend;
    pose.extent = Math.max(between('span') * pose.size * span, 1);
    pose.low = between('low');
    pose.tile = [(i % grid) / grid, Math.floor(i / grid) / grid, side / ATLAS, side];
    // A ball in the air keeps its shape: nothing to send.
    pose.gpu.skins.forEach((sent, k) => {
      if (sent.stamp === skins[k].stamp) return;
      sent.stamp = skins[k].stamp;
      gl.bindBuffer(gl.ARRAY_BUFFER, sent.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, skins[k].vertices);
    });
  });

  gl.bindFramebuffer(gl.FRAMEBUFFER, atlas);
  gl.viewport(0, 0, ATLAS, ATLAS);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(dark.p);
  for (const pose of poses) drawSheet(dark, pose);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE3);
  gl.generateMipmap(gl.TEXTURE_2D);

  const w = Math.round(view[0] * density), h = Math.round(view[1] * density);
  if (still ? canvas.width < w || canvas.height < h : canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, canvas.height - h, w, h);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(cast.p);
  gl.bindVertexArray(quad);
  for (const pose of poses) drawShadow(pose, view);

  gl.enable(gl.DEPTH_TEST);
  gl.useProgram(paper.p);
  const { u } = paper;
  gl.uniform2f(u.view, ...view);
  for (const pose of poses) {
    const { sheet } = pose;
    gl.uniform3f(u.center, ...pose.center);
    gl.uniform4f(u.paper, sheet.width / TILE, sheet.height / TILE, sheet.seed % 97 / 97, sheet.seed % 89 / 89);
    gl.uniform1f(u.relief, pose.relief);
    gl.uniform1f(u.crumpled, pose.crumpled);
    gl.uniform1f(u.rim, pose.rim);
    gl.uniform3f(u.back, ...pose.back);
    gl.uniform1f(u.soft, (1.8 / side + 0.009) * pose.tile[2]);
    gl.uniform1f(u.bias, Math.min(0.9 / pose.extent + 0.006, 0.03));
    drawSheet(paper, pose);
  }
  gl.bindVertexArray(null);
}

const frameSize = () => [[innerWidth, innerHeight], Math.min(devicePixelRatio || 1, 2)];
const paint = () => draw([...actors].map(actor => actor.pose()).filter(Boolean), ...frameSize());

function finishAll() {
  for (const actor of actors) actor.abort();
  actors.clear();
  fresh.clear();
  cancelAnimationFrame(frame);
  frame = 0;
  canvas.remove();
}

/** Lets those who wait look for a way. Whoever has waited longest is first, and what one leaves of his share is for the others. */
function consult(milliseconds) {
  const waiting = [...actors].filter(({ waits }) => waits !== undefined).sort((a, b) => a.waits - b.waits), end = performance.now() + milliseconds;
  for (const [i, actor] of waiting.entries()) {
    const left = end - performance.now();
    if (i && left <= 0) return;
    actor.ask(Math.max(left, 0) / (waiting.length - i));
  }
}

function tick(now) {
  const passed = Math.max(now - last, 0) / 1000, begun = performance.now();
  // After a stall, slow down rather than jump: catching up would cost several frames more. What a stall is depends on the screen.
  const elapsed = Math.min(passed, Math.max(usual * 2, 1 / 60), 1 / 20);
  usual += (Math.min(passed, 1 / 20) - usual) * .1;
  last = now;
  shown += elapsed;
  if (gl.isContextLost()) return finishAll();
  allow(Math.min(usual * 500, 8)); // half of a frame
  for (const actor of [...actors]) if (!actor.advance(fresh.delete(actor) ? 0 : elapsed)) actors.delete(actor);
  consult(Math.min(Math.max(usual * 200, THINK[0]), THINK[1], begun + usual * 500 - performance.now())); // and what has been done already counts on a slow machine
  paint();
  if (actors.size) frame = requestAnimationFrame(tick);
  else { frame = 0; canvas.remove(); }
}

/** The time of the frame that is being made, if one is: whatever begins in it goes on from there. */
export const moment = () => { const now = performance.now(); return now - last < 1000 / 30 ? last : now; };

/** The clock of everything that is in motion, in seconds. It loses what a stall takes, for all of them alike, and stands still while nothing moves. */
export const clock = () => shown;

/** Whether a sheet is in motion, which then must not be kept waiting. */
export const busy = () => actors.size > 0;

/**
 * An actor has advance(seconds), which returns false once it is finished, pose(), which returns nothing while there is
 * nothing to see of it, and abort(). As long as `waits` says since when it has been waiting for a free way, it gets
 * ask(milliseconds) in every frame, once all have advanced.
 */
export function play(actor) {
  actors.add(actor);
  fresh.add(actor);
  if (!canvas.isConnected) {
    document.documentElement.append(canvas);
    // The top layer is the only place above an open <dialog>.
    if (canvas.showPopover) { canvas.popover = 'manual'; canvas.showPopover(); }
  }
  if (!watching) {
    // A hidden tab gets no frames, and whoever waits for the ball should not wait for the tab.
    document.addEventListener('visibilitychange', () => { if (document.hidden && actors.size) finishAll(); });
    watching = true;
  }
  if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
}

/** A picture of one crumpled ball on its own, as a canvas. */
export function portrait(pose, pixels) {
  draw([{ ...pose, center: [pixels / 2, pixels / 2, 0], size: pixels / 2 / (pose.sheet.span * MARGIN), rim: 1e9, shadow: 0 }], [pixels, pixels], 1, true);
  const still = document.createElement('canvas');
  still.width = pixels; still.height = pixels;
  still.getContext('2d').drawImage(canvas, 0, 0, pixels, pixels, 0, 0, pixels, pixels);
  // The canvas is shared: give it back to whatever is still in the air, or leave it empty for the next sheet.
  if (actors.size) paint();
  else gl.clear(gl.COLOR_BUFFER_BIT);
  return still;
}

/** The outline of the ball in its portrait, as shares of half the width of the picture. */
export const silhouette = ({ sheet, turn }, rays) => sheet.outline(turn, rays).map(reach => reach / sheet.span / MARGIN);

/** Draws once where nobody sees it. Graphics drivers put off much of their work until then. */
export function rehearse(pose) {
  if (actors.size) return;
  draw([{ ...pose, center: [32, 32, 9], size: 16 / pose.sheet.span, rim: 1e9, shadow: 0.1 }], ...frameSize());
  portrait(pose, 64);
}
