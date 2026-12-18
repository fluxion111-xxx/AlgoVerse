import Link from "next/link";
import { LocalIcon as Icon } from "@/components/LocalIcon";

type Props = { topicId: string; returnTo: string; platformConfigured: boolean; attempts: readonly boolean[]; hasCode: boolean };
export function LessonTutor(props: Props) {
  const query = new URLSearchParams({ topic: props.topicId });
  return (
    <section className="lesson-tutor lesson-section" id="lesson-tutor" aria-labelledby="lesson-tutor-title">
      <div className="lesson-tutor-copy">
        <h6 id="lesson-tutor-title">问阿洛</h6>
        <p>结合本节内容继续提问，记录会保留在本站。</p>
      </div>
      <Link className="av-pill-btn av-pill-primary lesson-tutor-cta" href={`/ai-tutor?${query}`}>
        打开阿洛 <Icon icon="lucide:arrow-up-right" width={15} aria-hidden="true" />
      </Link>
    </section>
  );
}
