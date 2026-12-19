import { environments } from "../experiments/professional";
import { practiceName } from "@/lib/experiments/inquiryThemes";
import { notFound } from "next/navigation";
import Link from "next/link";
import { LocalIcon as Icon } from "@/components/LocalIcon";
import { TopicTextbook } from "@/app/knowledge/ResourceReader";
import { LessonCode } from "@/app/knowledge/LessonCode";
import { knowledgeHref } from "@/app/knowledge/resources";
import { getDeepLesson } from "@/content/lessons/index";
import { DeepStudyLesson } from "./DeepStudyLesson";
import { LessonTutor } from "./LessonTutor";
import { updateStudyReading } from "./actions";
import { KnowledgeReadingActions, KnowledgeTeaching } from "@/components/KnowledgeTeaching";
import { getKnowledgeTopic, type KnowledgeEntry } from "@/lib/knowledge";
import { labsForTopic } from "@/lib/experimentCatalog";
import { courseMaterialsHref, textbookHref, topicLabHref } from "@/lib/courseRoutes";
import { courseForTopic, readingsForTopic } from "@/lib/learningCatalog";
import { evidenceLabels, experimentEvidence } from "@/lib/experiments/evidence";
import { platformAIConfigured } from "@/lib/server/aiProvider";
import { getRuntimeRun, getExperimentRun, type ExperimentRun, type LearningProgress } from "@/lib/server/experimentRecords";
import { getStudyReadings } from "@/lib/server/studyMaterials";

function SortBars({ label, values }: { label: string; values: readonly number[] }) {
  const max = Math.max(1, ...values.map(Math.abs));
  return <div className="study-bars-row">
    <strong>{label}</strong>
    <ol aria-label={`${label} · ${values.join("、")}`}>
      {values.map((value, index) => <li key={index} data-negative={value < 0}>
        <span><i style={{ height: `${Math.abs(value) / max * 49}%` }} /></span>
        <small>{value}</small>
      </li>)}
    </ol>
  </div>;
}

function RunFigure({ run }: { run: ExperimentRun }) {
  const { results } = run;
  const evidence = Object.entries(experimentEvidence(results));
  const sorting = "kind" in results && results.kind === "sorting" ? results : null;
  return <figure className="study-result-figure">
    <figcaption>本轮实验结果</figcaption>
    {sorting && "values" in run.session.config && <div className="study-bars">
      <SortBars label="输入" values={run.session.config.values} />
      <SortBars label="排序后" values={sorting.bubble.sorted} />
    </div>}
    <dl>{evidence.map(([id, value]) => <div key={id}><dt>{evidenceLabels[id] ?? id}</dt><dd>{value}</dd></div>)}</dl>
    <Link className="catalog-direct" href={`/experiments/runs/${run.id}`}>回放本轮实验</Link>
  </figure>;
}

