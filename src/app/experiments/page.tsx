import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NavigationLink } from "@/components/NavigationLink";
import { CatalogIcon } from "@/components/experiments/CatalogEffects";
import { EditorialStory } from "@/components/experiments/EditorialStory";
import { ExperimentCreator } from "@/components/experiments/ExperimentCreator";
import { getCourse, primaryExperimentRoute, type Course } from "@/lib/courses";
import { experimentCatalogHref, searchExperimentCatalog } from "@/lib/experimentCatalog";
import { registeredEngines } from "@/lib/experimentEngines";
import { learningCourses } from "@/lib/learningCatalog";
import { creatorRoute } from "@/lib/navigation";
import "../home-editorial.css";
import "../story-editorial.css";
import "./catalog-editorial.css";

export const metadata: Metadata = {
  title: "实验中心｜AlgoVerse 智算万象",
  description: "选个学科，动手做实验。",
};

const photography = {
  algorithms: { photo: "/phase-two/board.webp", position: "center 45%" },
  "operating-systems": { photo: "/phase-two/processor.webp", position: "center 46%" },
  networks: { photo: "/phase-two/switch.webp", position: "center 50%" },
  programming: { photo: "/lab/laptop.jpg", position: "center 48%" },
  databases: { photo: "/phase-two/storage.webp", position: "center 44%" },
  ai: { photo: "/phase-two/gpu.webp", position: "center 55%" },
} satisfies Record<Course["slug"], { photo: string; position: string }>;

const additionalPhotography: Readonly<Record<string, Course["slug"] | undefined>> = {
  compilers: "algorithms",
  "software-engineering": "programming",
  "web-development": "networks",
  "linux-systems": "operating-systems",
  "computer-security": "networks",
  "distributed-systems": "databases",
  "computer-graphics": "ai",
  "cloud-computing": "databases",
};

export default async function ExperimentsPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; subject?: string | string[]; page?: string | string[] }>;
}) {
  const params = await searchParams;
  if ([params.q, params.subject, params.page].some(value => typeof value === "string")) {
    redirect(experimentCatalogHref({
      query: typeof params.q === "string" ? params.q.trim().slice(0, 100) : "",
      subject: typeof params.subject === "string" ? params.subject : "",
      page: typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1,
    }));
  }
  const { tags } = searchExperimentCatalog("", "", 1);
  const order = Object.keys(photography).map(id => id === "ai" ? "artificial-intelligence" : id);
  const rank = (id: string) => order.includes(id) ? order.indexOf(id) : order.length;
  const directions = tags.toSorted((a, b) => rank(a.id) - rank(b.id)).map(subject => {
    const originalModule = getCourse(subject.id === "artificial-intelligence" ? "ai" : subject.id);
    const course = learningCourses.find(item => item.subject === subject.id);
    const { entries } = searchExperimentCatalog("", subject.id, 1);
    const originalSample = originalModule && entries.find(entry => entry.route === primaryExperimentRoute(originalModule));
    const sample = originalSample ?? entries[0];
    return {
      id: subject.id,
      title: subject.title,
      description: originalModule?.introduction ?? course?.description ?? "",
      ...photography[originalModule?.slug ?? additionalPhotography[subject.id] ?? "algorithms"],
      label: `${subject.count} 个可运行实验`,
      link: { href: experimentCatalogHref({ subject: subject.id }), label: "进入学科" },
      secondary: sample && { href: sample.route, label: `试试${originalSample ? originalModule?.primary.title : sample.title}` },
    };
  });
  return <div className="editorial-home editorial-dynamic lab-index">
    <a className="editorial-skip" href="#main-content">跳到正文</a>
    <main id="main-content">
      <section className="lab-index-hero editorial-frame" aria-labelledby="experiments-title">
        <div>
          <p className="editorial-kicker"><span lang="en">AlgoVerse</span><span>{registeredEngines.length} 个可运行实验</span></p>
          <h1 id="experiments-title">实验中心</h1>
        </div>
        <div className="lab-index-hero-aside">
          <p className="lab-index-hero-deck">拆开计算机。动手跑一遍。</p>
          <div className="editorial-actions">
            <a className="editorial-button editorial-button-primary" href="#courses">浏览实验学科 <CatalogIcon icon="lucide:arrow-down" width={17} /></a>
            <a className="editorial-button" href="#process">用 AI 设计实验 <CatalogIcon icon="lucide:arrow-up-right" width={17} /></a>
          </div>
        </div>
      </section>
      <EditorialStory id="courses" titleId="lab-index-title" mode="directory" kicker="实验学科"
        headline={["选个方向，", "动手试。"]} intro="从算法到模型，选个学科。" entries={directions} />
      <section id="process" className="lab-index-creation editorial-frame" aria-labelledby="lab-creation-title">
        <div className="lab-index-creation-copy">
          <p className="editorial-kicker" lang="en">AI WORKBENCH</p>
          <h2 id="lab-creation-title">带个问题来。</h2>
          <p>写下想法，再选参数。</p>
          <nav className="lab-index-workflow-links" aria-label="实验入口">
            <NavigationLink href={creatorRoute}>AI 智能创造 <CatalogIcon icon="lucide:arrow-up-right" width={17} /></NavigationLink>
            <NavigationLink href="/experiments/create?mode=resume">继续当前任务 <CatalogIcon icon="lucide:arrow-up-right" width={17} /></NavigationLink>
          </nav>
        </div>
        <ExperimentCreator />
      </section>
    </main>
  </div>;
}
