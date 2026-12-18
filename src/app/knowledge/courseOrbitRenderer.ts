import { courseArt, type GalleryCourse } from "./courseGalleryData";

const project = `
uniform vec3 uView;
vec4 project(vec3 point) {
  float depth = uView.z - point.z;
  return vec4(point.xy * uView.xy, depth * 1.006 - 0.502, depth);
}
`;

const cardVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPoint;
layout(location=1) in vec2 aUv;
layout(location=2) in float aRim;
${project}
uniform vec3 uCenter;
uniform mat3 uRotation;
uniform vec2 uPointer;
uniform float uFocus, uTime, uMotion, uScale;
out vec2 vUv;
out float vRim, vDepth;
out vec3 vNormal;
void main() {
  float ripple = sin(aUv.y * 4.9 + aUv.x * 1.9 + uTime * 1.4);
  float bend = (aUv.x - .5) * (aUv.x - .5) * (.29 + .18 * abs(uPointer.x))
    + ripple * .042 * (uFocus + uMotion);
  vec3 local = aPoint * uScale;
  local.z += bend;
  vec3 point = uCenter + uRotation * local;
  vUv = aUv;
  vRim = aRim;
  vDepth = point.z;
  vNormal = normalize(uRotation * vec3(-(aUv.x - .5) * .29, -ripple * .06 * uMotion, 1.0));
  gl_Position = project(point);
}`;

const cardFragment = `#version 300 es
precision highp float;
in vec2 vUv;
in float vRim, vDepth;
in vec3 vNormal;
uniform sampler2D uCover;
uniform vec3 uSheenStart, uSheenEnd;
uniform vec2 uPointer;
uniform float uFocus, uTime, uMotion;
out vec4 color;
void main() {
  float depth = smoothstep(-6., 5.2, vDepth);
  float blur = (1. - depth) * 1.15 + (1. - uFocus) * uMotion * .25;
  vec3 ink = texture(uCover, vUv, blur).rgb;
  float edge = min(min(vUv.x, 1.-vUv.x), min(vUv.y, 1.-vUv.y));
  vec3 light = normalize(vec3(-.52 + uPointer.x * .8, .62 + uPointer.y * .55, 1.35));
  float spec = pow(max(dot(vNormal, light), 0.), 15.);
  float diagonal = vUv.x * .82 + vUv.y * .55;
  float sweep = exp(-pow((diagonal - (.79 + uPointer.x * .44 - uPointer.y * .19
    + sin(uTime * .62) * .10)) * 8., 2.));
  vec3 sheen = mix(uSheenStart, uSheenEnd, smoothstep(.3, 1.1, diagonal));
  float rim = (1.-smoothstep(.003,.019,edge)) * (.12 + .32 * spec + .24*uFocus);
  vec3 face = ink * (.39 + depth*.43 + uFocus*.19) +
    sheen * (sweep * spec * (.045 + uFocus*.19) + rim * .36);
  vec3 metal = vec3(.16,.14,.11) + sheen * (depth*.27 + spec*.17 + sweep*uMotion*.15);
  if (!gl_FrontFacing) {
    face = mix(vec3(.074,.071,.064), vec3(.16,.15,.13), depth)
      + sheen * (rim*.37 + sweep*spec*.045);
  }
  color = vec4(mix(face, metal, vRim), 1.);
}`;

const lineVertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPoint;
layout(location=1) in float aPhase;
${project}
uniform vec2 uCenter;
out float vPhase, vDepth;
void main() {
  vPhase = aPhase;
  vDepth = aPoint.z;
  gl_Position = project(aPoint + vec3(uCenter, 0.));
}`;

const lineFragment = `#version 300 es
precision highp float;
in float vPhase, vDepth;
uniform float uPosition, uMotion;
out vec4 color;
void main() {
  float front = smoothstep(-4., 5.1, vDepth);
  float streak = pow(max(cos(vPhase - uPosition), 0.), 15.);
  color = vec4(.69, .56, .40, .05 + front*.16 + streak*(.04 + .20*uMotion));
}`;

type GL = WebGL2RenderingContext;
type Hit = { index: number; z: number; points: number[] };
type Cover = { texture: WebGLTexture; image: HTMLImageElement };
type Pipeline<T extends string> = { program: WebGLProgram; uniforms: Record<T, WebGLUniformLocation | null> };

