"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Heading2, Heading3, Italic,
  Link2, List, ListOrdered, Maximize2, Minus, Quote, Redo2, Strikethrough,
  Underline, Undo2, X,
} from "lucide-react";
import { useAdminLanguage } from "../AdminLanguage";

type Props = { value: string; onChange: (value: string) => void };

const tools = [
  { label: "Bold", sw: "Nene", icon: Bold, command: "bold" },
  { label: "Italic", sw: "Italiki", icon: Italic, command: "italic" },
  { label: "Underline", sw: "Piga mstari", icon: Underline, command: "underline" },
  { label: "Strikethrough", sw: "Futa mstari", icon: Strikethrough, command: "strikeThrough" },
] as const;

export default function ArticleRichTextEditor({ value, onChange }: Props) {
  const { t } = useAdminLanguage();
  const editorRef = useRef<HTMLDivElement>(null);
  const selectionRef = useRef<Range | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [wordCount, setWordCount] = useState(0);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor && document.activeElement !== editor && editor.innerHTML !== value) {
      editor.innerHTML = value || "";
      setWordCount((editor.innerText.trim().match(/\S+/g) || []).length);
    }
  }, [value]);

  const saveSelection = useCallback(() => {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (editorRef.current?.contains(range.commonAncestorContainer)) selectionRef.current = range.cloneRange();
  }, []);

  const restoreSelection = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (!selectionRef.current) return;
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(selectionRef.current);
  }, []);

  const sync = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    onChange(editor.innerHTML);
    setWordCount((editor.innerText.trim().match(/\S+/g) || []).length);
    saveSelection();
  }, [onChange, saveSelection]);

  const runCommand = useCallback((command: string, argument?: string) => {
    restoreSelection();
    document.execCommand(command, false, argument);
    sync();
  }, [restoreSelection, sync]);

  function insertLink() {
    const selection = window.getSelection();
    const selectedText = selection?.toString().trim();
    const raw = window.prompt(t("Weka anwani ya kiungo", "Enter the link address"));
    if (!raw?.trim()) return;
    let url: URL;
    try {
      url = new URL(/^(https?:|mailto:|tel:)/i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
    } catch {
      window.alert(t("Anwani ya kiungo si sahihi.", "That link address is invalid."));
      return;
    }
    if (!["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) return;
    if (selectedText) runCommand("createLink", url.href);
    else runCommand("insertHTML", `<a href="${url.href}" rel="noopener noreferrer">${url.href}</a>`);
  }

  function onEditorInput() { sync(); }

  return (
    <section className={`article-editor md:col-span-2${expanded ? " article-editor-expanded" : ""}`} aria-label={t("Kihariri cha makala", "Article editor")}>
      <div className="article-editor-heading">
        <div>
          <p>{t("MAUDHUI YA MAKALA", "ARTICLE CONTENT")}</p>
          <span>{t("Andika kwa mpangilio unaosomeka. Mabadiliko huhifadhiwa pamoja na chapisho.", "Shape your article with clear structure. Your writing is saved with the publication.")}</span>
        </div>
        <button type="button" className="article-editor-expand" onClick={() => setExpanded(v => !v)} aria-label={expanded ? t("Funga hali ya kuandika", "Exit writing mode") : t("Panua kihariri", "Expand editor")}>
          {expanded ? <X size={16} /> : <Maximize2 size={16} />}
          <span>{expanded ? t("Funga", "Close") : t("Panua", "Expand")}</span>
        </button>
      </div>
      <div className="article-editor-toolbar" role="toolbar" aria-label={t("Zana za uumbizaji", "Formatting tools")} onMouseDown={saveSelection}>
        {tools.map(({ label, sw, icon: Icon, command }) => (
          <button key={command} type="button" title={t(sw, label)} aria-label={t(sw, label)} onClick={() => runCommand(command)}><Icon size={16} /></button>
        ))}
        <span className="article-editor-divider" />
        <button type="button" title={t("Kichwa kikuu", "Heading 2")} aria-label={t("Kichwa kikuu", "Heading 2")} onClick={() => runCommand("formatBlock", "H2")}><Heading2 size={17} /></button>
        <button type="button" title={t("Kichwa kidogo", "Heading 3")} aria-label={t("Kichwa kidogo", "Heading 3")} onClick={() => runCommand("formatBlock", "H3")}><Heading3 size={17} /></button>
        <span className="article-editor-divider" />
        <button type="button" title={t("Orodha ya nukta", "Bulleted list")} aria-label={t("Orodha ya nukta", "Bulleted list")} onClick={() => runCommand("insertUnorderedList")}><List size={16} /></button>
        <button type="button" title={t("Orodha ya namba", "Numbered list")} aria-label={t("Orodha ya namba", "Numbered list")} onClick={() => runCommand("insertOrderedList")}><ListOrdered size={16} /></button>
        <button type="button" title={t("Nukuu", "Quote")} aria-label={t("Nukuu", "Quote")} onClick={() => runCommand("formatBlock", "BLOCKQUOTE")}><Quote size={16} /></button>
        <button type="button" title={t("Weka kiungo", "Insert link")} aria-label={t("Weka kiungo", "Insert link")} onClick={insertLink}><Link2 size={16} /></button>
        <span className="article-editor-divider" />
        <button type="button" title={t("Pangilia kushoto", "Align left")} aria-label={t("Pangilia kushoto", "Align left")} onClick={() => runCommand("justifyLeft")}><AlignLeft size={16} /></button>
        <button type="button" title={t("Pangilia katikati", "Align center")} aria-label={t("Pangilia katikati", "Align center")} onClick={() => runCommand("justifyCenter")}><AlignCenter size={16} /></button>
        <button type="button" title={t("Pangilia kulia", "Align right")} aria-label={t("Pangilia kulia", "Align right")} onClick={() => runCommand("justifyRight")}><AlignRight size={16} /></button>
        <button type="button" title={t("Mstari wa kutenganisha", "Insert divider")} aria-label={t("Mstari wa kutenganisha", "Insert divider")} onClick={() => runCommand("insertHTML", "<hr><p><br></p>")}><Minus size={16} /></button>
        <span className="article-editor-divider" />
        <button type="button" title={t("Tendua", "Undo")} aria-label={t("Tendua", "Undo")} onClick={() => runCommand("undo")}><Undo2 size={16} /></button>
        <button type="button" title={t("Rudia", "Redo")} aria-label={t("Rudia", "Redo")} onClick={() => runCommand("redo")}><Redo2 size={16} /></button>
      </div>
      <div
        ref={editorRef}
        className="article-editor-canvas"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={t("Maudhui kamili ya makala", "Full article content")}
        data-placeholder={t("Anza kuandika hapa... Tumia vichwa, nukuu na orodha kupanga mawazo yako.", "Start writing here... Use headings, quotes and lists to organise your ideas.")}
        onInput={onEditorInput}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        onFocus={saveSelection}
        onBlur={saveSelection}
      />
      <footer className="article-editor-footer">
        <span>{t("Hifadhi rasimu mara kwa mara kabla ya kuondoka kwenye ukurasa.", "Save your draft regularly before leaving this page.")}</span>
        <strong>{wordCount.toLocaleString()} {t("maneno", "words")}</strong>
      </footer>
    </section>
  );
}
