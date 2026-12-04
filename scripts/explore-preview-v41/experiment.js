// Run the original workbench builder. Checkpoints come directly from the tracer's sample counter.
import * as T from "three";
import { pathTracingScene } from "/workbench.js";
const renderer = new T.WebGLRenderer({
  canvas: document.querySelector("canvas"),
  preserveDrawingBuffer: true,
  antialias: true,
});
renderer.setSize(2200, 1460, false);
renderer.toneMapping = T.ACESFilmicToneMapping;
const scene = new T.Scene(),
  release = [];
const simulation = pathTracingScene({ scene, renderer, release });
const camera = new T.PerspectiveCamera(38, 1100 / 730, 0.05, 50);
camera.position.set(0.37, 2.85, 8.3);
camera.lookAt(0.0, 2.55, -0.84);
camera.updateMatrixWorld();
scene.updateMatrixWorld(true);
simulation.update({ first: 5, second: 256, toggle: true, revision: 1 });
window.sampleTo = async function (target) {
  const start = performance.now();
  while (performance.now() - start < 250000) {
    const result = simulation.render(camera, 2200, 1460);
    if (result.actualSamples >= target)
      return renderer.domElement.toDataURL().split(",")[1];
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  throw new Error("GPU sampling did not reach " + target);
};
window.studioReady = true;