export async function StudyTopicReader({ entry, progress, toTopic, runId, inCourse = false }: {
  entry: KnowledgeEntry; runId?: string; progress: LearningProgress; toTopic: (entry: KnowledgeEntry) => string; inCourse?: boolean;
}) {
  const { course, chapter, topic } = entry;
  const program = courseForTopic(entry);
  const latest = progress.byTopic[topic.id]?.latest;
  const selectedRun = runId ?? latest?.id;
  const [saved, readings] = await Promise.all([
    selectedRun ? getExperimentRun(selectedRun) : null,
    getStudyReadings(readingsForTopic(topic.id), true),
  ]);
  const observed = selectedRun && !saved ? await getRuntimeRun(selectedRun) : null;
  if (runId && (saved ?? observed)?.topicId !== topic.id) notFound();
  const run = saved?.topicId === topic.id ? saved : null;
  const lesson = getDeepLesson(topic.id);
  const reference = topic.teaching?.reference;
  const teaching = topic.teaching && { ...topic.teaching, reference: undefined };
  const TopicTitle = inCourse ? "h3" : "h5";
  return <article className="study-chapter knowledge-reading study-topic-reader" id="knowledge-topic" aria-labelledby="study-topic-title">
    <header className="knowledge-reading-head">
      <p className="knowledge-trail">{course.title} / {chapter.title}{topic.difficulty && ` · ${topic.difficulty}`}</p>
      <TopicTitle id="study-topic-title" tabIndex={-1}>{topic.title}</TopicTitle>
      <p>{topic.summary}</p>
      <KnowledgeReadingActions topic={topic} read={progress.readTopics.has(topic.id)}
        updateReading={updateStudyReading.bind(null, topic.id)} />
    </header>
    {readings.primary ? <TopicTextbook resource={readings.primary}
      course={program?.materials.includes(readings.primary.id) ? program.id : undefined} />
      : readings.unavailable ? <p className="knowledge-trail">教材暂时读不到，以下为本站讲义与练习。</p>
      : !lesson && topic.sections.length === 0 ? <p className="knowledge-trail">本知识点暂无可读教材。</p> : null}
    {readings.available.slice(readings.primary ? 1 : 0).map(reading =>
      <p key={textbookHref(reading)} className="av-reading">
        <Link href={textbookHref(reading, program?.materials.includes(reading.source) ? program.id : undefined)}>{reading.book} · {reading.title}</Link>
      </p>)}
    <p className="knowledge-trail">本站讲义与练习</p>
    {reference && !lesson && <section className="study-notation" aria-label={reference.kind === "code" ? "代码片段" : "关键公式"}>
      <h6>{reference.kind === "code" ? "代码片段" : "关键公式"}</h6>
      {reference.kind === "code" ? <LessonCode body={reference.text} language="" /> :
        <pre className="knowledge-reference" tabIndex={0}><code>{reference.text}</code></pre>}
    </section>}
    {run && <RunFigure run={run} />}
    {observed?.topicId === topic.id && <Link className="catalog-direct" href={"/experiments/runs/"+observed.id}>回看本轮观测</Link>}
    {lesson ? <DeepStudyLesson entry={entry} lesson={lesson} progress={progress} toTopic={toTopic} /> : <>
    {topic.sections.map(({ title, paragraphs }) => <section className="knowledge-copy" key={title}>
      <h6>{title}</h6>
      {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
    </section>)}
    <KnowledgeTeaching topic={{ ...topic, teaching }} />
    <div className="deep-lesson"><LessonTutor topicId={topic.id}
      returnTo={toTopic(entry).replace("#knowledge-topic", "#lesson-tutor")}
      hasCode={reference?.kind === "code"} platformConfigured={platformAIConfigured()}
      attempts={Object.values(progress.practice[topic.id] ?? {})} /></div>
    </>}
    {(Object.entries(environments).some(([, env]) => env.path && env.topic === topic.id) || labsForTopic(topic.id).length > 0) && (
      <section className="study-lab-list" aria-label="相关实验">
        <h6>相关实验</h6>
        <ul>
          {Object.entries(environments).filter(([, env]) => env.path && env.topic === topic.id).map(([space, env]) => (
            <li key={space}>
              <Link className="study-lab-row" href={"/experiments/room/" + space + "?mode=explore"}>
                <div className="study-lab-row-copy">
                  <strong>{practiceName(space, false)} · {env.name}</strong>
                  <span>自由修改参数并观察变化。</span>
                </div>
                <Icon icon="lucide:arrow-up-right" width={16} aria-hidden="true" />
              </Link>
            </li>
          ))}
          {labsForTopic(topic.id).map(lab => {
            const link = topic.experiments.find(x => x.engineId === lab.id);
            return (
              <li key={lab.id}>
                <Link className="study-lab-row" href={topicLabHref(lab.route, topic.id)}>
                  <div className="study-lab-row-copy">
                    <strong>{link?.label ?? "进入 " + lab.title}</strong>
                    <span>{link?.prompt ?? lab.description}</span>
                  </div>
                  <Icon icon="lucide:arrow-up-right" width={16} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    )}
    {!!topic.relatedTopicIds?.length && <section className="study-topic-related">
      <h6>接着读</h6>
      {topic.relatedTopicIds.map((id) => {
        const related = getKnowledgeTopic(id);
        return related && <Link className="catalog-direct" key={id} href={toTopic(related)}>{related.topic.title}</Link>;
      })}
    </section>}
    <footer className="knowledge-sources">
      <h6>参考资料</h6>
      <ul>{topic.sources.map(({ title, href }) => <li key={href}><a className="catalog-direct" href={href}>{title}</a></li>)}</ul>
      <div className="study-topic-links">
        <Link className="av-pill-btn av-pill-secondary" href={`/ai-tutor?${new URLSearchParams({ topic: topic.id, ...((run || observed) && { runId: (run || observed)!.id }) })}`}>
          <Icon icon="lucide:message-square" width={15} aria-hidden="true" /> 问 AI 助教
        </Link>
        <Link className="av-pill-btn av-pill-secondary" href={program ? courseMaterialsHref(program.id) : knowledgeHref({ q: "", subject: "", kind: "", page: 1 })}>
          <Icon icon="lucide:book-open" width={15} aria-hidden="true" /> 教材目录
        </Link>
      </div>
    </footer>
  </article>;
}
