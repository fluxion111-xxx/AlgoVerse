import plan from "./flow-plan.json";
import { fetchExploreAsset } from "./exploreAssets";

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
  uniform float feather;
  uniform vec2 shadowSize;
  uniform bool useMotion;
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
  float shadowGradient(vec2 at, vec2 radii) {
    vec2 unrotated = mat2(0.992546, 0.121869, -0.121869, 0.992546) * at;
    return 0.6 * max(0.0, 1.0 - length(unrotated / radii) / (0.66 * 1.414214));
  }
  float blurredShadow(vec2 at) {
    // Keep the existing ellipse, -7deg angle and 6 CSS-pixel blur.
    vec2 offset = (at - vec2(0.52, 0.945)) * shadowSize;
    vec2 radii = vec2(0.38, 0.065) * shadowSize;
    float alpha = 0.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        float weight = float(x == 0 ? 4 : 1) * float(y == 0 ? 4 : 1) / 36.0;
        alpha += weight * shadowGradient(offset + vec2(float(x), float(y)) * 10.392305, radii);
      }
    }
    return alpha;
  }
  void main() {
    vec2 a = point;
    vec2 b = point;
    if (useMotion) {
      vec4 initial = vectors(point);
      a -= initial.xy * vectorScale * progress;
      b -= initial.zw * vectorScale * (1.0 - progress);
      // Re-sample at the estimated source position to follow moving edges.
      a = point - vectors(a).xy * vectorScale * progress;
      b = point - vectors(b).zw * vectorScale * (1.0 - progress);
    }
    vec4 color = mix(samplePose(firstImage, firstRect, a), samplePose(secondImage, secondRect, b), progress);
    // Match the two intersecting CSS fades in normalized plate coordinates.
    if (feather > 0.0) {
      if (point.y > 0.78) color.a += (1.0 - color.a) * blurredShadow(point);
      vec2 edge = clamp(min(point, 1.0 - point) / feather, 0.0, 1.0);
      color *= edge.x * edge.y;
    }
    gl_FragColor = color;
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
  const feather = gpu.getUniformLocation(program, "feather");
  const shadowSize = gpu.getUniformLocation(program, "shadowSize");
  const useMotion = gpu.getUniformLocation(program, "useMotion");
  gpu.uniform1i(gpu.getUniformLocation(program, "firstImage"), 0);
  gpu.uniform1i(gpu.getUniformLocation(program, "secondImage"), 1);
  gpu.uniform1i(gpu.getUniformLocation(program, "motion"), 2);
  gpu.uniform2f(gpu.getUniformLocation(program, "vectorScale"),
    1 / (plan.scale * plan.sourceWidth), 1 / (plan.scale * plan.sourceHeight));
  gpu.pixelStorei(gpu.UNPACK_COLORSPACE_CONVERSION_WEBGL, gpu.NONE);
  // Resting on a high-resolution pair must not evict the atlas textures
  // needed to start the next wheel notch.
  const atlases = new Map<ImageBitmap, WebGLTexture>();
  const stills = new Map<ImageBitmap, WebGLTexture>();
  const fields = new Map<number, WebGLTexture>();
  const decodedFields = new Map<number, ImageBitmap>();
  const loading = new Set<number>();
  const unavailable = new Set<number>();
  const controller = new AbortController();
  const maxAtlases = window.matchMedia("(max-width:759px)").matches ? 6 : 14;
  const fieldWindow = window.matchMedia("(max-width:759px)").matches ? 3 : 6;
  let primary = -1;
  let idleUpload: number | undefined;
  const pendingAtlases = new Set<ImageBitmap>();
  let deferNeighborFields = false;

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

  function uploadPose(bitmap: ImageBitmap, unit: number, full: boolean) {
    const images = full ? stills : atlases;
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
    if (images.size > (full ? 2 : maxAtlases)) release(images.keys().next().value!);
    return true;
  }

  function release(bitmap: ImageBitmap) {
    pendingAtlases.delete(bitmap);
    const texture = atlases.get(bitmap) ?? stills.get(bitmap);
    if (texture) gpu.deleteTexture(texture);
    atlases.delete(bitmap);
    stills.delete(bitmap);
  }

  function prepareAtlas(bitmap: ImageBitmap | undefined, deferNeighbors = false) {
    if (bitmap && !atlases.has(bitmap)) {
      pendingAtlases.add(bitmap);
      if (pendingAtlases.size > 4) {
        const oldest = pendingAtlases.values().next().value;
        if (oldest) pendingAtlases.delete(oldest);
      }
    }
    deferNeighborFields = deferNeighbors;
    queueIdleUpload();
  }

  function queueIdleUpload() {
    if ((pendingAtlases.size === 0 && (deferNeighborFields || decodedFields.size === 0)) || idleUpload !== undefined ||
        !window.requestIdleCallback) return;
    const prepare = (deadline: IdleDeadline) => {
      idleUpload = undefined;
      if (document.hidden || gpu.isContextLost()) return;
      if (deadline.timeRemaining() < 4) {
        queueIdleUpload();
        return;
      }
      const ready = pendingAtlases.values().next().value;
      if (ready) {
        pendingAtlases.delete(ready);
        if (!atlases.has(ready)) uploadPose(ready, 0, false);
        if (pendingAtlases.size > 0 || (!deferNeighborFields && decodedFields.size > 0)) queueIdleUpload();
        return;
      }
      const sheet = deferNeighborFields ? undefined : decodedFields.keys().next().value;
      if (sheet !== undefined) {
        installField(sheet);
        if (decodedFields.size > 0) queueIdleUpload();
      }
    };
    idleUpload = window.requestIdleCallback(prepare);
  }

  function installField(sheet: number) {
    const bitmap = decodedFields.get(sheet);
    if (!bitmap) return false;
    decodedFields.delete(sheet);
    try {
      const texture = upload(bitmap, 2);
      if (!texture) return false;
      fields.set(sheet, texture);
      return true;
    } finally {
      bitmap.close();
    }
  }

  function trim() {
    for (const [sheet, texture] of fields) {
      if (Math.abs(sheet - primary) <= fieldWindow) continue;
      gpu.deleteTexture(texture);
      fields.delete(sheet);
    }
    for (const [sheet, bitmap] of decodedFields) {
      if (Math.abs(sheet - primary) <= fieldWindow) continue;
      decodedFields.delete(sheet);
      bitmap.close();
    }
  }

  async function fetchField(sheet: number) {
    if (sheet < 0 || sheet > lastSheet || fields.has(sheet) || decodedFields.has(sheet) || loading.has(sheet) ||
        unavailable.has(sheet) || loading.size >= 3 || controller.signal.aborted) return;
    loading.add(sheet);
    try {
      const response = await fetchExploreAsset("/flow/" + sheet + ".png", {
        signal: controller.signal, cache: "force-cache", priority: sheet === primary ? "high" : "low",
      });
      if (!response.ok) throw new Error("Motion field unavailable");
      const bitmap = await createImageBitmap(await response.blob(), {
        premultiplyAlpha: "none", colorSpaceConversion: "none",
      });
      if (controller.signal.aborted || Math.abs(sheet - primary) > fieldWindow || gpu.isContextLost()) {
        bitmap.close();
        return;
      }
      decodedFields.set(sheet, bitmap);
      // Optional motion fields must not enqueue GPU work immediately beside
      // a pose draw. Keep them decoded until idle or until they are needed.
      if (sheet === primary) {
        if (installField(sheet)) onReady();
      } else queueIdleUpload();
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
    get available() { return !gpu.isContextLost(); },
    release,
    prepareAtlas,
    warm(a: number, b: number) {
      const index = pairs.get(a + "/" + b);
      if (index === undefined) return;
      const sheet = Math.floor(index / perSheet);
      if (sheet !== primary) {
        primary = sheet;
        trim();
      }
      if (!fields.has(sheet)) {
        installField(sheet);
        void fetchField(sheet);
      }
      // A neighbor may have been skipped while all decode slots were busy.
      // Retry as slots free up, even when the current field is already ready.
      void fetchField(sheet + 1);
      void fetchField(sheet - 1);
    },
    ready(a: number, b: number) {
      const index = pairs.get(a + "/" + b);
      return index !== undefined && fields.has(Math.floor(index / perSheet)) && !gpu.isContextLost();
    },
    render(first: ImageBitmap, rectA: Region, second: ImageBitmap, rectB: Region, a: number, b: number,
      mix: number, fullFirst: boolean, fullSecond: boolean, warp: boolean,
      edgeFeather: number, artWidth: number) {
      const index = pairs.get(a + "/" + b);
      const field = warp && index !== undefined ? fields.get(Math.floor(index / perSheet)) : undefined;
      if (!uploadPose(first, 0, fullFirst) || !uploadPose(second, 1, fullSecond)) return false;
      gpu.activeTexture(gpu.TEXTURE2);
      // Keep all sampler units complete even during the plain blend.
      gpu.bindTexture(gpu.TEXTURE_2D, field ?? (fullFirst ? stills : atlases).get(first)!);
      setRect(firstRect, rectA, first.width, first.height);
      setRect(secondRect, rectB, second.width, second.height);
      if (field && index !== undefined) {
        const tile = index % perSheet;
        setRect(motionRect, [tile % plan.columns * plan.width, Math.floor(tile / plan.columns) * plan.height,
          plan.width, plan.height], plan.width * plan.columns, plan.height * plan.rows);
      }
      gpu.uniform1i(useMotion, field ? 1 : 0);
      gpu.uniform1f(progress, mix);
      gpu.uniform1f(feather, edgeFeather);
      gpu.uniform2f(shadowSize, artWidth, artWidth * 1458 / 1600);
      gpu.drawArrays(gpu.TRIANGLE_STRIP, 0, 4);
      return true;
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onReady);
      controller.abort();
      if (idleUpload !== undefined) window.cancelIdleCallback(idleUpload);
      for (const texture of fields.values()) gpu.deleteTexture(texture);
      for (const bitmap of decodedFields.values()) bitmap.close();
      for (const texture of atlases.values()) gpu.deleteTexture(texture);
      for (const texture of stills.values()) gpu.deleteTexture(texture);
      gpu.deleteBuffer(quad);
      gpu.deleteProgram(program);
      gpu.getExtension("WEBGL_lose_context")?.loseContext();
      canvas.remove();
    },
  };
}
