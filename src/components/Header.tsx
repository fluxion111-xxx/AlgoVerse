"use client";

import { useEffect, useRef, useState } from "react";
import { AccountEntry } from "@/components/AccountEntry";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { siteNavigation } from "@/lib/navigation";
import { cinemaIcons } from "@/lib/cinemaHome";

type SearchItem = { title: string; href: string; type: string };
type Resource = { id: string; metadata: { title: string }; matches: { path: string; title: string }[] };

export function CinemaIcon({ name }: { name: string }) {
  return <svg aria-hidden="true"><use href={`${cinemaIcons}#${name}`} /></svg>;
}

export function Header({ experiments }: { experiments: SearchItem[] }) {
  const pathname = usePathname();
  const search = useRef<HTMLDialogElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; items: SearchItem[]; failed?: true }>();
  const text = query.trim();
  const labs = text ? experiments.filter(item => item.title.toLowerCase().includes(text.toLowerCase())).slice(0, 6) : [];

  useEffect(() => {
    const url = new URL(location.href);
    if (url.searchParams.get("search") === "1") {
      url.searchParams.delete("search");
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
      search.current?.showModal();
      searchField.current?.focus();
    }
  }, []);

  useEffect(() => {
    if (!text) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/resources?${new URLSearchParams({ q: text, size: "6" })}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Knowledge search unavailable");
        const { resources }: { resources: Resource[] } = await response.json();
        const items = resources.map(({ id, metadata, matches }) => {
          const [first] = matches;
          const params = new URLSearchParams({ source: id });
          if (first) params.set("chapter", first.path);
          return { type: first ? "章节" : "教材", title: first ? `${first.title} · ${metadata.title}` : metadata.title,
            href: `/knowledge?${params}` };
        });
        if (!controller.signal.aborted) setResults({ query: text, items });
      } catch {
        if (!controller.signal.aborted) setResults({ query: text, items: [], failed: true });
      }
    }, 170);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [text]);

  const catalog = results?.query === text ? results : undefined;
  const items = [...(catalog?.items ?? []), ...labs];
  const catalogHref = text ? `/knowledge?${new URLSearchParams({ q: text })}` : "/knowledge";

  if (pathname.startsWith("/auth/") || pathname === "/navigation/account") return null;
  return <>
    <header id="top" className="av-header" data-site-navigation="2">
      <Link className="av-brand" href="/" aria-label="AlgoVerse 智算万象首页">
        <CinemaIcon name="layers" /><span>AlgoVerse<small>智算万象</small></span>
      </Link>
      <nav className="av-links" aria-label="主导航">
        {siteNavigation.map(({ href, label }) => <Link prefetch={false} key={href} href={href}
          aria-current={(href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/")) ? "page" : undefined}>{label}</Link>)}
      </nav>
      <div className="av-tools">
        <a href="/?search=1" id="open-search" aria-label="全站搜索" onClick={event => {
          event.preventDefault(); setQuery(""); search.current?.showModal(); searchField.current?.focus();
        }}><CinemaIcon name="search" /></a>
        <AccountEntry />
      </div>
    </header>
    <dialog ref={search} id="search-dialog" className="av-search" aria-labelledby="cinema-search-title">
      <div className="dialog-header">
        <h2 id="cinema-search-title">全站搜索</h2>
        <button type="button" data-close className="icon-button" aria-label="关闭搜索" onClick={() => search.current?.close()}><CinemaIcon name="close" /></button>
      </div>
      <form action="/knowledge">
        <label htmlFor="query">教材、概念或实验</label>
        <input ref={searchField} id="query" name="q" type="search" placeholder="试试「归并」或「SQL」" maxLength={160}
          value={query} onChange={event => setQuery(event.target.value)} />
      </form>
      <div id="search-results" aria-live="polite">
        {items.map(({ href, title, type }) => <Link prefetch={false} key={href} href={href} onNavigate={() => search.current?.close()}><small>{type}</small><span>{title}</span></Link>)}
        {text && !catalog && <p>正在查找教材…</p>}
        {catalog?.failed && <p>知识库暂未连上。</p>}
        {catalog && !catalog.failed && items.length === 0 && <p>没找到。换个词试试。</p>}
        <a href={catalogHref}>打开知识中心</a>
      </div>
    </dialog>
  </>;
}
