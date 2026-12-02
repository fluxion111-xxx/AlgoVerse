"use client";

import { useEffect, useRef, useState } from "react";
import { type RoomLanguage } from "@/lib/experiments/roomLanguage";

const excluded =
  "script,style,pre,code,kbd,textarea,[contenteditable=true],blockquote,table tbody,#run-results dd,#run-results p,#run-diagnosis details p,.cm-editor,option[value='en'],option[value='zh']";
function dynamicLabel(term: string) {
  const related = /^相关知识点（(\d+)）$/.exec(term);
  if (related) return "Related topics (" + related[1] + ")";
  const returning = /^回到知识点 · (.+) ↗$/.exec(term);
  if (returning) return "Back to topic · " + returning[1] + " ↗";
  const count = /^障碍 (\d+) 格$/.exec(term);
  if (count) return count[1] + " blocked cells";
}
type Catalog = Record<string, string>;
let catalog: Promise<Catalog> | undefined;
function loadCatalog() {
  catalog ??= fetch("/professional/locale/course-en.json")
    .then((response) => {
      if (!response.ok) throw new Error("Course translation unavailable");
      return response.json() as Promise<Catalog>;
    })
    .catch((error) => {
      catalog = undefined;
      throw error;
    });
  return catalog;
}

export function CourseLanguage({ language }: { language: RoomLanguage }) {
  const [error, setError] = useState(false);
  const marker = useRef<HTMLSpanElement>(null);
  const originals = useRef(
    new WeakMap<Node, Map<string, { original: string; rendered: string }>>(),
  );
  useEffect(() => {
    const root =
      marker.current?.parentElement?.querySelector<HTMLElement>(
        "#knowledge-lab",
      );
    if (!root) return;
    root.lang = language === "zh" ? "zh-CN" : "en";
    if (language === "zh" && !catalog) return;
    let active = true;
    let observer: MutationObserver | undefined;
    function translate(
      node: Node,
      key: string,
      current: string,
      labels: Catalog,
      write: (s: string) => void,
    ) {
      let memory = originals.current.get(node);
      if (!memory) {
        memory = new Map();
        originals.current.set(node, memory);
      }
      const previous = memory.get(key);
      const original =
        previous?.rendered === current ? previous.original : current;
      const term = original.trim().replace(/\s+/g, " ");
      const label = Object.hasOwn(labels, term)
        ? labels[term]
        : dynamicLabel(term);
      const rendered =
        language === "en" && label
          ? original.replace(original.trim(), () => label)
          : original;
      memory.set(key, { original, rendered });
      if (rendered !== current) write(rendered);
    }
    loadCatalog()
      .then((labels) => {
        if (!active) return;
        setError(false);
        function scan(node: Node) {
          const element =
            node.nodeType === Node.ELEMENT_NODE
              ? (node as Element)
              : node.parentElement;
          if (!element) return;
          if (node.nodeType === Node.TEXT_NODE) {
            if (!element.closest(excluded) && node.nodeValue?.trim())
              translate(node, "text", node.nodeValue, labels, (s) => {
                node.nodeValue = s;
              });
            return;
          }
          if (element.closest(excluded) && !element.matches("textarea")) return;
          if (
            element instanceof HTMLOptionElement &&
            !element.hasAttribute("value")
          )
            element.value = element.text;
          for (const key of ["title", "aria-label", "placeholder"]) {
            const value = element.getAttribute(key);
            if (value)
              translate(node, key, value, labels, (s) =>
                element.setAttribute(key, s),
              );
          }
          node.childNodes.forEach(scan);
        }
        scan(root);
        observer = new MutationObserver((records) => {
          for (const record of records) {
            if (record.type === "childList") record.addedNodes.forEach(scan);
            else scan(record.target);
          }
        });
        observer.observe(root, {
          subtree: true,
          characterData: true,
          childList: true,
          attributes: true,
          attributeFilter: ["title", "aria-label", "placeholder"],
        });
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      observer?.disconnect();
    };
  }, [language]);
  return (
    <>
      <span ref={marker} hidden />
      {error && (
        <span role="alert">Translation unavailable · 译文加载失败</span>
      )}
    </>
  );
}
