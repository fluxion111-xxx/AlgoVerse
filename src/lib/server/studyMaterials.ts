import "server-only";
import { headers } from "next/headers";
import { allowNonCommercialReading } from "./resourceAccess";
import { courseMaterials, publishedReadings, resourceDetails, resourcePool } from "./resourceCatalog";

export async function getCourseMaterials(course: string) {
  try {
    const db = resourcePool();
    if (db) return await courseMaterials(db, course, allowNonCommercialReading(await headers()));
  } catch {
    console.error("COURSE_MATERIALS_UNAVAILABLE");
  }
  return null;
}

export async function getCourseMaterial(course: string, source: string, chapter: string) {
  try {
    const db = resourcePool();
    if (db) {
      const resource = await resourceDetails(db, source, chapter, allowNonCommercialReading(await headers()));
      return { resource: resource?.courses.some(item => item.id === course) ? resource : null, unavailable: false };
    }
  } catch {
    console.error("COURSE_MATERIAL_UNAVAILABLE");
  }
  return { resource: null, unavailable: true };
}

export async function getStudyReadings(readings: Parameters<typeof publishedReadings>[1], includeBody = false) {
  if (!readings.length) return { available: [], primary: null, unavailable: false };
  try {
    const db = resourcePool();
    if (db) {
      const nonCommercial = allowNonCommercialReading(await headers());
      const available = await publishedReadings(db, readings, nonCommercial);
      const first = available[0];
      const primary = includeBody && first ? await resourceDetails(db, first.source, first.path, nonCommercial) : null;
      return { available, primary, unavailable: false };
    }
  } catch {
    console.error("STUDY_READINGS_UNAVAILABLE");
  }
  return { available: [], primary: null, unavailable: true };
}
