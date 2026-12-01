import { courseMaterialsHref } from "@/lib/courseRoutes";

export type Subject = { id: string; title: string };
export type ResourceKind = "textbook" | "lab" | "project" | "index" | "notebook" | "code";
export type ResourceFilters = { q: string; subject: string; kind: string; page: number; course?: string };
export type Counted<T> = T & { count: number };

export const kindLabels: Record<ResourceKind, string> = {
  textbook: "教材", lab: "练习与实训", project: "项目", index: "索引", notebook: "Notebook", code: "代码示例",
};

export type LearningCourse = { id: string; title: string };

export type ResourceMetadata = {
  title: string;
  originalTitle?: string;
  language: string;
  originalUrl: string;
  sourceUrl: string;
  edition?: string;
  editionUrl?: string;
  credits: string[];
  license: string;
  licenseUrl: string;
  licenseText?: string;
  codeLicense?: string;
  codeLicenseUrl?: string;
  format?: string;
  nonCommercial?: boolean;
  linkOnly?: boolean;
  originalPdf?: string;
  rightsNotes?: string[];
  datasets?: { name: string; url: string; license?: string; credits?: string; note?: string; mirroredFiles?: string[] }[];
};

export type ResourceSummary = {
  id: string;
  kind: ResourceKind;
  revision: string;
  subjects: Subject[];
  catalog_subjects?: Subject[];
  metadata: ResourceMetadata;
  chapter_count: number;
  matches: Pick<Chapter, "path" | "title">[];
};

export type Catalog = {
  resources: ResourceSummary[];
  subjects: Counted<Subject>[];
  kinds: Counted<{ id: ResourceKind }>[];
  catalog_total: number;
  course_total: number;
  textbook_total: number;
  courses: (LearningCourse & { material_count: number; textbook_count: number; first_source: string; description?: string;
    chapter_count?: number; preview_chapters?: { key: string; title: string }[] })[];
  selectedSubject?: string;
  total: number;
  page: number;
  size: number;
};

export type Chapter = { path: string; title: string; original_title?: string; source_url: string; reader_label?: string; reader_labels?: string[] };
type Notebook = { language: string; cells: { type: "markdown" | "code" | "raw"; body: string }[] };
export type ImageReference = { reference: string; path?: string; externalUrl?: string; alt?: string; sha256?: string;
  repositoryPath?: string; reason?: "source-link" | "missing-in-revision" };
export type Attachment = { path: string; kind: "image" | "code" | "companion"; license: string; media_type: string };
export type ReviewedParagraph = { original: string; chinese: string; occurrence: number; total: number };
export type ChapterBody = Chapter & { body: string; sha256: string; presentation?: string; images: ImageReference[]; structure?: Notebook;
  bookdown_tables?: Record<string, string>;
  chinese_body?: string; chinese_structure?: Notebook; chinese_heading_ids?: Record<string, string[]>; chinese_processor?: string;
  chinese_reading_structure?: Notebook; teaching_reading_structure?: Notebook;
  inline_template?: boolean;
  reading_license?: { license: string; url: string };
  bilingual_reading?: ReviewedParagraph[];
  source_reviewed?: boolean;
  lesson_notice?: { message: string; path?: string; label?: string };
  translation_fallbacks?: number;
  teaching_reading?: string; chinese_reading?: string; reading_edits?: string };
export type ResourceDetail = Omit<ResourceSummary, "matches" | "chapter_count"> & {
  repository: string;
  chapter: ChapterBody;
  chapter_parts?: ChapterBody[];
  chapter_aliases?: Record<string, string>;
  requested_part?: string;
  chapter_contents?: Pick<Chapter, "path" | "title" | "source_url">[];
  chapters: Chapter[];
  files: Attachment[];
  courses: LearningCourse[];
  related: { id: string; kind: ResourceKind; title: string }[];
  lessons: { title: string; href: string }[];
  studyChapters: { title: string; href: string }[];
  chapterExperiments: { id: string; title: string; route: string }[];
  experiments: { id: string; title: string; route: string }[];
};

export function knowledgeHref({ q, subject, kind, page, course }: ResourceFilters, source?: string, chapter?: string) {
  if (course && source) return courseMaterialsHref(course, source, chapter);
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (subject) params.set("subject", subject);
  if (kind) params.set("kind", kind);
  if (course) params.set("course", course);
  if (page > 1) params.set("page", String(page));
  if (source) params.set("source", source);
  if (source && chapter) params.set("chapter", chapter);
  return params.size ? `/knowledge?${params}` : "/knowledge";
}

export function resourceFileHref(source: string, file: string) {
  return `/api/resources?${new URLSearchParams({ source, file })}`;
}

export function externalHref(value?: string) {
  try {
    if (!value) return;
    const url = new URL(value);
    if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
  } catch { return; }
}

export function languageLabel(code: string) {
  return ({ "zh-CN": "简体中文", "zh-TW": "繁体中文", en: "英文" } as Record<string, string>)[code] ?? code;
}
