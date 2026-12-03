import { antialias, focus, occlusion, ssr } from "./graphicsPostProcessing";
import { cloud, decal, iso, lod } from "./graphicsResearchGeometry";
import { compute, fluid } from "./graphicsComputeScenes";
import * as reused from "./graphicsReuseScenes";
import * as second from "./secondGeometryScenes";
import {finalPostScenes} from "./finalPostScenes";
import {capstonePostScenes} from "./capstonePostScenes";

export const researchScenes = { antialias, focus, occlusion, ssr, cloud, decal, iso, lod, compute, fluid, ...reused, ...second, ...finalPostScenes, ...capstonePostScenes, mobius:second.mobiusBand, klein:second.kleinBottle };
