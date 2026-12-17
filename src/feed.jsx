import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  MapPin,
  BriefcaseBusiness,
  CalendarDays,
  SlidersHorizontal,
  ArrowDownWideNarrow,
  Bookmark,
  Copy,
  ArrowUpRight,
  Sparkles,
  Clock3,
  Globe2,
  X,
  Check,
  ScanSearch,
  Link2,
  Layers,
  Ellipsis,
  Inbox,
} from "lucide-react";
import {
  useApp,
  api,
  Button,
  Drop,
  Modal,
  Field,
  ago,
  shortTitle,
  Empty,
} from "./ui";
import { Tailor } from "./forms";
import CompanyLogo from "./CompanyLogo";
import { ReviewBar } from "./ExperienceReview";
import { areaOf } from "./geo/lookup.mjs";
import { stages, pendingStages, isPending } from "../desktop/stages.mjs";
import { fieldNames } from "../desktop/interests.mjs";
const PAGE_SIZE = 24;
const initial = {
  sweden: false,
  abroad: false,
  q: "",
  loc: "",
  mode: "",
  days: 0,
  category: "",
  board: "",
  level: "",
  type: "",
  status: "",
  hidden: false,
  bookmarked: false,
};
export function filters(j, f) {
  const search = [
    j.title,
    j.company,
    j.location,
    ...j.skills,
    ...(j.variants || []).flatMap((v) => [v.title, v.company]),
  ]
    .join(" ")
    .toLowerCase();
  if (
    !f.q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((t) => search.includes(t))
  )
    return false;
  if (f.loc && !j.location.toLowerCase().includes(f.loc.toLowerCase().trim()))
    return false;
  if (
    (f.mode && f.mode !== j.mode) ||
    (f.type && f.type !== j.type) ||
    (f.category && f.category !== j.category) ||
    (f.bookmarked && !j.saved) ||
    (f.board && !j.sources.includes(f.board)) ||
    (f.status && j.stage !== f.status)
  )
    return false;
  if (f.days && (!j.posted || Date.now() - j.posted > 86400000 * f.days))
    return false;
  if (
    f.level === "screened"
      ? !j.experience.screened
      : f.level === "unknown" && j.experience.screened
        ? true
        : f.level === "reviewed"
          ? !j.experience.reviewed
          : f.level && j.experience.kind !== f.level
  )
    return false;
  return true;
}
function sortJobs(rows, sort, prefs) {
  if (sort === "Company")
    return rows.sort((a, b) => a.company.localeCompare(b.company));
  if (sort === "Recently found")
    return rows.sort((a, b) => b.found - a.found || b.posted - a.posted);
  if (sort === "Last updated")
    return rows.sort((a, b) => (b.changed || 0) - (a.changed || 0));
  if (sort === "Newest") return rows.sort((a, b) => b.posted - a.posted);
  const prefer = prefs.prefer
    .toLowerCase()
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const scores = new Map(),
    counts = new Map();
  for (const j of rows) {
    const i = prefer.findIndex((k) => j.location.toLowerCase().includes(k));
    const regional = i < 0 ? 0 : Math.max(3, 10 - 2 * i);
    const boost = j.mode === "Remote" ? 0.55 : 0;
    scores.set(
      j,
      (j.posted || j.found - 14 * 86400000) / 86400000 + regional + boost,
    );
  }
  const byScore = (a, b) =>
    (prefs.maxYears !== -1 && a.experience.rank - b.experience.rank) ||
    scores.get(b) - scores.get(a);
  for (const j of rows.sort(byScore)) {
    const c = counts.get(j.company) || 0;
    scores.set(j, scores.get(j) - Math.min(c, 6) * 2.5);
    counts.set(j.company, c + 1);
  }
  return rows.sort(byScore);
}
const days = [
  [0, "Date posted"],
  [1, "Past 24 hours"],
  [3, "Past 3 days"],
  [7, "Past week"],
  [30, "Past month"],
];
function More({ value, set, close, apps, jobs }) {
  const { data } = useApp();
  const [v, change] = useState(value);
  const field = (key, label, options) => (
    <Field label={label}>
      <select
        value={v[key]}
        onChange={(e) => change({ ...v, [key]: e.target.value })}
      >
        <option value="">All</option>
        {options.map((o) =>
          Array.isArray(o) ? (
            <option key={o[0]} value={o[0]}>
              {o[1]}
            </option>
          ) : (
            <option key={o}>{o}</option>
          ),
        )}
      </select>
    </Field>
  );
  return (
    <Modal title="Filter jobs" close={close}>
      <div className="fields two">
        {field("category", "Field", fieldNames)}
        {field(
          "board",
          "Source",
          data.boards
            .map((b) => [b.id, b.name])
            .sort((a, b) => a[1].localeCompare(b[1])),
        )}
        {field("level", "Experience", [
          ["entry", "Entry level"],
          ["preferred", "Experience preferred"],
          ["required", "Experience required"],
          ["unknown", "Experience unknown"],
          ["reviewed", "Reviewed"],
          ["screened", "No experience cues"],
          ...(data.prefs.maxYears === -1 || apps
            ? [["senior", "Senior role"]]
            : []),
        ])}
        {field(
          "type",
          "Employment",
          [...new Set(jobs.map((j) => j.type).filter(Boolean))].sort(),
        )}
        {field("status", "Application status", apps ? stages : pendingStages)}
        {apps ? (
          <label className="check">
            <input
              type="checkbox"
              checked={v.bookmarked}
              onChange={(e) => change({ ...v, bookmarked: e.target.checked })}
            />
            Bookmarks only
          </label>
        ) : (
          <label className="check">
            <input
              type="checkbox"
              checked={v.hidden}
              onChange={(e) => change({ ...v, hidden: e.target.checked })}
            />
            Only hidden jobs
          </label>
        )}
      </div>
      <div className="footer">
        <Button
          onClick={() => {
            set(initial);
            close();
          }}
        >
          Reset all
        </Button>
        <Button
          className="primary"
          onClick={() => {
            set(v);
            close();
          }}
        >
          Apply filters
        </Button>
      </div>
    </Modal>
  );
}
function Save({ j }) {
  const { patch } = useApp();
  if (!isPending(j)) return null;
  return (
    <button
      aria-pressed={!!j.saved}
      title={j.saved ? "Remove bookmark" : "Save job"}
      className={"icon save " + (j.saved ? "marked" : "")}
      onClick={(e) => {
        e.stopPropagation();
        patch(
          j.id,
          { saved: !j.saved },
          j.saved ? "Bookmark removed" : "Bookmarked in Applications",
        );
      }}
    >
      <Bookmark fill={j.saved ? "currentColor" : "none"} />
    </button>
  );
}
export function SourceBadges({ j, links = false }) {
  const { data } = useApp();
  if (j.sources.length < 2) return null;
  const boards = data.boards.filter((b) => j.sources.includes(b.id));
  return (
    <span
      className="sourceBadges"
      aria-label={"Found on " + boards.length + " sources"}
    >
      <Layers aria-hidden="true" />
      {boards.map((b) => {
        const copy = j.variants?.find((v) => v.sources.includes(b.id));
        const url = copy?.url || j.url;
        const label = b.name || new URL(b.url).hostname;
        const title = label + " · " + new URL(b.url).hostname;
        return links ? (
          <button key={b.id} title={title} onClick={() => api("open", { url })}>
            {label}
            <ArrowUpRight />
          </button>
        ) : (
          <span key={b.id} title={title}>
            {label}
          </span>
        );
      })}
    </span>
  );
}
function JobCard({ j, selected, select, apps }) {
  const tags = (apps
    ? [[j.stage, "status"], [j.mode, "work"]]
    : [
        [j.openApplication ? "Open application" : "", "open"],
        [j.experience.label, j.experience.kind === "entry" && j.experience.years === 0 ? "entry" : "experience"],
        [j.mode, "work"],
        [j.type || j.category || j.skills[0], "type"],
      ])
    .filter(([label]) => label)
    .slice(0, 3);
  return (
    <article className={"job " + (selected ? "selected" : "")} onClick={select}>
      <CompanyLogo company={j.company} />
      <div className="jobInfo">
        <button className="jobTitle" title={j.title} onClick={select}>
          {shortTitle(j)}
        </button>
        <div className="subline">
          <span>{j.company}</span>
          {j.location && (
            <>
              <i /> <span>{j.location}</span>
            </>
          )}
        </div>
      </div>
      <Save j={j} />
      <SourceBadges j={j} />
      <div className="jobPills">
        {tags.map(([label, kind]) => (
          <span
            className="jobPill"
            data-kind={kind}
            data-mode={kind === "work" ? label.toLowerCase() : undefined}
            data-level={kind === "experience" ? j.experience.kind : undefined}
            title={label}
            key={kind}
          >
            {label}
          </span>
        ))}
      </div>
      <time
        className={Date.now() - j.posted < 86400000 ? "recent" : ""}
        title={new Date(j.posted || j.found).toLocaleString()}
      >
        {j.posted ? ago(j.posted) : "Found " + ago(j.found)}
      </time>
    </article>
  );
}
function Description({ text }) {
  return (
    <div className="description">
      {text ? (
        text.split(/\n+/).map((line, i) => {
          const l = line.trim();
          if (!l) return null;
          if (/^[•●▪]/.test(l)) return <li key={i}>{l.slice(1).trim()}</li>;
          if (l.length < 70 && (!/[.!;,]$/.test(l) || /:$/.test(l)))
            return <h3 key={i}>{l.replace(/:$/, "")}</h3>;
          return <p key={i}>{l}</p>;
        })
      ) : (
        <p>
          This source provided a link only. Open the original listing for
          details.
        </p>
      )}
    </div>
  );
}
function Notes({ j }) {
  const { patch } = useApp();
  const [text, set] = useState(j.notes || "");
  return (
    <div className="notes">
      <Field label="Private notes" hint="Saved locally with this job.">
        <textarea
          placeholder="Interview contacts, follow-up dates, questions…"
          value={text}
          maxLength={20000}
          onChange={(e) => set(e.target.value)}
        />
      </Field>
      <Button
        className="primary"
        onClick={() => patch(j.id, { notes: text }, "Notes saved")}
      >
        Save notes
      </Button>
    </div>
  );
}
export function Details({ j }) {
  const { data, patch, toast, run } = useApp();
  const [tab, setTab] = useState("Overview"),
    [tailor, setTailor] = useState(false),
    [full, setFull] = useState();
  useEffect(() => {
    api("get", { id: j.id }).then(setFull);
  }, [j.id, data]);
  const source = data.boards.find((b) => j.sources.includes(b.id));
  return (
    <section className="detail panel">
      <div className="hero">
        <div className="row">
          <CompanyLogo company={j.company} big />
          <div className="company">
            <strong>{j.company}</strong>
            <span>
              {j.sources.length > 1
                ? "Found on " + j.sources.length + " sources"
                : source
                  ? "via " +
                    (source.kind === "Web feed" ? source.name : source.kind)
                  : j.manual
                    ? "Added manually"
                    : "Archived job"}
            </span>
          </div>
          <div className="spacer" />
          <button
            className="icon"
            title="Copy job link"
            onClick={async () => {
              await api("copy", { text: j.url });
              toast("Job link copied");
            }}
          >
            <Link2 />
          </button>
          <Save j={j} />
          <Drop
            className="dots"
            icon={Ellipsis}
            label="Actions"
            options={[
              "Open original listing",
              ...(isPending(j) ? [j.hidden ? "Restore job" : "Hide job"] : []),
            ]}
            onChange={(v) =>
              v.startsWith("Open")
                ? api("open", { url: j.url })
                : patch(
                    j.id,
                    { hidden: !j.hidden },
                    j.hidden
                      ? "Restored to feed"
                      : "Job hidden · Find it in Filters",
                  )
            }
          />
        </div>
        <h2 title={j.title}>{shortTitle(j)}</h2>
        <div className="meta">
          {j.openApplication && <span className="pill">Open application</span>}
          {j.location && (
            <span>
              <MapPin />
              {j.location}
            </span>
          )}
          {j.mode && (
            <span>
              <Globe2 />
              {j.mode}
            </span>
          )}
          {j.type && (
            <span>
              <BriefcaseBusiness />
              {j.type}
            </span>
          )}
          <span title={new Date(j.posted || j.found).toLocaleString()}>
            <Clock3 />
            {j.posted ? ago(j.posted) : "Found " + ago(j.found)}
          </span>
        </div>
        <div className="actions">
          <Button
            className="primary apply"
            onClick={() => api("open", { url: j.apply })}
          >
            {isPending(j) ? "Apply now" : "View posting"} <ArrowUpRight />
          </Button>
          <Button
            className="ai"
            icon={Sparkles}
            onClick={() => setTailor(true)}
          >
            {j.hasDraft ? "View AI drafts" : "Tailor with AI"}
          </Button>
        </div>
        {!j.active && !j.manual && (
          <small>
            {j.agedOut ? "Archived after 30 days" : "Archived listing"} · Check
            availability before applying.
          </small>
        )}
      </div>
      <div className="tabs under">
        {["Overview", "Notes"].map((t) => (
          <button
            key={t}
            className={tab === t ? "current" : ""}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
        <div className="spacer" />
        <Drop
          className="status"
          value={j.stage}
          options={stages}
          onChange={(stage) =>
            patch(
              j.id,
              { stage },
              isPending(j) && !pendingStages.includes(stage)
                ? "Moved to Applications"
                : stage === stages[0] && !j.saved
                  ? "Removed from applications"
                  : "Application updated",
            )
          }
        />
      </div>
      <div className="detailScroll" key={tab}>
        {tab === "Notes" ? (
          <Notes j={j} />
        ) : (
          <>
            <SourceBadges j={j} links />
            <div className="experienceNote">
              <strong>{j.experience.label}</strong>
              {j.experience.reviewed && (
                <button
                  className="text resetReview"
                  onClick={() =>
                    run(
                      "resetExperience",
                      { key: j.experience.key },
                      "Review reset",
                    )
                  }
                >
                  {j.experience.local ? "Local AI" : "Reviewed"} · Reset
                </button>
              )}
              <div>
                {j.experience.heading && <b>{j.experience.heading} · </b>}
                {j.experience.evidence ||
                  (j.experience.noText
                    ? "No description available for review. Check the original listing."
                    : "No clear experience requirement found. Check the original listing.")}
              </div>
            </div>
            {!!j.skills.length && (
              <div className="skills">
                <h3>Skills mentioned</h3>
                <div className="tags">
                  {j.skills.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              </div>
            )}
            <h3>About the job</h3>
            <Description text={full?.description || ""} />
            {j.deadline > 0 && (
              <p>
                Application deadline ·{" "}
                {new Date(j.deadline).toLocaleDateString()}
              </p>
            )}
            <Button
              icon={ArrowUpRight}
              onClick={() => api("open", { url: j.url })}
            >
              View original listing
            </Button>
          </>
        )}
      </div>
      {tailor && full && <Tailor j={full} close={() => setTailor(false)} />}
    </section>
  );
}
function syncScrollFades(element) {
  const max = Math.max(0, element.scrollHeight - element.clientHeight);
  const position = Math.min(max, Math.max(0, element.scrollTop));
  const size = 22;
  const top = position <= 1 ? 0 : Math.min(size, position);
  const bottom = max - position <= 1 ? 0 : Math.min(size, max - position);
  element.style.setProperty("--feed-fade-top", top + "px");
  element.style.setProperty("--feed-fade-bottom", bottom + "px");
}
export function Feed() {
  const { data, page, selected, setSelected, go, sourceView } = useApp(),
    apps = page === "Applications";
  const [f, set] = useState(
      sourceView
        ? { ...initial, board: sourceView.id, allFromBoard: sourceView.all }
        : initial,
    ),
    [more, show] = useState(false),
    [sort, order] = useState(apps ? "Last updated" : "Recommended");
  const update = (k, v) => set({ ...f, [k]: v });
  const list = useRef(),
    search = useRef();
  const { rows, counts } = useMemo(() => {
    const counts = { sweden: 0, abroad: 0, unknown: 0 };
    const candidates = data.jobs.filter(
      (j) =>
        (apps ||
          ((["unknown", "reviewed", "screened"].includes(f.level)
            ? j.relevant
            : f.allFromBoard && f.board
              ? j.active
              : j.matched) &&
            !!j.hidden === f.hidden)) &&
        filters(j, f),
    );
    const scoped =
      page !== "Job feed"
        ? candidates
        : candidates.filter((j) => {
            const area = areaOf(j);
            counts[area || "unknown"]++;
            return (!f.sweden && !f.abroad) || (area && f[area]);
          });
    return { rows: sortJobs(scoped, sort, data.prefs), counts };
  }, [data, f, sort, page]);
  // When a card leaves this view, continue at the same spot in the list.
  const [cursor, remember] = useState(null);
  const index = rows.findIndex(
    (j) => j.id === selected || j.variants?.some((v) => v.id === selected),
  );
  const fallback =
    cursor?.id === selected && cursor.filters === f && cursor.sort === sort
      ? Math.min(cursor.index, rows.length - 1)
      : 0;
  const currentIndex = index < 0 ? fallback : index;
  const current = rows[currentIndex];
  const pageNumber = Math.floor(Math.max(0, currentIndex) / PAGE_SIZE);
  const pageCount = Math.ceil(rows.length / PAGE_SIZE);
  const start = pageNumber * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, rows.length);
  const previousView = useRef({ f, sort });
  const choosePage = (next) => {
    const first = rows[next * PAGE_SIZE];
    if (first) setSelected(first.id);
  };
  useEffect(() => {
    if (current && current.id !== selected) setSelected(current.id);
    if (index >= 0) remember({ id: selected, index, filters: f, sort });
  }, [current, selected, index, f, sort]);
  useEffect(() => {
    const prev = previousView.current;
    previousView.current = { f, sort };
    if (prev.f !== f || prev.sort !== sort) setSelected(rows[0]?.id || "");
  }, [f, sort, rows, setSelected]);
  useLayoutEffect(() => {
    const element = list.current;
    if (element) {
      element.scrollTop = 0;
      syncScrollFades(element);
    }
  }, [pageNumber, f, sort]);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const updateFades = () => syncScrollFades(element);
    const observer = new ResizeObserver(updateFades);
    observer.observe(element);
    if (element.lastElementChild) observer.observe(element.lastElementChild);
    updateFades();
    return () => observer.disconnect();
  }, [rows, pageNumber]);
  useEffect(() => {
    const key = (e) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.ctrlKey && e.key === "k") {
        e.preventDefault();
        search.current?.focus();
      }
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const i = rows.indexOf(current) + (e.key === "ArrowDown" ? 1 : -1);
        if (rows[i]) {
          setSelected(rows[i].id);
          if (Math.floor(i / PAGE_SIZE) === pageNumber)
            requestAnimationFrame(() =>
              list.current?.children[i % PAGE_SIZE]?.scrollIntoView({ block: "nearest" }),
            );
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [rows, current, pageNumber, setSelected]);
  const extras = [
    f.type,
    f.level,
    f.board,
    f.category,
    f.hidden,
    f.bookmarked,
    f.status,
  ].filter(Boolean).length;
  const filtered = Object.values(f).some(Boolean);
  const p = data.prefs;
  const band =
    p.maxYears === -1
      ? "All experience"
      : p.maxYears === p.minYears
        ? p.minYears + " years"
        : p.minYears + "–" + p.maxYears + " years";
  return (
    <>
      <div className="query">
        <div className="input">
          <Search />
          <input
            placeholder="Search jobs, companies, skills…"
            ref={search}
            value={f.q}
            onChange={(e) => update("q", e.target.value)}
          />
          {!f.q ? (
            <kbd>Ctrl K</kbd>
          ) : (
            <button className="icon" onClick={() => update("q", "")}>
              <X />
            </button>
          )}
        </div>
        <div className="input location">
          <MapPin />
          <input
            list="locations"
            placeholder="Location"
            value={f.loc}
            onChange={(e) => update("loc", e.target.value)}
          />
          {f.loc && (
            <button className="icon" onClick={() => update("loc", "")}>
              <X />
            </button>
          )}
          <datalist id="locations">
            {[
              ...new Set(
                data.jobs
                  .filter((j) => j.matched && j.location)
                  .map((j) => j.location),
              ),
            ]
              .sort()
              .map((l) => (
                <option key={l}>{l}</option>
              ))}
          </datalist>
        </div>
        <Drop
          className={f.mode ? "on" : ""}
          icon={BriefcaseBusiness}
          value={f.mode}
          label={f.mode || "Work mode"}
          options={[["", "Any work mode"], "Remote", "Hybrid", "On-site"]}
          onChange={(v) => update("mode", v)}
        />
        <Drop
          className={f.days ? "on" : ""}
          icon={CalendarDays}
          value={f.days}
          label={days.find((d) => f.days === d[0])[1]}
          options={days}
          onChange={(v) => update("days", v)}
        />
        <Button
          icon={SlidersHorizontal}
          className={extras ? "on" : ""}
          onClick={() => show(true)}
        >
          Filters {extras || ""}
        </Button>
      </div>
      {page === "Job feed" && (
        <div className="row experienceBar">
          {!(f.board && f.allFromBoard) && (
            <>
              {[
                ["", band],
                ["entry", "Entry level"],
                ["preferred", "Preferred"],
                ["required", "Required"],
                ["unknown", "Experience unknown"],
              ]
                .filter(([id]) => id !== "entry" || p.minYears === 0)
                .map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={f.level === id}
                    onClick={() => update("level", id)}
                  >
                    {label}
                  </button>
                ))}
              <button className="text" onClick={() => go("Settings")}>
                Edit range
              </button>
            </>
          )}
          <div className="spacer" />
          <div
            className="feedAreas"
            role="group"
            aria-label="Job location"
            title={
              counts.unknown
                ? "Clear both boxes to include jobs with an unknown country (" +
                  counts.unknown +
                  ")."
                : "Clear both boxes to show all locations."
            }
          >
            {["sweden", "abroad"].map((key) => (
              <label key={key} className="check">
                <input
                  type="checkbox"
                  checked={f[key]}
                  onChange={(e) => update(key, e.target.checked)}
                />
                {key === "sweden" ? "Sweden" : "Abroad"}
                <span aria-hidden="true">{counts[key]}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {more && (
        <More
          value={f}
          set={set}
          close={() => show(false)}
          apps={apps}
          jobs={data.jobs}
        />
      )}
      {f.board && (
        <div className="row sourceView">
          <button className="text" onClick={() => go("Sources")}>
            ← Sources
          </button>
          <strong>{data.boards.find((b) => b.id === f.board)?.name}</strong>
          <span>·</span>
          {f.allFromBoard ? "All active roles" : "Matching roles"}
          <div className="spacer" />
          <button
            className="text"
            onClick={() =>
              set({ ...f, level: "", allFromBoard: !f.allFromBoard })
            }
          >
            {f.allFromBoard ? "Only show matches" : "Show all roles"}
          </button>
        </div>
      )}
      {!apps &&
        !f.hidden &&
        ["unknown", "reviewed", "screened"].includes(f.level) && (
          <ReviewBar
            rows={rows}
            view={f.level}
            setView={(v) => update("level", v)}
          />
        )}
      <div className="split">
        <div className="left">
          <div className="results">
            <strong>
              {rows.length} {f.hidden ? "hidden " : ""}
              {rows.length === 1 ? "job" : "jobs"}
            </strong>
            {filtered && (
              <button className="text" onClick={() => set(initial)}>
                Clear all
              </button>
            )}
            <div className="spacer" />
            <Drop
              icon={ArrowDownWideNarrow}
              value={sort}
              options={[
                ...(apps ? ["Last updated"] : []),
                "Recommended",
                "Newest",
                "Recently found",
                "Company",
              ]}
              onChange={order}
            />
          </div>
          <div className="jobList" ref={list} onScroll={(e) => syncScrollFades(e.currentTarget)}>
            {rows.slice(start, end).map((j) => (
              <JobCard
                key={j.id}
                j={j}
                apps={apps}
                selected={j === current}
                select={() => setSelected(j.id)}
              />
            ))}
          </div>
          {pageCount > 1 && (
            <nav className="feedPager" aria-label="Job list pages">
              <Button disabled={pageNumber === 0} onClick={() => choosePage(pageNumber - 1)}>
                Previous
              </Button>
              <span aria-live="polite">{start + 1}–{end} of {rows.length}</span>
              <Button disabled={pageNumber + 1 >= pageCount} onClick={() => choosePage(pageNumber + 1)}>
                Next
              </Button>
            </nav>
          )}
        </div>
        {current ? (
          <Details key={current.id} j={current} />
        ) : (
          <div className="panel blank">
            <Empty
              icon={data.busy ? ScanSearch : Inbox}
              title={
                data.busy
                  ? "Looking for jobs…"
                  : filtered
                    ? "No matching jobs"
                    : apps
                      ? "No applications yet"
                      : "No jobs in your feed"
              }
            >
              {!data.busy && (
                <>
                  <p>
                    {filtered
                      ? "Try a broader search or clear the filters."
                      : apps
                        ? "Bookmark a job or change its application status to track it here."
                        : "Check your sources and search preferences."}
                  </p>
                  <Button
                    onClick={() =>
                      filtered
                        ? set(initial)
                        : go(page === "Job feed" ? "Sources" : "Job feed")
                    }
                  >
                    {filtered
                      ? "Clear filters"
                      : page === "Job feed"
                        ? "View sources"
                        : "Explore jobs"}
                  </Button>
                </>
              )}
            </Empty>
          </div>
        )}
      </div>
    </>
  );
}
