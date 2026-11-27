import Link from "next/link";
import { getArloIntegration } from "@/lib/arloIntegration";
import { LessonTutor as LegacyLessonTutor } from "./LegacyLessonTutor";

type Props = { topicId: string; returnTo: string; platformConfigured: boolean; attempts: readonly boolean[]; hasCode: boolean };
export function LessonTutor(props: Props) {
  if (getArloIntegration().backend === "legacy") return <LegacyLessonTutor {...props} />;
  const query = new URLSearchParams({ topic: props.topicId });
  return <section className="lesson-tutor lesson-section" id="lesson-tutor" aria-labelledby="lesson-tutor-title">
    <h6 id="lesson-tutor-title">问阿洛</h6>
    <p>带上本节资料再聊。</p>
    <p>登录后上传上下文。</p>
    <Link className="catalog-jump" href={`/ai-tutor?${query}`}>打开阿洛</Link>
    <p>学习进度留在本站。</p>
  </section>;
}
