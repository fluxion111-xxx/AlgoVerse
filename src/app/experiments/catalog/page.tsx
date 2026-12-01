import type { Metadata } from "next";
import { NavigationLink } from "@/components/NavigationLink";
import { courseRoute, courses } from "@/lib/courses";
import { experimentCatalogHref, searchExperimentCatalog } from "@/lib/experimentCatalog";
import { courseTopicHref } from "@/lib/learningCatalog";
import "../../home-editorial.css";
import "../../story-editorial.css";
import "../catalog-editorial.css";

export const metadata: Metadata = {
  title: "实验目录｜AlgoVerse 智算万象",
  description: "按学科搜索可运行的实验。",
};

export default async function ExperimentCatalogPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; subject?: string | string[]; page?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const subject = typeof params.subject === "string" ? params.subject : "";
  const requestedPage = typeof params.page === "string" && /^[1-9]\d{0,5}$/.test(params.page) ? Number(params.page) : 1;
  const { entries, tags, group, total, page, pages } = searchExperimentCatalog(query, subject, requestedPage);
  const selected = tags.find(tag => tag.id === group);

  return <div className="editorial-home editorial-dynamic lab-index">
    <a className="editorial-skip" href="#main-content">跳到正文</a>
    <main id="main-content">
      <section className="lab-index-directory editorial-frame" aria-labelledby="lab-catalog-title">
        <NavigationLink className="editorial-button" href="/experiments#courses">返回实验中心</NavigationLink>
        <header>
          <h1 id="lab-catalog-title">{selected?.title ?? "全部实验"}</h1>
          <NavigationLink className="editorial-button" href="/experiments/compare">对比我的运行</NavigationLink>
        </header>
        <form action={experimentCatalogHref()} role="search" className="lab-index-search">
          <label htmlFor="experiment-search">搜索实验或知识点</label>
          <input id="experiment-search" type="search" name="q" defaultValue={query} maxLength={100} />
          {group && <input type="hidden" name="subject" value={group} />}
          <button className="editorial-button" type="submit">搜索</button>
        </form>
        <nav className="lab-index-facets" aria-label="按关联学科筛选">
          <NavigationLink href={experimentCatalogHref({ query })} prefetch={false} aria-current={!group ? "page" : undefined}>全部学科</NavigationLink>
          {tags.map(tag => <NavigationLink key={tag.id} href={experimentCatalogHref({ query, subject: tag.id })} prefetch={false}
            aria-current={group === tag.id ? "page" : undefined}>{tag.title} · {tag.count}</NavigationLink>)}
        </nav>
        {total === 0 ? query ?
          <p>没找到匹配的实验。<NavigationLink href={experimentCatalogHref({ subject: group })}>清除搜索</NavigationLink></p> :
          <p>该学科暂无可运行实验。<NavigationLink href={experimentCatalogHref()}>查看全部实验</NavigationLink></p> :
          <ul className="lab-index-results">
            {entries.map(entry => <li key={entry.id}>
              <div><h3><NavigationLink href={entry.route} prefetch={false}>{entry.title}</NavigationLink></h3>
                {entry.tags.length > 0 && <p>{entry.tags.map(tag => tag.title).join(" · ")}</p>}</div>
              {entry.topic && <NavigationLink href={courseTopicHref(entry.topic)} prefetch={false}>知识点 · {entry.topic.topic.title}</NavigationLink>}
            </li>)}
          </ul>}
        {pages > 1 && <nav className="lab-index-facets" aria-label="实验分页">
          {page > 1 && <NavigationLink href={experimentCatalogHref({ query, subject: group, page: page - 1 })} prefetch={false}>上一页</NavigationLink>}
          <span>第 {page} / {pages} 页 · {total} 项</span>
          {page < pages && <NavigationLink href={experimentCatalogHref({ query, subject: group, page: page + 1 })} prefetch={false}>下一页</NavigationLink>}
        </nav>}
        <nav className="lab-index-facets" aria-label="六大实验模块">
          {courses.map(course => <NavigationLink href={courseRoute(course)} key={course.slug} prefetch={false}>{course.title}</NavigationLink>)}
        </nav>
      </section>
    </main>
  </div>;
}