function pipeline<T extends string>(gl: GL, vertex: string, fragment: string, uniforms: readonly T[]): Pipeline<T> {
  const program = gl.createProgram();
  if (!program) throw new Error("WebGL program unavailable");
  const shaders: WebGLShader[] = [];
  try {
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("WebGL shader unavailable");
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader compilation failed");
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Shader link failed");
    const locations = Object.fromEntries(uniforms.map(id => [id, gl.getUniformLocation(program, id)]));
    return { program, uniforms: locations as Pipeline<T>["uniforms"] };
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    shaders.forEach(shader => gl.deleteShader(shader));
  }
}

function geometry(gl: GL, data: number[], attributes: number[]) {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  if (!vao || !buffer) throw new Error("WebGL geometry unavailable");
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  const stride = attributes.reduce((sum, size) => sum + size, 0);
  let offset = 0;
  attributes.forEach((size, index) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride * 4, offset * 4);
    offset += size;
  });
  gl.bindVertexArray(null);
  return { vao, buffer, count: data.length / stride };
}

const halfWidth = 1.64;
const halfHeight = 2.33;
const tau = Math.PI * 2;
const originalReflection = [[.63,.77,.73], [1,.74,.46]] as const;

function cardGeometry() {
  const vertices: number[] = [];
  const vertex = (x: number, y: number, z: number, rim: number) =>
    vertices.push((x * 2 - 1) * halfWidth, (y * 2 - 1) * halfHeight, z, x, y, rim);
  const divisions = 12;
  for (let column = 0; column < divisions; column++) {
    const left = column / divisions, right = (column + 1) / divisions;
    for (let row = 0; row < 5; row++) {
      const bottom = row / 5, top = (row + 1) / 5;
      vertex(left, bottom, .027, 0); vertex(right, bottom, .027, 0); vertex(right, top, .027, 0);
      vertex(left, bottom, .027, 0); vertex(right, top, .027, 0); vertex(left, top, .027, 0);
    }
  }
  for (const [[x1, y1], [x2, y2]] of [
    [[0, 0], [0, 1]], [[0, 1], [1, 1]], [[1, 1], [1, 0]], [[1, 0], [0, 0]],
  ]) {
    vertex(x1, y1, .027, 1); vertex(x2, y2, .027, 1); vertex(x2, y2, -.055, 1);
    vertex(x1, y1, .027, 1); vertex(x2, y2, -.055, 1); vertex(x1, y1, -.055, 1);
  }
  return vertices;
}

function rotation(target: Float32Array, yaw: number, pitch: number, roll: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  target[0] = cz * cy - sz * sx * sy;
  target[1] = sz * cy + cz * sx * sy;
  target[2] = -cx * sy;
  target[3] = -sz * cx;
  target[4] = cz * cx;
  target[5] = sx;
  target[6] = cz * sy + sz * sx * cy;
  target[7] = sz * sy - cz * sx * cy;
  target[8] = cx * cy;
}

function paintCover(canvas: HTMLCanvasElement, course: GalleryCourse, image?: HTMLImageElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { label, tint } = courseArt(course.id);
  const photo = course.photo;
  ctx.fillStyle = "#181715";
  ctx.fillRect(0, 0, 384, 544);
  const light = ctx.createLinearGradient(0, 0, 384, 544);
  light.addColorStop(0, photo?.mount[0] ?? "#27241f");
  light.addColorStop(.62, photo?.mount[1] ?? "#141311");
  light.addColorStop(1, photo?.mount[2] ?? "#242019");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 384, 544);
  if (image) {
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    const x = (image.naturalWidth - crop) * (photo?.crop[0] ?? .5);
    const y = (image.naturalHeight - crop) * (photo?.crop[1] ?? .5);
    ctx.drawImage(image, x, y, crop, crop, 5, 56, 374, 385);
  } else {
    const halo = ctx.createRadialGradient(198, 245, 5, 198, 245, 157);
    halo.addColorStop(0, (photo?.label ?? tint) + "80");
    halo.addColorStop(1, photo?.mount[1] ?? "#171612");
    ctx.fillStyle = halo;
    ctx.fillRect(5, 56, 374, 385);
  }
  const fade = ctx.createLinearGradient(0, 321, 0, 458);
  fade.addColorStop(0, (photo?.mount[1] ?? "#141311") + "00");
  fade.addColorStop(.9, photo?.mount[1] ?? "#181612");
  ctx.fillStyle = fade;
  ctx.fillRect(4, 321, 376, 137);
  ctx.strokeStyle = photo?.border ?? tint + "84";
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 5.5, 373, 533);
  ctx.beginPath();
  ctx.moveTo(24, 53.5); ctx.lineTo(360, 53.5);
  ctx.moveTo(24, 510.5); ctx.lineTo(360, 510.5);
  ctx.stroke();
  const fonts = getComputedStyle(document.documentElement);
  ctx.fillStyle = photo?.label ?? "#e6d4b6";
  ctx.font = `500 15px ${fonts.getPropertyValue("--av-font-sans")}`;
  ctx.fillText(label, 24, 35, 324);
  ctx.fillStyle = photo?.title ?? "#eee8d9";
  ctx.font = `600 31px ${fonts.getPropertyValue("--av-font-sans")}`;
  ctx.fillText(course.title, 23, 487, 335);
}

