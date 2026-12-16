import plan from "./flow-plan.json";

type Region = [x: number, y: number, width: number, height: number];
const perSheet = plan.columns * plan.rows;
const pairs = new Map(plan.pairs.map(([a, b], index) => [a + "/" + b, index]));
const lastSheet = Math.floor((plan.pairs.length - 1) / perSheet);

const vertex = `
  attribute vec2 corner;
  varying vec2 point;
  void main() {
    point = vec2(corner.x + 1.0, 1.0 - corner.y) * 0.5;
    gl_Position = vec4(corner, 0.0, 1.0);
  }
`;

const fragment = `
  precision highp float;
  uniform sampler2D firstImage, secondImage, motion;
  uniform vec4 firstRect, secondRect, motionRect;
  uniform vec2 vectorScale;
  uniform float progress;
  varying vec2 point;

  vec4 vectors(vec2 at) {
    return texture2D(motion, motionRect.xy + clamp(at, 0.0, 1.0) * motionRect.zw)
      * 255.0 - 128.0;
  }
  vec4 samplePose(sampler2D image, vec4 rect, vec2 at) {
    if (any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) return vec4(0.0);
    vec4 color = texture2D(image, rect.xy + at * rect.zw);
    return vec4(color.rgb * color.a, color.a);
  }
  void main() {
    vec4 initial = vectors(point);
    vec2 a = point - initial.xy * vectorScale * progress;
    vec2 b = point - initial.zw * vectorScale * (1.0 - progress);
    // Re-sample the field at the estimated source position to avoid using
    // a neighboring part's motion at a moving edge.
    a = point - vectors(a).xy * vectorScale * progress;
    b = point - vectors(b).zw * vectorScale * (1.0 - progress);
    gl_FragColor = mix(samplePose(firstImage, firstRect, a), samplePose(secondImage, secondRect, b), progress);
  }
`;

