"use client";

import { useEffect, useState } from "react";

const allowed = new Set(["P", "BR", "H2", "H3", "STRONG", "B", "EM", "I", "U", "S", "UL", "OL", "LI", "BLOCKQUOTE", "A", "HR", "SPAN", "SMALL", "SUB", "SUP", "IMG", "FIGURE", "FIGCAPTION"]);
const blocked = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH", "TEMPLATE"]);

function plainFallback(html: string) {
  return html.replace(/<\/(?:p|h[1-6]|li|blockquote)>/gi, String.fromCharCode(10,10)).replace(/<br[^>]*>/gi, String.fromCharCode(10)).replace(/<[^>]*>/g, "").trim();
}

function sanitize(html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const output = document.createElement("div");

  function copy(node: Node, parent: HTMLElement) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.appendChild(document.createTextNode(node.textContent || ""));
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (blocked.has(tag)) return;
    if (!allowed.has(tag)) {
      node.childNodes.forEach(child => copy(child, parent));
      return;
    }
    const clean = document.createElement(tag.toLowerCase());
    if (tag === "A") {
      const raw = node.getAttribute("href") || "";
      try {
        const url = new URL(raw, window.location.origin);
        if (["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) {
          clean.setAttribute("href", url.href);
          clean.setAttribute("rel", "noopener noreferrer");
        }
      } catch { /* Invalid links are rendered as plain text. */ }
    }
    if (tag === "IMG") {
      const raw = node.getAttribute("src") || "";
      try {
        const url = new URL(raw, window.location.origin);
        if (!["http:", "https:"].includes(url.protocol)) return;
        clean.setAttribute("src", url.href);
        clean.setAttribute("alt", node.getAttribute("alt") || "");
        clean.setAttribute("loading", "lazy");
        clean.setAttribute("decoding", "async");
      } catch { return; }
    }
    node.childNodes.forEach(child => copy(child, clean));
    parent.appendChild(clean);
  }

  parsed.body.childNodes.forEach(node => copy(node, output));
  return output.innerHTML;
}

export default function RichArticleBody({ html, className = "" }: { html: string; className?: string }) {
  const [safeHtml, setSafeHtml] = useState(() => plainFallback(html));
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setSafeHtml(sanitize(html || "")));
    return () => window.cancelAnimationFrame(frame);
  }, [html]);
  return <div className={className} dangerouslySetInnerHTML={{ __html: safeHtml }} />;
}
