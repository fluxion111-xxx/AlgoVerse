import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium } from "playwright-core";
import {secondGraphics} from "../src/lib/experiments/secondRoundGraphics.ts";
import {finalGraphics} from "../src/lib/experiments/finalGraphics.ts";
import {capstoneGraphics} from "../src/lib/experiments/capstoneGraphics.ts";

const base = "http://localhost:3000";
const room = `${base}/experiments/room/graphics`;
const browser = await chromium.launch({channel:"chrome",args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const context = await browser.newContext({viewport:{width:1200,height:820}});
await context.addCookies([{name:"av-room-language",value:"en",url:base}]);
await context.route("**/*",route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
const only = process.argv.slice(2);
const hashes = new Map();
const errors = [];

const iframeCases = {
  "camera-projection":["#lessonParameter input","415"], "camera-clip":["#lessonParameter input","415"],
  "plane-affine":["#translation","-23"], "curve-interpolation":["#parameter","62"], "particle-trajectories":["#parameter","18"],
  "render-depth-occlusion":["#render-depth"], "render-mirrored-winding":["#render-mirror"], "render-transform-composition":["#render-orbitFirst"],
  "render-texture-minification":["#render-mipmap"], "render-diffuse-normals":["#light-angle","-53"],
};
const inPage = {
  "render-indexed-mesh":["Subdivision","85","triangles"], "render-cull-triangle":["Reverse winding",null,"winding"],
  "render-alpha-composition":["Reverse draw order",null,"order"], "render-metal-surface":["Roughness","82","roughness"],
  "render-load-gltf":["Hide the roof node",null,"meshes"], "render-bezier-controls":["First control point","88","yHalf"],
  "render-shadow-maps":["Light elevation (°)","74","incidence"], "render-pbr-clearcoat":["Coat strength","0","clearcoat"],
  "render-particle-emitter-3d":["Cone half angle (°)","62","cone"], "render-noise-terrain":["Relief amplitude","3.4","peak"],
  "render-water-reflection":["Reflection distortion","12","distortion"], "render-skeletal-blend":["Bend clip weight","0.93","elbow"],
  "render-shader-displacement":["Displacement amplitude","0","amplitude"], "render-bloom-threshold":["Luminance threshold","2.8","threshold"],
  "render-cube-reflection":["Object azimuth (°)","-95","capturedAngle"], "render-instanced-grid":["Draw objects separately",null,"calls"],
  "render-hdr-exposure":["Exposure","2.3","exposure"],
  "render-path-convergence":["Max bounces","1","maxBounces"], "render-ssao-contact":["Show occlusion only",null,"viewChannel"],
  "render-focal-plane":["Focus distance","16","focusDistance"], "render-ssr-screen-reflection":["Show reflections only",null,"viewChannel"],
  "render-antialias-methods":["Method (0 none / 1 FXAA / 2 SSAA)","2","aaMethod"], "render-lod-switching":["Camera distance","27","triangles"],
  "render-marching-isosurface":["Isovalue","126","triangles"], "render-gpu-particle-fields":["Grid side","32","gpuParticles"],
  "render-cloud-transmittance":["Density","2.65","cloudDensity"], "render-fluid-projection":["Show velocity divergence",null,"viewChannel"],
  "render-projected-decal":["Projector width","2.3","triangles"],
  "render-local-clipping":["Plane offset","1.1","planeOffset"],
  "render-morph-blend":["Flatten weight","0.9","markY"],
  "render-quaternion-interpolation":["Interpolation","0.9","orientationGap"],
  "render-glass-transmission":["Thickness","2.8","glassThickness"],
  "render-alpha-mask-depth":["Alpha cutoff","0.9","alphaCutoff"],
  "render-instance-picking":["Ray horizontal","1.85","hitInstance"],
  "render-texture-wrap":["UV offset X","0.8","uvOffset"],
  "render-extrusion-bevel":["Bevel segments","7","triangles"],
  "render-bvh-ray-traversal":["Ray horizontal","3","candidateTriangles"],
  "render-frustum-culling":["Disable frustum culling",null,"calls"],
};
const advanced = new Set(Object.keys(inPage).slice(-21));
const expected = [...Object.keys(iframeCases),...Object.keys(inPage)];
const exact = value => new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`);

async function snapshot(canvas,id) {
  const clip=await canvas.evaluate(node=>{
    const r=node.getBoundingClientRect();
    return {x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height};
  });
  const image=await canvas.page().screenshot({clip,timeout:90000});
  const hash = createHash("sha256").update(image).digest("hex");
  if (id) {
    assert.equal(hashes.get(hash),undefined,`Identical initial canvas: ${id} and ${hashes.get(hash)}`);
    hashes.set(hash,id);
  }
  return image;
}

try {
  if (!only.length) {
    const page = await context.newPage();
    await page.goto(room,{waitUntil:"domcontentloaded",timeout:90000});
    await page.locator("[data-workspace-switch]").click();
    await page.locator("[data-room-library]").click();
    const list = page.locator(".room-library");
    const otherResearch = [...Object.values(secondGraphics), ...Object.values(finalGraphics), ...Object.values(capstoneGraphics)].map(lesson => lesson.id);
    const researchHeading = "Advanced rendering " + (advanced.size + otherResearch.length);
    await list.getByRole("heading",{name:researchHeading,exact:true}).waitFor();
    assert.deepEqual(await list.locator("h3").allTextContents(),["Rendering principles 14","Intermediate rendering 13",researchHeading]);
    assert.equal(await list.locator("img").count(),0,"The case index is text-only");
    assert.deepEqual((await list.locator("[data-task]").evaluateAll(links=>links.map(link=>link.dataset.task))).sort(),[...expected,...otherResearch].sort());
    await page.close();
  }
  for (const id of expected) {
    if (only.length && !only.includes(id) && !(only.includes("advanced") && advanced.has(id))) continue;
    const page = await context.newPage();
    page.setDefaultTimeout(32000);
    const broken = [];
    page.on("pageerror",error=>broken.push(error.message));
    page.on("console",message=>{
      if (/WebGLProgram.*error|FRAMEBUFFER_INCOMPLETE|gl\.INVALID|THREE\.WebGLRenderer: Error/i.test(message.text())) broken.push(message.text());
    });
    try {
      const start = performance.now();
      const response = await page.goto(`${room}/${id}`,{waitUntil:"domcontentloaded",timeout:90000});
      assert.equal(response.status(),200);
      const active = page.locator("[data-workbench-active]");
      await active.locator("[data-workspace-switch]:enabled").waitFor();
      if (iframeCases[id]) {
        const [selector,value] = iframeCases[id];
        const frame = active.frameLocator(".room-surface iframe");
        const canvas = frame.locator("canvas#canvas");
        await frame.locator("#render-reading").filter({hasText:/\S/}).waitFor();
        const ready = Math.round(performance.now()-start);
        const image = await snapshot(canvas,id);
        if (value) await frame.locator(selector).fill(value);
        else await frame.locator(selector).click();
        assert.notDeepEqual(await snapshot(canvas),image,"Controls must alter rendered pixels");
        console.log("PASS",id,ready,"ms to first reading");
      } else {
        const [label,value,key] = inPage[id];
        const canvas = active.locator(".render-studio canvas");
        const reading = active.locator(`[data-render-reading="${key}"] dd`);
        await reading.waitFor();
        const ready = Math.round(performance.now()-start);
        if (id === "render-path-convergence") await active.locator('[data-render-reading="actualSamples"] dd').filter({hasText:exact("8")}).waitFor();
        if (id === "render-fluid-projection") await active.locator('[data-render-reading="gpuSteps"] dd').filter({hasText:exact("24")}).waitFor();
        const before = await reading.innerText();
        const image = await snapshot(canvas,id);
        if (value) await active.getByLabel(label,{exact:true}).fill(value);
        else await active.getByRole("checkbox",{name:label,exact:true}).check();
        await reading.filter({hasNotText:exact(before)}).waitFor();
        if (id === "render-path-convergence") await active.locator('[data-render-reading="actualSamples"] dd').filter({hasText:exact("8")}).waitFor();
        if (id === "render-frustum-culling") {
          assert.deepEqual(await snapshot(canvas), image, "Culling changes submissions while preserving visible pixels");
          await active.getByLabel("Camera field of view",{exact:true}).fill("60");
          await active.locator('[data-render-reading="visibleBounds"] dd').waitFor();
          assert.notDeepEqual(await snapshot(canvas),image,"The camera still changes rendered pixels");
        } else if (id !== "render-instanced-grid") assert.notDeepEqual(await snapshot(canvas),image,"Controls must alter rendered pixels");
        if (id === "render-instanced-grid") assert.equal(await reading.innerText(),"100");
        await active.getByRole("button",{name:"Reset scene",exact:true}).click();
        await reading.filter({hasText:exact(before)}).waitFor();
        assert.ok((await canvas.boundingBox()).width > 620,"Desktop visualization must use the main workspace");
        if (["render-ssao-contact","render-cloud-transmittance","render-fluid-projection"].includes(id)) {
          await page.setViewportSize({width:390,height:844});
          const bounds = await canvas.boundingBox(), controls = await active.locator(".render-advanced aside").boundingBox();
          assert.ok(bounds.width < 391 && controls.y > bounds.y + bounds.height,"Mobile controls must follow the canvas");
        }
        console.log("PASS",id,ready,"ms to first reading");
      }
      assert.deepEqual(broken,[]);
    } catch(error) {
      console.error("FAIL",id,error.message,broken);
      errors.push(id);
    } finally { await page.close(); }
  }
  console.log(`${hashes.size} distinct default frames; failures: ${errors.join(", ") || "none"}`);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
