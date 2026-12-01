import type { PhotoCover } from "./coursePhotography";

export type GalleryCourse = {
  id: string;
  title: string;
  description: string;
  subject: string;
  chapters: number;
  href: string;
  photo?: PhotoCover;
};

// Cover order follows the two original art plates.
const covers = [
  ["data-structures-algorithms", "DATA STRUCTURES", "#bfa477"],
  ["python-programming", "PYTHON", "#a98554"],
  ["c-programming", "C PROGRAMMING", "#909693"],
  ["cpp-programming", "C++ PROGRAMMING", "#b1b0a8"],
  ["java-programming", "JAVA", "#ad7350"],
  ["operating-systems", "OPERATING SYSTEMS", "#868a87"],
  ["computer-networks", "NETWORKS", "#9eafa5"],
  ["database-systems", "DATABASE SYSTEMS", "#ac9783"],
  ["computer-organization", "COMPUTER ORGANIZATION", "#b0a289"],
  ["compiler-design", "COMPILER DESIGN", "#acab9b"],
  ["artificial-intelligence", "ARTIFICIAL INTELLIGENCE", "#a6a99a"],
  ["machine-learning", "MACHINE LEARNING", "#a8a073"],
  ["deep-learning", "DEEP LEARNING", "#a8a5a0"],
  ["software-engineering", "SOFTWARE ENGINEERING", "#ba997d"],
  ["web-development", "WEB DEVELOPMENT", "#a8aaa1"],
  ["linux-systems", "LINUX SYSTEMS", "#b99b69"],
  ["computer-security", "COMPUTER SECURITY", "#af866c"],
  ["distributed-systems", "DISTRIBUTED SYSTEMS", "#8f9e9a"],
  ["computer-graphics", "COMPUTER GRAPHICS", "#b5a286"],
  ["cloud-computing-virtualization", "CLOUD & VIRTUALIZATION", "#a5a6a0"],
] as const;

const art = new Map<string, { label: string; tint: string; order: number }>(
  covers.map(([id, label, tint], order) => [id, { label, tint, order }]),
);

export const coverUrl = (course: GalleryCourse) => course.photo?.src ?? `/knowledge/orbit/${course.id}.webp`;
export const courseArt = (id: string) => art.get(id) ?? { label: "", tint: "#aaa298", order: Infinity };
export const orbitOrder = (a: GalleryCourse, b: GalleryCourse) => courseArt(a.id).order - courseArt(b.id).order;

export function wrapIndex(index: number, count: number) {
  return count ? ((index % count) + count) % count : 0;
}

export function nearestStop(index: number, position: number, count: number) {
  return index + Math.round((position - index) / count) * count;
}