export function poseMixer(width: number, height: number, onReady: () => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false, depth: false, stencil: false });
  if (!gl) return;
  const gpu = gl;
  canvas.addEventListener("webglcontextlost", onReady);
  const program = gpu.createProgram();
  if (!program) return;
  for (const [type, source] of [[gpu.VERTEX_SHADER, vertex], [gpu.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gpu.createShader(type);
    if (!shader) return;
    gpu.shaderSource(shader, source);
    gpu.compileShader(shader);
    gpu.attachShader(program, shader);
    gpu.deleteShader(shader);
  }
  gpu.linkProgram(program);
  if (!gpu.getProgramParameter(program, gpu.LINK_STATUS)) {
    gpu.deleteProgram(program);
    return;
  }
  gpu.useProgram(program);
  const quad = gpu.createBuffer();
  gpu.bindBuffer(gpu.ARRAY_BUFFER, quad);
  gpu.bufferData(gpu.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gpu.STATIC_DRAW);
  const corner = gpu.getAttribLocation(program, "corner");
  gpu.enableVertexAttribArray(corner);
  gpu.vertexAttribPointer(corner, 2, gpu.FLOAT, false, 0, 0);
  const firstRect = gpu.getUniformLocation(program, "firstRect");
  const secondRect = gpu.getUniformLocation(program, "secondRect");
  const motionRect = gpu.getUniformLocation(program, "motionRect");
  const progress = gpu.getUniformLocation(program, "progress");
  gpu.uniform1i(gpu.getUniformLocation(program, "firstImage"), 0);
  gpu.uniform1i(gpu.getUniformLocation(program, "secondImage"), 1);
  gpu.uniform1i(gpu.getUniformLocation(program, "motion"), 2);
  gpu.uniform2f(gpu.getUniformLocation(program, "vectorScale"),
    1 / (plan.scale * plan.sourceWidth), 1 / (plan.scale * plan.sourceHeight));
  gpu.pixelStorei(gpu.UNPACK_COLORSPACE_CONVERSION_WEBGL, gpu.NONE);
  const images = new Map<ImageBitmap, WebGLTexture>();
  const fields = new Map<number, WebGLTexture>();
  const loading = new Set<number>();
  const unavailable = new Set<number>();
  const controller = new AbortController();
  let primary = -1;

  function upload(bitmap: ImageBitmap, unit: number) {
    const texture = gpu.createTexture();
    if (!texture) return;
    gpu.activeTexture(gpu.TEXTURE0 + unit);
    gpu.bindTexture(gpu.TEXTURE_2D, texture);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_MIN_FILTER, gpu.LINEAR);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_MAG_FILTER, gpu.LINEAR);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_WRAP_S, gpu.CLAMP_TO_EDGE);
    gpu.texParameteri(gpu.TEXTURE_2D, gpu.TEXTURE_WRAP_T, gpu.CLAMP_TO_EDGE);
    gpu.texImage2D(gpu.TEXTURE_2D, 0, gpu.RGBA, gpu.RGBA, gpu.UNSIGNED_BYTE, bitmap);
    return texture;
  }

  function uploadPose(bitmap: ImageBitmap, unit: number) {
    const existing = images.get(bitmap);
    if (existing) {
      images.delete(bitmap);
      images.set(bitmap, existing);
      gpu.activeTexture(gpu.TEXTURE0 + unit);
      gpu.bindTexture(gpu.TEXTURE_2D, existing);
      return true;
    }
    const texture = upload(bitmap, unit);
    if (!texture) return false;
    images.set(bitmap, texture);
    if (images.size > 3) release(images.keys().next().value!);
    return true;
  }

  function release(bitmap: ImageBitmap) {
    const texture = images.get(bitmap);
    if (!texture) return;
    gpu.deleteTexture(texture);
    images.delete(bitmap);
  }

  function trim() {
    for (const [sheet, texture] of fields) {
      if (Math.abs(sheet - primary) <= 2) continue;
      gpu.deleteTexture(texture);
      fields.delete(sheet);
    }
  }

  async function fetchField(sheet: number) {
    if (sheet < 0 || sheet > lastSheet || fields.has(sheet) || loading.has(sheet) ||
        unavailable.has(sheet) || loading.size >= 3 || controller.signal.aborted) return;
    loading.add(sheet);
    try {
      const response = await fetch("/explore-v41/flow/" + sheet + ".png", {
        signal: controller.signal, cache: "force-cache", priority: sheet === primary ? "high" : "low",
      });
      if (!response.ok) throw new Error("Motion field unavailable");
      const bitmap = await createImageBitmap(await response.blob(), {
        premultiplyAlpha: "none", colorSpaceConversion: "none",
      });
      try {
        if (controller.signal.aborted || Math.abs(sheet - primary) > 2 || gpu.isContextLost()) return;
        const texture = upload(bitmap, 2);
        if (texture) {
          fields.set(sheet, texture);
          onReady();
        }
      } finally {
        bitmap.close();
      }
    } catch {
      if (!controller.signal.aborted) unavailable.add(sheet);
    } finally {
      loading.delete(sheet);
      if (primary !== sheet) void fetchField(primary);
    }
  }

  function setRect(location: WebGLUniformLocation | null, [x, y, w, h]: Region, width: number, height: number) {
    gpu.uniform4f(location, (x + 0.5) / width, (y + 0.5) / height, (w - 1) / width, (h - 1) / height);
  }

  return {
    canvas,
    release,
    warm(a: number, b: number) {
      const index = pairs.get(a + "/" + b);
      if (index === undefined) return;
      const sheet = Math.floor(index / perSheet);
      if (sheet === primary && fields.has(sheet)) return;
      primary = sheet;
      trim();
      void fetchField(sheet);
      void fetchField(sheet + 1);
      void fetchField(sheet - 1);
    },
    ready(a: number, b: number) {
      const index = pairs.get(a + "/" + b);
      return index !== undefined && fields.has(Math.floor(index / perSheet)) && !gpu.isContextLost();
    },
    render(first: ImageBitmap, rectA: Region, second: ImageBitmap, rectB: Region, a: number, b: number, mix: number) {
      const index = pairs.get(a + "/" + b);
      if (index === undefined) return false;
      const texture = fields.get(Math.floor(index / perSheet));
      if (!texture || !uploadPose(first, 0) || !uploadPose(second, 1)) return false;
      gpu.activeTexture(gpu.TEXTURE2);
      gpu.bindTexture(gpu.TEXTURE_2D, texture);
      setRect(firstRect, rectA, first.width, first.height);
      setRect(secondRect, rectB, second.width, second.height);
      const tile = index % perSheet;
      setRect(motionRect, [tile % plan.columns * plan.width, Math.floor(tile / plan.columns) * plan.height,
        plan.width, plan.height], plan.width * plan.columns, plan.height * plan.rows);
      gpu.uniform1f(progress, mix);
      gpu.drawArrays(gpu.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onReady);
      controller.abort();
      for (const texture of fields.values()) gpu.deleteTexture(texture);
      for (const texture of images.values()) gpu.deleteTexture(texture);
      gpu.deleteBuffer(quad);
      gpu.deleteProgram(program);
      gpu.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
