import Link from "next/link";
import ResourceReader from "@/app/knowledge/ResourceReader";
import { kindLabels } from "@/app/knowledge/resources";
import { NavigationLink } from "@/components/NavigationLink";
import { courseMaterialsHref, courseStudyHref, textbookHref } from "@/lib/courseRoutes";
import { courseTopicHref, learningCourses, readingsForChapter } from "@/lib/learningCatalog";
import { topicTouched } from "@/lib/learningPath";
import { knowledgeDomains } from "@/lib/knowledge";
import { getLearningProgress } from "@/lib/server/experimentRecords";
import { getCourseMaterial, getCourseMaterials, getStudyReadings } from "@/lib/server/studyMaterials";
import { CoursePanelError } from "./CoursePanelError";
import { MaterialAttachments, MaterialOutline } from "./MaterialOutline";
import { StudyDirectory } from "./StudyDirectory";
import { StudyTopicReader } from "./StudyTopicReader";
import "./course-study.css";

type Course = typeof learningCourses[number];
type Progress = Awaited<ReturnType<typeof getLearningProgress>>;

export function CourseDirectory() {
  const groups = [
    ...knowledgeDomains.map(({ id, title }) => ({
      id, title, courses: learningCourses.filter(course => !course.independent && course.syllabus[0]?.startsWith(id + "/")),
    })),
    { id: "independent", title: "独立专业课", courses: learningCourses.filter(course => course.independent) },
  ];
  return <section className="study-map editorial-frame" id="knowledge-map" aria-labelledby="knowledge-map-title">
    <header className="study-index-head">
      <h2 id="knowledge-map-title">课程目录</h2>
      <Link className="catalog-direct" href="/knowledge/study?map=1#knowledge-map">按领域找讲义</Link>
    </header>
    {groups.map(group => <section className="study-chapter" key={group.id}>
      <h3>{group.title}</h3>
      <ul className="study-topic-list">{group.courses.map(course => <li className="study-topic" key={course.id}>
        <Link href={courseStudyHref(course.id)}>{course.title}</Link>
      </li>)}</ul>
    </section>)}
  </section>;
}

function CourseOverview({ course, progress }: { course: Course; progress: Progress }) {
  const chapters = course.sections.flatMap(section => section.chapters);
  const topics = chapters.flatMap(chapter => chapter.lessons);
  const studied = topics.filter(({ topic }) => topicTouched(topic.id, progress)).length;
  const next = topics.find(({ topic }) => !topicTouched(topic.id, progress)) ?? topics[0];
  return <section aria-labelledby="course-overview-title">
    <header className="course-panel-head">
      <h2 id="course-overview-title">课程概览</h2>
      <p>{course.description}</p>
    </header>
    <div className="course-overview-summary">
      <section>
        <h3>学习目标</h3>
        <ul className="course-goals">{course.goals.map(goal => <li key={goal}>{goal}</li>)}</ul>
      </section>
      <section className="course-progress">
        <h3>课程进度</h3>
        <label htmlFor="course-progress-meter">已学习 {studied} / {topics.length} 个知识点</label>
        <progress id="course-progress-meter" value={studied} max={topics.length || 1} />
        <NavigationLink href="/knowledge/study#study-progress">查看学习记录</NavigationLink>
      </section>
    </div>
    <section className="course-structure">
      <div className="course-structure-heading">
        <h3>课程结构</h3><p>{chapters.length} 章 · {topics.length} 个知识点</p>
      </div>
      <ul className="course-structure-list">{course.sections.map(section => <li key={section.key}>
        <h4>{section.title}</h4><span>{section.chapters.length} 章</span>
        <ol className="course-numbered">{section.chapters.slice(0, 4).map(chapter => <li key={chapter.key}>
          <NavigationLink prefetch={false} href={courseStudyHref(course.id, chapter.key)}>{chapter.title}</NavigationLink>
        </li>)}</ol>
      </li>)}</ul>
    </section>
    {next && <NavigationLink className="course-primary-link" href={courseTopicHref(next)}>
      {studied ? "继续学习" : "开始学习"}
    </NavigationLink>}
  </section>;
}

