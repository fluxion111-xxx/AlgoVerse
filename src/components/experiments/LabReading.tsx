import Link from "next/link";
import { courseMaterialsHref, textbookHref } from "@/lib/courseRoutes";
import { getExperimentEngine, type EngineId } from "@/lib/experimentEngines";
import { experimentReviewTopics } from "@/lib/knowledge";
import { courseForTopic, courseTopicHref, readingsForTopic } from "@/lib/learningCatalog";
import { getStudyReadings } from "@/lib/server/studyMaterials";

const comparisonTasks: Partial<Record<EngineId, string>> = {
  sorting: "输入 1,2,3,4,5。再试 5,4,3,2,1。比较两种排序的比较次数。",
  "page-replacement": "页框先设 3，再设 4。输入 1,2,3,4,1,2,5,1,2,3,4,5。对比 FIFO 和 LRU 缺页。",
  "tcp-congestion": "保留默认快速恢复。再用 timeout 换掉三次 dup。对比减窗与恢复。",
  "memory-visualization": "先跑阶乘 3，再跑阶乘 5。对比峰值栈深。",
  "b-plus-tree": "先查窄区间，再扩大范围。对比命中键和叶节点数。",
  "knn-classification": "固定样本和查询点。把 K 从 1 改成 3。核对前三个邻居。",
};

export async function LabReading({ engineId, topicId }: { engineId: EngineId; topicId?: string }) {
  const topics = experimentReviewTopics(engineId, topicId);
  const entry = topics[0];
  if (!entry) return null;
  const { available } = await getStudyReadings(readingsForTopic(entry.topic.id));
  const course = courseForTopic(entry);
  const engine = getExperimentEngine(engineId);
  const exercise = engine && "curriculum" in engine ? engine.curriculum.alternateTrial : comparisonTasks[engineId];
  return <div>
    <nav className="av-reading" aria-label="实验学习资料">
      <Link href={courseTopicHref(entry)}>知识点 · {entry.topic.title}</Link>
      {topics.slice(1).map(item => <Link key={item.topic.id} href={courseTopicHref(item)}>{item.topic.title}</Link>)}
      {available.map(reading => <Link key={textbookHref(reading)}
        href={textbookHref(reading, course?.materials.includes(reading.source) ? course.id : undefined)}>教材 · {reading.title}</Link>)}
      {!available.length && course && <Link href={courseMaterialsHref(course.id)}>课程教材</Link>}
    </nav>
    {exercise && <p>{exercise}</p>}
  </div>;
}
