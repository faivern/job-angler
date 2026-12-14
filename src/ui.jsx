import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { X, ChevronDown, Check, LoaderCircle, FileUp } from "lucide-react";
import {
  siGrafana,
  siLinear,
  siVercel,
  siSupabase,
  siElevenlabs,
  siStripe,
  siCloudflare,
} from "simple-icons";
export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export const api = window.jobAngler.run;
export const stages = [
  "Not applied",
  "Preparing",
  "Applied",
  "Interview",
  "Offer",
  "Rejected",
  "Withdrawn",
];
export const shortTitle = (j) =>
  j.title
    .split(/\s+\|\s+/)
    .filter((part) => ![j.mode, j.location].includes(part))
    .join(" | ") || j.title;
export function ago(ms, full = false) {
  if (!ms) return "Never";
  const diff = Math.max(0, Date.now() - ms);
  const [num, unit] =
    diff < 3600000
      ? [Math.floor(diff / 60000), "minute"]
      : diff < 86400000
        ? [Math.floor(diff / 3600000), "hour"]
        : [Math.floor(diff / 86400000), "day"];
  if (!num) return "Just now";
  return num + (full ? " " + unit + (num > 1 ? "s" : "") : unit[0]) + " ago";
}
export function Button({
  icon: Icon,
  children,
  busy = false,
  className = "",
  ...rest
}) {
  return (
    <button
      type="button"
      className={"btn " + className + (!children ? " square" : "")}
      disabled={busy}
      {...rest}
    >
      {busy ? <LoaderCircle className="spin" /> : Icon ? <Icon /> : null}
      {children}
    </button>
  );
}
export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Drop({
  icon: Icon,
  label,
  value,
  onChange,
  options,
  className = "",
}) {
  const [open, set] = useState(false),
    ref = useRef();
  useEffect(() => {
    if (!open) return;
    const hide = (e) => {
      if (!ref.current?.contains(e.target)) set(false);
    };
    const esc = (e) => {
      if (e.key === "Escape") set(false);
    };
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div ref={ref} className={"drop " + className}>
      <button
        className={"trigger " + (open ? "open" : "")}
        onClick={() => set(!open)}
        aria-label={label || value}
        aria-expanded={open}
      >
        {Icon && <Icon />}
        <span>{label || value}</span>
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="menu">
          {options.map((option) => {
            const [v, text] = Array.isArray(option) ? option : [option, option];
            return (
              <button
                key={v}
                className={value === v ? "chosen" : ""}
                onClick={() => {
                  onChange(v);
                  set(false);
                }}
              >
                {text}
                {value === v && <Check />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
export function Modal({ title, children, close, wide = false, eyebrow }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      className={wide ? "wide" : ""}
    >
      <div className="modalHead">
        <div>
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h2>{title}</h2>
        </div>
        <Button className="ghost" title="Close" icon={X} onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
const marks = {
  "grafana labs": [siGrafana, "#ff8311", "#fff7ef"],
  linear: [siLinear, "#fff", "#5056cc"],
  supabase: [siSupabase, "#46da9c", "#191e20"],
  vercel: [siVercel, "white", "#111"],
  elevenlabs: [siElevenlabs, "#121212", "#fff"],
  stripe: [siStripe, "white", "#645af2"],
  cloudflare: [siCloudflare, "orange", "white"],
};
export function Logo({ name, big = false }) {
  const n = name.toLowerCase(),
    [ic, color, background] = marks[n] || [];
  const hue = Array.from(n).reduce((a, c) => a + c.charCodeAt(0), 0) % 325;
  const txt = name
    .split(/[\s.]/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
  return (
    <div
      className={"logo " + (big ? "big" : "")}
      style={{
        background:
          background ||
          (["figma", "lovable"].includes(n)
            ? "white"
            : `light-dark(hsl(${hue} 65% 95%), hsl(${hue} 24% 22%))`),
        color: color || `light-dark(hsl(${hue} 55% 38%), hsl(${hue} 70% 80%))`,
      }}
    >
      {ic ? (
        <svg viewBox="0 0 24 24" fill={color}>
          <path d={ic.path} />
        </svg>
      ) : n === "figma" ? (
        <svg viewBox="0 0 32 32">
          <rect x="6" y="1" width="20" height="10" rx="5" fill="#ff7866" />
          <path fill="#f24e1e" d="M16 1h-5a5 5 0 0 0 0 10h5Z" />
          <circle cx="21" cy="16" r="5" fill="#1abcfe" />
          <path fill="#a259ff" d="M16 11h-5a5 5 0 0 0 0 10h5Z" />
          <path fill="#0acf83" d="M16 21h-5a5 5 0 1 0 5 5Z" />
        </svg>
      ) : n === "lovable" ? (
        <svg viewBox="0 0 32 32">
          <defs>
            <linearGradient id="warm" x1="0" x2=".4" y1="0" y2="1">
              <stop stopColor="#ffa236" />
              <stop offset=".48" stopColor="#ff4666" />
              <stop offset=".72" stopColor="#db4bbe" />
              <stop offset="1" stopColor="#5972ff" />
            </linearGradient>
          </defs>
          <path
            d="M2 28V10a8 8 0 0 1 16-1 8 8 0 0 1 12 7c0 8-7 14-16 14H4a2 2 0 0 1-2-2"
            fill="url(#warm)"
          />
        </svg>
      ) : (
        txt
      )}
    </div>
  );
}
export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty">
      <Icon />
      <h3>{title}</h3>
      {children}
    </div>
  );
}
export function Import({ onText }) {
  const [busy, set] = useState(false),
    { toast } = useApp();
  return (
    <Button
      icon={FileUp}
      busy={busy}
      onClick={async () => {
        set(true);
        try {
          const data = await api("import");
          if (!data) return;
          const txt = data.pdf
            ? await (await import("./pdf.js")).extract(data.pdf)
            : data.text;
          if (!txt.trim())
            throw Error("No readable text. Paste the document text instead.");
          if (txt.length > 80000)
            throw Error("Please use a document under 80,000 characters.");
          onText(txt);
        } catch (e) {
          toast(e.message, true);
        } finally {
          set(false);
        }
      }}
    >
      Import file
    </Button>
  );
}
