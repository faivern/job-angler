import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ClipboardPaste, Copy, Scissors, TextSelect } from "lucide-react";
import { api, useApp } from "./ui";

// Keep the selection in its original field while the toolbar is clicked.
// No text goes to the system clipboard until the user chooses an action.
export function SelectionMenu() {
  const { toast } = useApp();
  const [menu, setMenu] = useState(null);
  const bar = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const listen = (target, type, handler) =>
      target.addEventListener(type, handler, {
        capture: true,
        signal: controller.signal,
      });
    const close = () => setMenu(null);
    const inside = (e) => bar.current?.contains(e.target);
    function show(event, context = false) {
      if (inside(event)) return;
      const active = document.activeElement;
      const field = active?.matches("textarea, input") ? active : null;
      let text, box, host;
      if (field) {
        if (
          field.type === "password" ||
          field.selectionStart == null ||
          field.disabled
        )
          return close();
        text = field.value.slice(field.selectionStart, field.selectionEnd);
        if (!text && (!context || field.readOnly)) return close();
        const rect = field.getBoundingClientRect();
        box =
          event instanceof MouseEvent && (event.clientX || event.clientY)
            ? {
                left: event.clientX,
                width: 0,
                top: event.clientY - 10,
                bottom: event.clientY + 10,
              }
            : rect;
        host = field;
      } else {
        const selection = window.getSelection();
        if (!selection?.rangeCount || selection.isCollapsed) return close();
        text = selection.toString();
        if (!text.trim()) return close();
        const range = selection.getRangeAt(0);
        box = range.getBoundingClientRect();
        if (!box.height) return close();
        host = selection.focusNode.parentElement;
      }
      if (context) event.preventDefault();
      setMenu({
        field,
        text,
        box,
        root: host?.closest("dialog") || document.body,
      });
    }
    listen(document, "pointerdown", (e) => {
      if (!inside(e)) close();
    });
    listen(document, "pointerup", (e) => {
      if (e.button === 0) show(e);
    });
    listen(document, "contextmenu", (e) => show(e, true));
    listen(document, "keydown", (e) => {
      if (!bar.current) return;
      if (e.key === "Escape") e.preventDefault();
      close();
    });
    listen(document, "keyup", (e) => {
      if (
        (e.shiftKey && /^(Arrow|Home|End|Page)/.test(e.key)) ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a")
      )
        show(e);
    });
    listen(document, "scroll", close);
    listen(document, "input", close);
    listen(document, "close", close);
    listen(window, "resize", close);
    window.addEventListener("blur", close, { signal: controller.signal });
    return () => controller.abort();
  }, []);

  useLayoutEffect(() => {
    if (!menu) return;
    const el = bar.current;
    el.showPopover();
    const { box } = menu;
    const gap = 8;
    const x = box.left + box.width / 2 - el.offsetWidth / 2;
    const above = box.top - el.offsetHeight - gap;
    const y = above >= gap ? above : box.bottom + gap;
    el.style.left =
      Math.max(gap, Math.min(x, innerWidth - el.offsetWidth - gap)) + "px";
    el.style.top =
      Math.max(gap, Math.min(y, innerHeight - el.offsetHeight - gap)) + "px";
  }, [menu]);
  if (!menu) return null;
  const { field, text, root } = menu;
  const editable = field && !field.readOnly;
  async function run(action) {
    setMenu(null);
    if (field && document.activeElement !== field) return;
    try {
      if (action === "copy") {
        await api("copy", { text });
        const selected = window.getSelection();
        if (!field && selected?.toString() === text) selected.removeAllRanges();
        toast("Copied to clipboard");
      } else if (action === "select") {
        field.select();
        setMenu({ ...menu, text: field.value });
      } else await api(action);
    } catch (error) {
      toast(error.message, true);
    }
  }
  return createPortal(
    <div
      ref={bar}
      className="selectionMenu"
      popover="manual"
      role="group"
      aria-label="Clipboard"
      onMouseDown={(event) => event.preventDefault()}
    >
      {text && (
        <button onClick={() => run("copy")}>
          <Copy />
          Copy{!editable && <kbd aria-hidden="true">Ctrl+C</kbd>}
        </button>
      )}
      {editable && text && (
        <button onClick={() => run("cut")}>
          <Scissors />
          Cut
        </button>
      )}
      {editable && (
        <button onClick={() => run("paste")}>
          <ClipboardPaste />
          Paste
        </button>
      )}
      {field?.value && text.length !== field.value.length && (
        <button onClick={() => run("select")}>
          <TextSelect />
          Select all
        </button>
      )}
    </div>,
    root,
  );
}
