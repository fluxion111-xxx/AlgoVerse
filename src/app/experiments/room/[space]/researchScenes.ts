import { antialias, focus, occlusion, ssr } from "./graphicsPostProcessing";
import { cloud, decal, iso, lod } from "./graphicsResearchGeometry";
import { compute, fluid } from "./graphicsComputeScenes";
import * as reused from "./graphicsReuseScenes";

export const researchScenes = { antialias, focus, occlusion, ssr, cloud, decal, iso, lod, compute, fluid, ...reused };
