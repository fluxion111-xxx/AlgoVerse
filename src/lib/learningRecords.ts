export const learningRecordsHref = "/knowledge?panel=learning";

type LearningLink = { title: string; href: string; course: string; chapter: string };

export type LearningRecords = {
  recent: (LearningLink & { at?: string; activity: string })[];
  progress: { id: string; title: string; href: string; studied: number; total: number }[];
  courseCount: number;
  resume?: LearningLink & { program: string; review: boolean };
  mistakes: { id: string; course: string; title: string; prompt: string; href: string; at?: string }[];
  mistakeCount: number;
};
