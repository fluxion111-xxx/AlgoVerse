"use client";

import { useEffect, useRef, useState } from "react";
import { AccountEntry } from "@/components/AccountEntry";
import { cinemaIcons } from "@/lib/cinemaHome";
import { learningRecordsHref } from "@/lib/learningRecords";

type SearchItem = { title: string; href: string; type: string };
type Resource = { id: string; metadata: { title: string }; matches: { path: string; title: string }[] };

export function CinemaIcon({ name }: { name: string }) {
  return <svg aria-hidden="true"><use href={`${cinemaIcons}#${name}`} /></svg>;
}

export function CinemaNav({ experiments }: { experiments: SearchItem[] }) {
  const masthead = useRef<HTMLElement>(null);
  const search = useRef<HTMLDialogElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ query: string; items: SearchItem[]; failed?: true }>();
  const text = query.trim();
  const labs = text ? experiments.filter(item => item.title.toLowerCase().includes(text.toLowerCase())).slice(0, 6) : [];

  useEffect(() => {
    const update = () => masthead.current?.classList.toggle("scrolled", window.scrollY > 55);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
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

  return <>
    <header ref={masthead} className="masthead">
      <a className="cinema-brand" href="/" aria-label="智算万象探索首页">
        <CinemaIcon name="layers" /><span>AlgoVerse<small>智算万象</small></span>
      </a>
      <nav aria-label="主导航">
        <a href="/" aria-current="page">探索首页</a><a href="/knowledge">知识中心</a><a href="/experiments">实验中心</a>
      </nav>
      <div className="nav-tools">
        <button type="button" className="icon-button" id="open-search" aria-label="全站搜索" onClick={() => {
          setQuery(""); search.current?.showModal(); searchField.current?.focus();
        }}><CinemaIcon name="search" /></button>
        <a className="arlo-entry" href="/ai-tutor" target="_blank" rel="noopener">Arlo 助教</a>
        <button type="button" id="open-menu" className="icon-button" aria-label="打开网站菜单" onClick={() => menu.current?.showModal()}>
          <CinemaIcon name="menu" />
        </button>
      </div>
    </header>
    <dialog ref={search} id="search-dialog" aria-labelledby="cinema-search-title">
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
        {items.map(({ href, title, type }) => <a key={href} href={href}><small>{type}</small><span>{title}</span></a>)}
        {text && !catalog && <p>正在查找教材…</p>}
        {catalog?.failed && <p>知识库暂未连上。</p>}
        {catalog && !catalog.failed && items.length === 0 && <p>没找到。换个词试试。</p>}
        <a href={catalogHref}>打开知识中心</a>
      </div>
    </dialog>
    <dialog ref={menu} id="menu-dialog" aria-labelledby="cinema-menu-title">
      <div className="dialog-header">
        <h2 id="cinema-menu-title">智算万象</h2>
        <button type="button" data-close className="icon-button" aria-label="关闭菜单" onClick={() => menu.current?.close()}><CinemaIcon name="close" /></button>
      </div>
      <nav>
        <a href="/">探索首页</a><a href="/knowledge">知识中心</a><a href="/experiments">实验中心</a>
        <a href="/ai-tutor" target="_blank" rel="noopener">AI 助教 Arlo</a>
        <a href={learningRecordsHref}>学习记录</a>
        <div onClickCapture={event => { if ((event.target as HTMLElement).closest("button")) menu.current?.close(); }}><AccountEntry /></div>
      </nav>
    </dialog>
  </>;
}
