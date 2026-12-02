import { pathfindingEngine, registeredEngines } from "./experimentEngines";
import { experimentDomains } from "./experiments/engine";

// Existing bookmarks and schema validators use these historical domain IDs.
export const pathfindingRoute = pathfindingEngine.route;
export type Course = { slug: keyof typeof experimentDomains; title: string; experiments: {href: string}[] };
export const courses: readonly Course[] = (Object.keys(experimentDomains) as Course["slug"][]).map(slug => ({
  slug,
  title: experimentDomains[slug],
  experiments: registeredEngines.filter(engine => engine.domain === slug).map(engine => ({href: engine.route})),
}));
export const getCourse = (slug: string) => courses.find(course => course.slug === slug);
