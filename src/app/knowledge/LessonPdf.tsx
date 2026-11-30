"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";

export function LessonPdf({ url, title }: { url: string; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [drawnPage, setDrawnPage] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    let task: PDFDocumentLoadingTask | undefined;
    let live = true;
    const moduleUrl = new URL("/api/resources/pdf-assets?bundle=viewer&v=5.4.624", window.location.origin).href;
    // Load the browser ESM distribution intact, alongside its same-version Worker.
    void (import(/* webpackIgnore: true */ moduleUrl) as Promise<typeof import("pdfjs-dist")>).then(pdfjs => {
      if (!live) return;
      pdfjs.GlobalWorkerOptions.workerSrc = "/api/resources/pdf-assets?bundle=worker&v=5.4.624";
      task = pdfjs.getDocument({ url, isEvalSupported: false, enableXfa: false });
      return task.promise.then(data => { if (live) setDocument(data); });
    }).catch(error => { if (live) { console.warn("Lesson PDF load failed", error); setError(true); } });
    return () => { live = false; void task?.destroy().catch(() => {}); };
  }, [url]);

  useEffect(() => {
    if (!document || !canvas.current) return;
    const target = canvas.current;
    let task: RenderTask | undefined;
    let live = true;
    void document.getPage(page).then(data => {
      if (!live) return;
      const base = data.getViewport({ scale: 1 });
      const viewport = data.getViewport({ scale: Math.min(2.4, 1360 / base.width) });
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      task = data.render({ canvas: target, viewport });
      return task.promise.then(() => { if (live) setDrawnPage(page); });
    }).catch(error => { if (live) { console.warn("Lesson PDF rendering failed", error); setError(true); } });
    return () => { live = false; task?.cancel(); };
  }, [document, page]);

  return <div className="lesson-pdf">
    <nav aria-label="PDF 翻页">
      <button type="button" disabled={page <= 1 || drawnPage !== page} onClick={() => setPage(value => value - 1)}>上一页</button>
      <span role="status">{error ? "PDF 显示失败" : document ? `第 ${page} / ${document.numPages} 页` : "正在打开 PDF…"}</span>
      <button type="button" disabled={!document || page >= document.numPages || drawnPage !== page} onClick={() => setPage(value => value + 1)}>下一页</button>
      <a href={url}>下载本章 PDF</a>
    </nav>
    <canvas ref={canvas} aria-label={title + " PDF"} data-page={drawnPage} hidden={Boolean(error) || drawnPage === 0} />
  </div>;
}
