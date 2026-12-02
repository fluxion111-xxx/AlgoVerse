import { courseStudyHref } from "@/lib/courseRoutes";
import { courseForTopic, courseTopicHref, learningCourses } from "@/lib/learningCatalog";
import { collectLearningMistakes } from "@/lib/learningPath";
import type { KnowledgeEntry } from "@/lib/knowledge";
import type { LearningRecords } from "@/lib/learningRecords";
import { businessResponseHeaders as headers } from "@/lib/server/businessRequest";
import { getLearningActivity } from "@/lib/server/experimentRecords";

const syllabus = learningCourses.map(course => ({
  course,
  lessons: course.sections.flatMap(section => section.chapters.flatMap(chapter => chapter.lessons)),
}));

function topicLink(entry: KnowledgeEntry, course: string) {
  return { title: entry.topic.title, chapter: entry.chapter.title, course, href: courseTopicHref(entry) };
}

export async function GET() {
  try {
    const activity = await getLearningActivity();
    const { readTopics, practice, activityAt } = activity;
    const recent = syllabus.flatMap(({ course, lessons }) => lessons.flatMap(entry => {
      const { id } = entry.topic;
      const read = readTopics.has(id);
      const answered = Object.keys(practice[id] ?? {}).length > 0;
      if (!read && !answered) return [];
      const activity = read && answered ? "已读 · 已答题" : read ? "已读" : "已答题";
      return [{ entry, course, at: activityAt.get(id), activity }];
    })).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
    const studied = new Set(recent.map(({ entry }) => entry.topic.id));
    const latestByCourse = new Map<string, string>();
    for (const item of recent) {
      if (!latestByCourse.has(item.course.id)) latestByCourse.set(item.course.id, item.at ?? "");
    }
    const progress = syllabus.flatMap(({ course, lessons }) => {
      const count = lessons.filter(({ topic }) => studied.has(topic.id)).length;
      return count ? [{ id: course.id, title: course.title, href: courseStudyHref(course.id), studied: count, total: lessons.length }] : [];
    }).sort((a, b) => (latestByCourse.get(b.id) ?? "").localeCompare(latestByCourse.get(a.id) ?? ""));

    let resume: LearningRecords["resume"];
    const latest = recent[0];
    if (latest) {
      const lessons = syllabus.find(({ course }) => course.id === latest.course.id)?.lessons ?? [];
      const index = lessons.indexOf(latest.entry);
      const next = lessons.slice(index + 1).find(({ topic }) => !studied.has(topic.id))
        ?? lessons.find(({ topic }) => !studied.has(topic.id));
      resume = { ...topicLink(next ?? latest.entry, latest.course.title), program: latest.course.id, review: !next };
    }
    const mistakes = collectLearningMistakes(activity, entry => !!courseForTopic(entry));
    const records: LearningRecords = {
      recent: recent.slice(0, 6).map(item => ({ ...topicLink(item.entry, item.course.title), at: item.at, activity: item.activity })),
      progress, courseCount: syllabus.length, resume,
      mistakes: mistakes.slice(0, 20).map(({ entry, question, attemptedAt }) => ({
        id: entry.topic.id + ":" + question.exercise.id,
        course: courseForTopic(entry)!.title, title: entry.topic.title, prompt: question.exercise.prompt,
        href: courseTopicHref(entry).replace("#knowledge-topic", question.interactive ? "#lesson-exercise-" + question.exercise.id : "#knowledge-practice"),
        at: attemptedAt || undefined,
      })),
      mistakeCount: mistakes.length,
    };
    return Response.json(records, { headers });
  } catch {
    return Response.json({ error: "暂时读不到学习记录。" }, { status: 503, headers });
  }
}
