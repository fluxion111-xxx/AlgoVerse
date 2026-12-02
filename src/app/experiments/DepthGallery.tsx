"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { GalleryRoom } from "./galleryScene";
import "./entrance.css";

export function DepthGallery({ rooms, emptyFilter }: { rooms: GalleryRoom[]; emptyFilter?: boolean }) {
  const router = useRouter();
  const stage = useRef<HTMLDivElement>(null),
    rail = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const host = stage.current,
      slider = rail.current;
    if (!host || !slider) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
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
        if (!disposed)
          destroy = createGallery(host, slider, rooms, {
            enter: (href) => router.push(href),
            prepare: (href) => router.prefetch(href),
          });
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });
    return () => {
      disposed = true;
      observer.disconnect();
      destroy?.();
    };
  }, [rooms, router]);
  return (
    <main className="lab-immersive">
      <div
        ref={stage}
        className="spatial-stage"
        tabIndex={0}
        role="region"
        aria-label="三维实验空间"
        aria-describedby="spatial-hint"
      />
      <header className="spatial-heading">
        <h1>实验中心</h1>
        {emptyFilter && <p>暂无匹配实验。可浏览全部空间。</p>}
      </header>
      <footer className="spatial-instruments">
        <p id="spatial-hint">
          <span className="mouse-hint">滚动穿行</span>
          <span className="touch-hint">滑动穿行</span>
          <i aria-hidden="true" />
          点击照片进入
        </p>
        <label>
          <span>镜头位置</span>
          <input aria-label="镜头位置" ref={rail} type="range" min="0" max="1000" step="1" defaultValue="0" />
        </label>
      </footer>
      {failed && (
        <p className="spatial-error" role="alert">
          空间加载失败。<a href="/experiments">重新打开</a>
        </p>
      )}
      <noscript>请启用 JavaScript 进入实验空间。</noscript>
    </main>
  );
}
