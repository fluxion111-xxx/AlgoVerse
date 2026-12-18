"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { GalleryRoom } from "./galleryScene";
import "./entrance.css";

export function DepthGallery({ rooms, emptyFilter }: { rooms: GalleryRoom[]; emptyFilter?: boolean }) {
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [opening, setOpening] = useState<{ href: string; showLink?: boolean }>();
  useEffect(() => {
    const host = stage.current,
      slider = rail.current;
    if (!host || !slider) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    let directLinkTimer: ReturnType<typeof setTimeout> | undefined;
    const main = host.parentElement!;
    const header = document.querySelector<HTMLElement>(".av-header");
    function sizeHeader() {
      main.style.setProperty("--entrance-nav", (header?.getBoundingClientRect().height ?? 68) + "px");
    }
    sizeHeader();
    const observer = new ResizeObserver(sizeHeader);
    if (header) observer.observe(header);
    import("./galleryScene")
      .then(({ createGallery }) => {
        if (!disposed) {
          destroy = createGallery(host, slider, rooms, {
            enter: (href) => {
              setOpening({ href });
              router.push(href);
              directLinkTimer = setTimeout(() => setOpening({ href, showLink: true }), 4500);
            },
            prepare: (href) => router.prefetch(href),
          });
          setReady(true);
        }
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      observer.disconnect();
      clearTimeout(directLinkTimer);
      destroy?.();
    };
  }, [rooms, router]);
  return (
    <main className="lab-immersive">
      <div
        ref={stage}
        className="spatial-stage"
        data-ready={ready || undefined}
        tabIndex={0}
        role="region"
        aria-label="三维实验空间"
        aria-description="滚轮或方向键移动镜头，选择照片进入实验室"
      />
      <header className="spatial-heading">
        <h1>实验中心</h1>
        {emptyFilter && <p>暂无匹配实验。可浏览全部空间。</p>}
      </header>
      <footer className="spatial-instruments">
        <Link className="spatial-research" href="/experiments/create">用 AI 设计实验 ↗</Link>
        <label>
          <span>镜头位置</span>
          <input aria-label="镜头位置" ref={rail} type="range" min="0" max="1000" step="1" defaultValue="0" />
        </label>
      </footer>
      {!ready && !failed && (
        <p className="spatial-loading" role="status" aria-live="polite">
          正在载入三维实验空间…
        </p>
      )}
      {failed && (
        <p className="spatial-error" role="alert">
          空间加载失败。<a href="/experiments">重新打开</a>
        </p>
      )}
      {opening && !opening.showLink && (
        <p className="spatial-loading" role="status" aria-live="polite">
          正在进入实验室…
        </p>
      )}
      {opening?.showLink && <p className="spatial-error"><a href={opening.href}>直接打开实验室</a></p>}
      <noscript>请启用 JavaScript 进入实验空间。</noscript>
    </main>
  );
}