export async function CourseStudy({ course, unit, topic, runId, materialsView, source, textbookChapter }: {
  course: Course; unit?: string; topic?: string; runId?: string; materialsView: boolean; source?: string; textbookChapter?: string;
}) {
  const chapters = course.sections.flatMap(section => section.chapters);
  const index = unit ? chapters.findIndex(chapter => chapter.key === unit) : -1;
  const chapter = chapters[index];
  const entry = topic ? chapter?.lessons.find(item => item.topic.id === topic) : chapter?.lessons[0];
  const invalid = materialsView ? Boolean(unit || topic || runId || (!source && textbookChapter))
    : Boolean(source || textbookChapter || (unit && !chapter) || (topic && !entry) || (runId && !topic));
  const [materials, materialResult, progress, readings] = await Promise.all([
    !invalid && materialsView && !source ? getCourseMaterials(course.id) : null,
    !invalid && materialsView && source ? getCourseMaterial(course.id, source, textbookChapter ?? "") : null,
    !invalid && !materialsView ? getLearningProgress() : null,
    !invalid && !materialsView && chapter ? getStudyReadings(readingsForChapter(chapter.key)) : null,
  ]);
  const book = materialResult?.resource;
  const overviewHref = courseStudyHref(course.id);
  const materialsHref = courseMaterialsHref(course.id);

  return <div className="editorial-home knowledge-center course-study">
    <a className="editorial-skip" href="#course-content">跳到正文</a>
    <main className="knowledge-frame" id="knowledge-map">
      <header className="course-heading" aria-labelledby="knowledge-map-title">
        <NavigationLink className="course-back" href="/knowledge#resource-results">← 返回全部课程</NavigationLink>
        <h1 id="knowledge-map-title">{course.title}</h1>
      </header>
      <div className="course-stage">
        <StudyDirectory chapter={book?.chapter.title ?? chapter?.title}>
          <nav className="course-commands" aria-label="课程导航">
            <NavigationLink href={overviewHref} aria-current={!materialsView && !unit ? "page" : undefined} data-study-chapter>课程概览</NavigationLink>
            <NavigationLink href={materialsHref} aria-current={materialsView ? "page" : undefined} data-study-chapter>教材与练习</NavigationLink>
          </nav>
          {book && <nav className="course-sidebar-book" aria-label="教材章节">
            <h2>{book.metadata.title}</h2>
            <MaterialOutline key={book.id + ":" + book.chapter.path} course={course.id} source={book.id}
              chapters={book.chapters} active={book.chapter.path} />
          </nav>}
          <nav className="course-syllabus" aria-label="课程章节">
            <h2>课程章节</h2>
            {course.sections.map(section => <div key={section.key} className="course-syllabus-section">
              {section.title !== course.title && section.title !== "课程章节" && <h3>{section.title}</h3>}
              <ol>{section.chapters.map(item => <li key={item.key}>
                <NavigationLink href={courseStudyHref(course.id, item.key)} prefetch={false} data-study-chapter
                  aria-current={!materialsView && item === chapter ? "location" : undefined}>{item.title}</NavigationLink>
                {!materialsView && item === chapter && item.lessons.length > 0 &&
                  <ul className="course-subtopics" aria-label="本章小节">{item.lessons.map(lesson => <li key={lesson.topic.id}>
                    <NavigationLink href={courseTopicHref(lesson)} prefetch={false} data-study-chapter
                      aria-current={lesson === entry ? "page" : undefined}>{lesson.topic.title}</NavigationLink>
                  </li>)}</ul>}
              </li>)}</ol>
            </div>)}
          </nav>
        </StudyDirectory>
        <div className="course-content" id="course-content" tabIndex={-1}>
          {invalid ? <CoursePanelError message="找不到这个课程内容。请从左侧重新选择。" /> : materialsView ? (
            book ? <ResourceReader key={book.id + ":" + book.chapter.path} resource={book} embedded
              filters={{ q: "", subject: "", kind: "", page: 1, course: course.id }} /> :
            <section id="course-textbooks" aria-labelledby="course-materials-title">
              <header className="course-panel-head"><h2 id="course-materials-title">教材与练习</h2>
                {!source && materials?.length ? <p>{materials.length} 份站内资源</p> : null}
              </header>
              {materialResult || materials === null ? <CoursePanelError retry={materialResult?.unavailable ?? true}
                message={materialResult && !materialResult.unavailable ? "找不到这个教材章节，或当前无法预览。" : "资源库暂不可用。"} /> :
                !materials.length ? <p>当前没有可读教材。</p> :
                  <ul className="course-materials">{materials.map(material => <li key={material.source}>
                    <header>
                      <div><p>{kindLabels[material.kind]}</p><h3>{material.title}</h3></div>
                      <NavigationLink className="course-outline-action" prefetch={false}
                        href={courseMaterialsHref(course.id, material.source)}>开始阅读</NavigationLink>
                    </header>
                    <MaterialOutline course={course.id} source={material.source} chapters={material.chapters} />
                    <MaterialAttachments source={material.source} files={material.files} />
                  </li>)}</ul>}
            </section>
          ) : chapter && progress ? <section aria-labelledby="study-chapter-title">
            <header className="course-panel-head">
              <h2 id="study-chapter-title">{chapter.title}</h2>
              <p>{chapter.coverage}</p>
            </header>
            {entry ? <StudyTopicReader entry={entry} progress={progress} inCourse runId={runId} toTopic={courseTopicHref} />
              : <p>本章讲义待补充。</p>}
            {readings?.available.length ? <section className="course-chapter-readings">
              <h3>本章配套阅读</h3>
              <ol className="course-numbered">{readings.available.map(reading => <li key={textbookHref(reading)}>
                <NavigationLink href={textbookHref(reading, course.materials.includes(reading.source) ? course.id : undefined)}>
                  {reading.book} · {reading.title}
                </NavigationLink>
              </li>)}</ol>
            </section> : readings?.unavailable && <CoursePanelError retry message="配套教材暂时读不到。" />}
            <nav className="course-chapter-turn" aria-label="相邻章节">
              {chapters[index - 1] && <NavigationLink prefetch={false} href={courseStudyHref(course.id, chapters[index - 1].key)}>
                上一章 · {chapters[index - 1].title}
              </NavigationLink>}
              {chapters[index + 1] && <NavigationLink prefetch={false} href={courseStudyHref(course.id, chapters[index + 1].key)}>
                下一章 · {chapters[index + 1].title}
              </NavigationLink>}
            </nav>
          </section> : progress && <CourseOverview course={course} progress={progress} />}
        </div>
      </div>
    </main>
  </div>;
}