export function createCourseOrbit(canvas: HTMLCanvasElement, onTextureUpdate: () => void) {
  const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || window.matchMedia("(pointer: coarse)").matches;
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: !lowPower, powerPreference: "low-power" });
  if (!gl) return null;
  const cards = pipeline(gl, cardVertex, cardFragment, ["uView", "uCenter", "uRotation", "uPointer", "uFocus", "uTime", "uMotion", "uScale", "uCover", "uSheenStart", "uSheenEnd"]);
  const card = geometry(gl, cardGeometry(), [3, 2, 1]);
  const trail = pipeline(gl, lineVertex, lineFragment, ["uView", "uCenter", "uPosition", "uMotion"]);
  const orbit: number[] = [];
  for (let i = 0; i <= 128; i++) {
    const angle = i * tau / 128;
    orbit.push(Math.sin(angle) * 8.35, -2.69 - Math.sin(angle) * .3, Math.cos(angle) * 4.55, angle);
  }
  const track = geometry(gl, orbit, [3, 1]);
  const scratch = document.createElement("canvas");
  scratch.width = 384;
  scratch.height = 544;
  const covers = new Map<string, Cover>();
  const matrix = new Float32Array(9);
  let width = 1, height = 1;
  let resolution = 1;
  let hits: Hit[] = [];
  let disposed = false;

  function load(course: GalleryCourse) {
    if (covers.has(course.id)) return;
    const texture = gl!.createTexture();
    if (!texture) return;
    function upload(image?: HTMLImageElement) {
      if (disposed || gl!.isContextLost()) return;
      paintCover(scratch, course, image);
      gl!.bindTexture(gl!.TEXTURE_2D, texture);
      gl!.pixelStorei(gl!.UNPACK_FLIP_Y_WEBGL, true);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, scratch);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
      gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
      gl!.generateMipmap(gl!.TEXTURE_2D);
    }
    const image = new window.Image();
    covers.set(course.id, { texture, image });
    upload();
    image.onload = () => { upload(image); onTextureUpdate(); };
    if (course.photo) image.src = course.photo.src;
  }

  return {
    lowPower,
    preload(courses: GalleryCourse[]) {
      const immediate = courses.slice(0, 5);
      immediate.forEach(load);
      const rest = courses.slice(5);
      if (!rest.length) return;
      let cursor = 0;
      const stepLoad = () => {
        if (disposed || gl!.isContextLost()) return;
        const batch = rest.slice(cursor, cursor + 3);
        batch.forEach(load);
        cursor += batch.length;
        if (cursor < rest.length) {
          if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(stepLoad, { timeout: 600 });
          } else {
            window.setTimeout(stepLoad, 120);
          }
        }
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(stepLoad, { timeout: 400 });
      } else {
        window.setTimeout(stepLoad, 120);
      }
    },
    resize(quality = resolution) {
      resolution = quality;
      const bounds = canvas.getBoundingClientRect();
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      const scale = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 1.6, Math.sqrt(2500000 / (width * height))) * resolution;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(courses: GalleryCourse[], position: number, time: number, pointerX: number, pointerY: number, velocity: number) {
      const aspect = width / height;
      const small = width < 700;
      const camera = 22.2;
      const fy = small ? 3.06 : 3.28;
      const fx = fy / aspect;
      const shiftX = (small ? .08 : 2.1) - pointerX * .35;
      const shiftY = (small ? .49 : .54) - pointerY * .24;
      const strength = Math.min(1, Math.abs(velocity) * .35);
      const positions: Hit[] = [];
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      if (courses.length > 1) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(trail.program);
        gl.bindVertexArray(track.vao);
        gl.uniform3f(trail.uniforms.uView, fx, fy, camera);
        gl.uniform2f(trail.uniforms.uCenter, shiftX, shiftY);
        gl.uniform1f(trail.uniforms.uPosition, position * .26);
        gl.uniform1f(trail.uniforms.uMotion, strength);
        gl.drawArrays(gl.LINE_STRIP, 0, track.count);
        gl.disable(gl.BLEND);
      }
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(cards.program);
      gl.bindVertexArray(card.vao);
      const u = cards.uniforms;
      gl.uniform3f(u.uView, fx, fy, camera);
      gl.uniform1i(u.uCover, 0);
      gl.uniform2f(u.uPointer, pointerX, pointerY);
      gl.uniform1f(u.uTime, time);
      gl.uniform1f(u.uMotion, strength);
      const length = courses.length;
      const step = tau / Math.max(1, length);
      const nearToFar = courses.map((course, index) => ({
        course, index, distance: ((index - position + length * 1.5) % length + length) % length - length * .5,
      })).sort((a, b) => Math.abs(a.distance) - Math.abs(b.distance));
      nearToFar.forEach(({ course, index, distance }) => {
        if (!covers.has(course.id)) load(course);
        const texture = covers.get(course.id)?.texture;
        if (!texture) return;
        const angle = distance * step;
        const sine = Math.sin(angle), cosine = Math.cos(angle);
        const focus = Math.exp(-Math.abs(distance) * 1.8);
        const artId = courseArt(course.id).order % 20 || 0;
        const variation = Math.sin(artId * 2.4 + .8);
        const x = shiftX + sine * (small ? 7.45 : 8.05) + Math.sin(angle * 2) * .27;
        const y = shiftY - sine * 1.14 + Math.sin(angle * 2 + .2) * .59 + variation * .62 * (1 - focus) + focus * .19;
        const z = cosine * 5.25 - sine * .66 + focus * (small ? 1.65 : 1.16);
        const scale = (small ? .72 : 1.0) * (.96 + focus * .14);
        rotation(matrix, angle * (small ? .54 : .76) - (small ? .06 : .11) + variation * (small ? .07 : .13) * (1 - focus) + pointerX * .11 * focus,
          -.07 - sine * (small ? .14 : .20) + pointerY * .12 * focus, -.058 - sine * (small ? .1 : .16) + variation * (small ? .05 : .10) * (1 - focus));
        gl.uniform3f(u.uCenter, x, y, z);
        gl.uniformMatrix3fv(u.uRotation, false, matrix);
        gl.uniform1f(u.uFocus, focus);
        gl.uniform1f(u.uScale, scale);
        const [sheenStart, sheenEnd] = course.photo?.reflection ?? originalReflection;
        gl.uniform3f(u.uSheenStart, sheenStart[0], sheenStart[1], sheenStart[2]);
        gl.uniform3f(u.uSheenEnd, sheenEnd[0], sheenEnd[1], sheenEnd[2]);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.drawArrays(gl.TRIANGLES, 0, card.count);
        const points = [-1, -1, 1, -1, 1, 1, -1, 1];
        for (let j = 0; j < points.length; j += 2) {
          const horizontal = points[j] * halfWidth * scale;
          const vertical = points[j + 1] * halfHeight * scale;
          const depth = camera - (z + matrix[2] * horizontal + matrix[5] * vertical);
          points[j] = (1 + (x + matrix[0] * horizontal + matrix[3] * vertical) * fx / depth) * width / 2;
          points[j + 1] = (1 - (y + matrix[1] * horizontal + matrix[4] * vertical) * fy / depth) * height / 2;
        }
        positions.push({ index, z, points });
      });
      hits = positions.sort((a, b) => b.z - a.z);
    },
    hit(x: number, y: number) {
      return hits.find(({ points }) => {
        let sign = 0;
        for (let i = 0; i < 8; i += 2) {
          const j = (i + 2) % 8;
          const cross = (points[j] - points[i]) * (y - points[i + 1]) - (points[j + 1] - points[i + 1]) * (x - points[i]);
          const side = Math.sign(cross);
          if (side && sign && side !== sign) return false;
          if (side) sign = side;
        }
        return true;
      })?.index;
    },
    dispose() {
      disposed = true;
      covers.forEach(({ image, texture }) => { image.onload = null; gl.deleteTexture(texture); });
      for (const item of [card, track]) { gl.deleteBuffer(item.buffer); gl.deleteVertexArray(item.vao); }
      gl.deleteProgram(cards.program);
      gl.deleteProgram(trail.program);
    },
  };
}
