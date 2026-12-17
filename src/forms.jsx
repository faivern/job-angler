import React, { useEffect, useRef, useState } from "react";
import { interests, defaultFields, fieldNames } from "../desktop/interests.mjs";
import {
  RefreshCw,
  Plus,
  Trash2,
  Pause,
  Play,
  ArrowUpRight,
  ArrowRight,
  Check,
  Copy,
  ScrollText,
  Sparkles,
  Download,
  Plug,
  FileUser,
  Save,
  SlidersHorizontal,
  Sun,
  Moon,
  Monitor,
  Palette,
  Bell,
  Folder,
  ChevronRight,
  Search,
} from "lucide-react";
import { useApp, api, Button, Field, Modal, Import, ago, Logo } from "./ui";
const names = { resume: "Master résumé", letter: "Master cover letter" };
const suggestions = [
  ["Platsbanken", "https://arbetsformedlingen.se/platsbanken"],
  ["Arbeitnow", "https://www.arbeitnow.com/api/job-board-api"],
  ["Stripe", "https://job-boards.greenhouse.io/stripe"],
  ["OpenAI", "https://jobs.ashbyhq.com/openai"],
];
function SourceForm({ done }) {
  const { data, run } = useApp();
  const [watch, setWatch] = useState(false);
  const [url, set] = useState(""),
    [name, label] = useState(""),
    [busy, wait] = useState(false);
  const add = async () => {
    wait(true);
    try {
      const b = await run(
        "add",
        { url, name, watch },
        "Source added · Checking listings",
      );
      if (b) {
        set("");
        label("");
        done?.();
      }
    } finally {
      wait(false);
    }
  };
  return (
    <div className="fields">
      <select
        aria-label="Source type"
        value={watch ? "employer" : "board"}
        onChange={(e) => setWatch(e.target.value === "employer")}
      >
        <option value="board">Job board or feed</option>
        <option value="employer">Employer watch via Platsbanken</option>
      </select>
      <Field
        label={watch ? "Employer website (optional)" : "Job board or feed URL"}
        hint={
          watch
            ? "Job Angler checks Swedish Data/IT listings on Platsbanken for this employer. The website is a shortcut."
            : "Paste a public careers page, supported recruiter homepage, job board, RSS or JSON feed. Some sites require a browser import."
        }
      >
        <input
          value={url}
          placeholder={
            watch ? "https://company.se" : "https://jobs.ashbyhq.com/company"
          }
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && url.trim()) add();
          }}
        />
      </Field>
      <Field label={watch ? "Employer name" : "Source name (optional)"}>
        <input
          value={name}
          onChange={(e) => label(e.target.value)}
          placeholder={
            watch ? "Registered company name" : "Detected from the link"
          }
        />
      </Field>
      {!watch && (
        <div className="examples">
          {suggestions
            .filter(([n]) => !data.boards.some((b) => b.name === n))
            .map(([n, u]) => (
              <button
                key={n}
                onClick={() => {
                  set(u);
                  label(n);
                }}
              >
                {n}
              </button>
            ))}
        </div>
      )}
      <Button
        className="primary"
        icon={Plus}
        busy={busy}
        disabled={busy || !(watch ? name : url).trim()}
        onClick={add}
      >
        Add source
      </Button>
    </div>
  );
}
export function Add({ close }) {
  const [manual, toggle] = useState(false),
    [input, set] = useState({});
  const { run, go } = useApp();
  const bind = (k) => ({
    value: input[k] || "",
    onChange: (e) => set({ ...input, [k]: e.target.value }),
  });
  return (
    <Modal title={manual ? "Save a single job" : "Add a source"} close={close}>
      {manual ? (
        <div className="fields">
          <p>
            Use this for listings behind a sign-in or on unsupported boards. A
            single job goes into Applications as a bookmark without automatic
            updates.
          </p>
          <Field label="Job URL">
            <input {...bind("url")} placeholder="https://…" />
          </Field>
          <Field label="Job title">
            <input {...bind("title")} />
          </Field>
          <Field label="Employer">
            <input {...bind("company")} />
          </Field>
          <Field label="Location">
            <input {...bind("location")} />
          </Field>
          <Field label="Job description">
            <textarea rows={6} {...bind("description")} />
          </Field>
          <Button
            className="primary"
            icon={Save}
            onClick={async () => {
              const j = await run(
                "savePosting",
                input,
                "Bookmarked in Applications",
              );
              if (j) go("Applications", j.id);
            }}
          >
            Save job
          </Button>
        </div>
      ) : (
        <SourceForm done={close} />
      )}
      <div className="footer">
        <button className="text" onClick={() => toggle(!manual)}>
          {manual
            ? "Back to automatic sources"
            : "Can’t import a board? Save a single job"}
        </button>
      </div>
    </Modal>
  );
}
export function Sources() {
  const { data, run, sync, add, go, toast } = useApp();
  const [browser, setBrowser] = useState(null);
  const [remove, set] = useState();
  const [query, search] = useState(""),
    [scope, filter] = useState("");
  const sector = data.boards.filter((b) => b.sector);
  const municipalities = sector.filter(
    (b) => b.sector === "municipality",
  ).length;
  const agencies = sector.length - municipalities;
  const gaps = sector.filter((b) => b.error || !b.success || !b.enabled).length;
  const index = React.useMemo(() => {
    const map = new Map();
    for (const job of data.jobs)
      for (const id of job.sources) {
        if (!map.has(id)) map.set(id, []);
        map.get(id).push(job);
      }
    return map;
  }, [data.jobs]);
  const visible = data.boards.filter((b) => {
    const type = b.manual
      ? "browser"
      : b.kind === "Employer watch"
        ? "watch"
        : "direct";
    const match = [
      b.name,
      b.provider,
      b.kind,
      b.url,
      b.code,
      b.place,
      b.kind === "Employer watch" ? "Platsbanken" : "",
      ...(b.aliases || []),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
    return (
      match &&
      (!scope ||
        scope === type ||
        scope === b.sector ||
        (scope === "gaps" &&
          b.sector &&
          (!b.enabled || !b.success || b.error)) ||
        (scope === "issues" && !b.manual && b.error && b.enabled) ||
        (scope === "paused" && !b.enabled))
    );
  });
  return (
    <div className="scroll content">
      <div className="panel box">
        <div className="row">
          <h3>Connected sources</h3>
          <span className="pill">
            {visible.length === data.boards.length
              ? visible.length
              : visible.length + " of " + data.boards.length}
          </span>
        </div>
        <p>
          Select a match count to browse that source. Browser imports require a
          copied selection of job links.
        </p>
        <div className="row coverage">
          <strong>Sweden</strong>
          <button onClick={() => filter("municipality")}>
            {municipalities}/290 municipalities
          </button>
          <button onClick={() => filter("agency")}>
            {agencies}/252 agencies
          </button>
          {!!gaps && (
            <button onClick={() => filter("gaps")}>{gaps} need review</button>
          )}
          <div className="spacer" />
          {sector.length < 542 && (
            <Button
              disabled={data.busy}
              onClick={() =>
                run("publicSector", {}, "Checking Swedish public sources")
              }
            >
              {sector.length ? "Restore missing" : "Add public sector"}
            </Button>
          )}
        </div>
        <div className="row sourceFilters">
          <Search aria-hidden="true" />
          <input
            type="search"
            aria-label="Search sources"
            placeholder="Search by name, website or provider"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Filter sources"
            style={{ maxWidth: 220 }}
            value={scope}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All sources</option>
            <option value="direct">Direct sources</option>
            <option value="watch">Employer watches</option>
            <option value="municipality">Municipalities</option>
            <option value="agency">Government agencies</option>
            <option value="gaps">Public coverage gaps</option>
            <option value="browser">Browser imports</option>
            <option value="issues">Sync errors</option>
            <option value="paused">Paused</option>
          </select>
        </div>
        {["agency", "municipality", "gaps"].includes(scope) && (
          <p>
            Based on Statistics Sweden’s 2026 directory. Employer watches cover
            Platsbanken Data/IT only. Direct boards also check Platsbanken. The
            green dot marks a successful check, even when no jobs were listed.
          </p>
        )}
        {scope === "watch" && (
          <p>
            These watches match employer names in Platsbanken’s Swedish Data/IT
            listings. Each website link opens the employer’s own page when
            available.
          </p>
        )}
        {!visible.length && !!data.boards.length && (
          <p>No sources match these filters.</p>
        )}
        {visible.map((b) => {
          const entries = index.get(b.id) || [];
          const matches = entries.filter((j) => j.matched && !j.hidden).length;
          const expired = entries.filter((j) => !j.active).length;
          return (
            <div className="board" key={b.id}>
              <Logo name={b.name} />
              <div className="boardName">
                <button
                  className="link"
                  title={b.website || b.url}
                  onClick={() => api("open", { url: b.website || b.url })}
                >
                  {b.name}
                  <ArrowUpRight />
                </button>
                <small>
                  {b.manual
                    ? "Browser import"
                    : b.kind === "Employer watch"
                      ? "Employer watch · Platsbanken"
                      : (b.provider || b.kind) +
                        (b.sector ? " + Platsbanken" : "")}
                  {b.enabled && (
                    <>
                      {" "}
                      ·{" "}
                      <button
                        className="sourceCount"
                        disabled={!entries.length}
                        onClick={() =>
                          go("Job feed", "", { id: b.id, all: false })
                        }
                      >
                        {matches} matches of {entries.length}
                      </button>
                    </>
                  )}
                  {expired > 0 && " · " + expired + " expired"}
                </small>
              </div>
              <div
                className="boardMsg"
                title={
                  b.success
                    ? "Last successful check · " +
                      new Date(b.success).toLocaleString()
                    : "No successful check yet"
                }
              >
                {!b.enabled ? (
                  "Paused"
                ) : b.manual ? (
                  b.success ? (
                    "Imported " + ago(b.success).toLowerCase()
                  ) : ["Indeed", "Jooble"].includes(b.provider) ? (
                    "Automated access blocked"
                  ) : (
                    "Automated access rate-limited"
                  )
                ) : b.error ? (
                  <span className="error">{b.error}</span>
                ) : b.success ? (
                  <>
                    <i className="dot" /> Checked {ago(b.success).toLowerCase()}
                  </>
                ) : (
                  "Checking…"
                )}
              </div>
              {b.manual ? (
                <Button disabled={!b.enabled} onClick={() => setBrowser(b)}>
                  Import links
                </Button>
              ) : (
                <Button
                  title="Refresh source"
                  className="ghost"
                  icon={RefreshCw}
                  disabled={!b.enabled || data.busy}
                  onClick={() => sync(b.id)}
                />
              )}
              <Button
                title={b.enabled ? "Pause source" : "Enable source"}
                icon={b.enabled ? Pause : Play}
                className="ghost"
                onClick={() => run("toggle", { id: b.id, on: !b.enabled })}
              />
              <Button
                title="Remove source"
                className="ghost"
                icon={Trash2}
                onClick={() => set(b)}
              />
            </div>
          );
        })}
        {!data.boards.length && (
          <Button icon={Plus} onClick={add}>
            Add a source
          </Button>
        )}
      </div>
      <div className="panel box">
        <h3>Source tips</h3>
        <p>
          Use a company’s public board link to follow all its openings. For
          Platsbanken, use a search with a q parameter or add the portal to
          follow Sweden’s 100 most recent Data/IT listings. Other search
          parameters on the portal may be ignored.
        </p>
        <p>
          Teamtailor boards use their public feeds. LinkedIn’s jobs homepage
          follows software engineering and cybersecurity in Sweden and may limit
          automatic access. Nordic Tech Jobs follows the latest jobs for your
          selected country. Some sites provide only titles and links.
        </p>
      </div>
      {browser && (
        <Modal
          title={"Import links from " + browser.name}
          close={() => setBrowser(null)}
        >
          <p>
            Open the site in your browser and select the job cards you want.
            Copy them with Ctrl+C, then return to Job Angler. Only linked titles
            from this site are imported.
          </p>
          <p>
            For a map, switch to a list of vacancies first. If the site only
            provides a single posting, use Add source → Save a single job.
          </p>
          <div className="footer">
            <Button
              icon={ArrowUpRight}
              onClick={() => api("open", { url: browser.url })}
            >
              Open website
            </Button>
            <Button
              className="primary"
              icon={Copy}
              onClick={async () => {
                const count = await run("importLinks", { id: browser.id });
                if (count) {
                  toast(count + " linked jobs imported");
                  setBrowser(null);
                  go("Job feed", "", { id: browser.id, all: true });
                }
              }}
            >
              Import from clipboard
            </Button>
          </div>
        </Modal>
      )}
      {remove && (
        <Modal title={"Remove " + remove.name + "?"} close={() => set(null)}>
          <p>
            Its listings will leave the feed. Your saved jobs and tracked
            applications will stay available.
          </p>
          <div className="footer">
            <Button onClick={() => set(null)}>Cancel</Button>
            <Button
              className="danger"
              onClick={() => {
                run("remove", { id: remove.id }, "Source removed");
                set(null);
              }}
            >
              Remove source
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function DocumentField({ k, docs, set }) {
  const change = (text) => set({ ...docs, [k]: text });
  return (
    <div className="doc">
      <div className="row">
        {k === "resume" ? <FileUser /> : <ScrollText />}
        <h3>{names[k]}</h3>
        <div className="spacer" />
        <Import onText={change} />
      </div>
      <textarea
        aria-label={names[k]}
        maxLength={80000}
        value={docs[k]}
        onChange={(e) => change(e.target.value)}
        placeholder={
          "Paste your " +
          (k === "resume" ? "résumé" : "general cover letter") +
          " here or import a PDF, DOCX, Markdown or text file…"
        }
      />
      <small>
        {docs[k].trim()
          ? docs[k].trim().split(/\s+/).length + " words"
          : "Text only"}{" "}
        · Check imported formatting before saving.
      </small>
    </div>
  );
}
export function Documents() {
  const { data, run } = useApp();
  const [docs, set] = useState(data.docs);
  return (
    <div className="scroll content">
      <div className="panel box">
        <h3>Master documents</h3>
        <p>
          These are the originals for all your applications. Tailored copies are
          saved separately for each job.
        </p>
        <div className="docGrid">
          {Object.keys(names).map((k) => (
            <DocumentField key={k} k={k} docs={docs} set={set} />
          ))}
        </div>
        <div className="footer">
          <small>Stored locally on this computer</small>
          <Button
            className="primary"
            icon={Save}
            onClick={() => run("docs", docs, "Master documents saved")}
          >
            Save documents
          </Button>
        </div>
      </div>
      <div className="panel box">
        <h3>Application drafts</h3>
        <p>
          Open a job and choose Tailor with AI to create drafts. Review them
          before sharing with an employer.
        </p>
        {data.jobs
          .filter((j) => j.hasDraft)
          .map((j) => (
            <DraftRow key={j.id} j={j} />
          ))}
      </div>
    </div>
  );
}
function DraftRow({ j }) {
  const [full, set] = useState();
  return (
    <>
      <button
        className="draftRow"
        onClick={async () => set(await api("get", { id: j.id }))}
      >
        <Logo name={j.company} />
        {j.title} · {j.company}
        <ChevronRight />
      </button>
      {full && <Tailor j={full} close={() => set(null)} />}
    </>
  );
}
export function Setup({ close }) {
  const { data, run, go } = useApp();
  const [docs, set] = useState(data.docs),
    [step, next] = useState(0);
  async function advance() {
    if (step < 2) {
      await run("docs", docs);
      next(step + 1);
    } else {
      await run("prefs", { setup: true }, "Workspace ready");
      close();
      go("Job feed");
    }
  }
  return (
    <Modal
      eyebrow={"SET UP JOB ANGLER  /  " + (step + 1) + " OF 3"}
      title={
        [
          "Start with your résumé",
          "Add your cover letter",
          "Choose your job sources",
        ][step]
      }
      close={close}
    >
      <div className="steps">
        {[0, 1, 2].map((n) => (
          <i key={n} className={n <= step ? "filled" : ""} />
        ))}
      </div>
      {step < 2 ? (
        <>
          <p>
            Import or paste a master copy. It stays on this device until you
            choose to share it. You can edit it later in Documents.
          </p>
          <DocumentField
            k={step === 0 ? "resume" : "letter"}
            docs={docs}
            set={set}
          />
        </>
      ) : (
        <>
          <p>
            Toggle the boards you want Job Angler to check. You can add more at
            any time.
          </p>
          <div className="examples setupSources">
            {data.boards.map((b) => (
              <button
                className={b.enabled ? "active" : ""}
                key={b.id}
                onClick={() => run("toggle", { id: b.id, on: !b.enabled })}
              >
                {b.enabled ? <Check /> : <Plus />}
                {b.name}
              </button>
            ))}
          </div>
          <SourceForm />
        </>
      )}
      <div className="footer">
        <Button
          className="ghost"
          onClick={() => (step ? next(step - 1) : close())}
        >
          {step ? "Back" : "Later"}
        </Button>
        <Button className="primary" onClick={advance}>
          {step === 2
            ? "Finish setup"
            : docs[step ? "letter" : "resume"].trim()
              ? "Save and continue"
              : "Skip for now"}{" "}
          <ArrowRight />
        </Button>
      </div>
    </Modal>
  );
}
export function Tailor({ j, close }) {
  const { data, toast, patch, go } = useApp();
  const [drafts, set] = useState({ resume: "", letter: "", ...j.drafts }),
    [tab, toggle] = useState("resume"),
    [busy, wait] = useState(false),
    [confirm, ask] = useState(false);
  const ready = !!data.docs.resume.trim(),
    local = data.prefs.provider === "Ollama";
  const change = (v) => {
    ask(false);
    set({ ...drafts, [tab]: v });
  };
  async function generate() {
    if (!confirm && (drafts.resume || drafts.letter)) {
      ask(true);
      return;
    }
    wait(true);
    try {
      set(await api("generate", { id: j.id }));
      ask(false);
      toast("Drafts ready for review");
    } catch (e) {
      toast(e.message, true);
    } finally {
      wait(false);
    }
  }
  async function exportAs(format) {
    try {
      if (
        await api("export", {
          name: j.company + " " + tab,
          format,
          text: drafts[tab],
        })
      )
        toast("Document exported");
    } catch (e) {
      toast(e.message, true);
    }
  }
  const parse = () => {
    try {
      const x = JSON.parse(
        drafts[tab]
          .trim()
          .replace(/^\x60{3}(?:json)?|\x60{3}$/gi, "")
          .trim(),
      );
      if (typeof x.resume !== "string" || typeof x.letter !== "string")
        throw Error();
      set({ resume: x.resume, letter: x.letter });
      toast("Both drafts loaded");
    } catch {
      toast(
        "Paste the complete JSON object from your assistant into the editor first.",
        true,
      );
    }
  };
  return (
    <Modal
      wide
      title="Tailor with AI"
      eyebrow={j.company + "  /  " + j.title}
      close={close}
    >
      <div className="callout">
        <Sparkles />
        <div>
          <strong>
            {!ready
              ? "Add a master résumé to get started"
              : local
                ? "Generate locally with Ollama"
                : data.key
                  ? "Generate with OpenAI"
                  : "Use your own assistant"}
          </strong>
          <p>
            {!ready
              ? "You can still write and save drafts here."
              : local || data.key
                ? "Generate sends both master documents and this listing to " +
                  (local ? "your local Ollama service." : "OpenAI.")
                : "Copy a prompt with your master documents and this job. Paste the JSON response into either editor and choose Load JSON."}
          </p>
          <div className="row">
            {ready && (
              <Button
                icon={Copy}
                onClick={async () => {
                  await api("prompt", { id: j.id });
                  toast("Prompt and documents copied");
                }}
              >
                Copy prompt
              </Button>
            )}
            {ready && (local || data.key) ? (
              <Button
                className="ai"
                icon={Sparkles}
                busy={busy}
                onClick={generate}
              >
                {confirm ? "Replace both drafts" : "Generate drafts"}
              </Button>
            ) : (
              <Button
                onClick={() => {
                  close();
                  go(ready ? "AI tools" : "Documents");
                }}
              >
                {ready ? "Connect AI" : "Open Documents"}
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="tabs">
        {["resume", "letter"].map((k) => (
          <button
            className={tab === k ? "current" : ""}
            onClick={() => toggle(k)}
            key={k}
          >
            {k === "resume" ? "Résumé" : "Cover letter"}
          </button>
        ))}
        <div className="spacer" />
        <button onClick={parse}>Load JSON</button>
      </div>
      <textarea
        className="draft"
        maxLength={80000}
        value={drafts[tab]}
        disabled={busy}
        onChange={(e) => change(e.target.value)}
        placeholder="Write, generate or paste your draft here…"
      />
      <small>
        Verify dates, skills and claims. Saving replaces this job’s drafts only.
      </small>
      <div className="footer">
        <div className="row">
          <Button
            icon={Copy}
            disabled={!drafts[tab]}
            onClick={() => {
              api("copy", { text: drafts[tab] });
              toast("Copied");
            }}
          >
            Copy
          </Button>
          <Button
            icon={Download}
            disabled={!drafts[tab]}
            onClick={() => exportAs("pdf")}
          >
            PDF
          </Button>
          <Button disabled={!drafts[tab]} onClick={() => exportAs("txt")}>
            TXT
          </Button>
        </div>
        <Button
          icon={Check}
          className="primary"
          disabled={busy}
          onClick={async () => {
            await patch(
              j.id,
              {
                drafts,
                ...(!j.stage || j.stage === "Not applied"
                  ? { stage: "Preparing" }
                  : {}),
              },
              "Drafts saved to application",
            );
            close();
          }}
        >
          Save drafts
        </Button>
      </div>
    </Modal>
  );
}
export function AITools() {
  const { data, run, toast } = useApp();
  const [p, set] = useState(data.prefs),
    [apiKey, key] = useState(""),
    [share, allow] = useState(false);
  const local = p.provider === "Ollama",
    field = local ? "localModel" : "model";
  const config = JSON.parse(data.config);
  if (share) config.mcpServers["job-angler"].env.SCOUT_SHARE_DOCUMENTS = "1";
  const json = JSON.stringify(config, null, 2);
  return (
    <div className="scroll content">
      <div className="panel box">
        <h3>
          <Sparkles />
          Document tailoring
        </h3>
        <p>
          Use an API provider for one-click drafts or copy a job-specific prompt
          for any assistant. Generation only runs when you request it.
        </p>
        <div className="fields two">
          <Field label="Provider">
            <select
              value={p.provider}
              onChange={(e) => set({ ...p, provider: e.target.value })}
            >
              <option>OpenAI</option>
              <option>Ollama</option>
            </select>
          </Field>
          <Field label="Model">
            <input
              value={p[field]}
              onChange={(e) => set({ ...p, [field]: e.target.value })}
            />
          </Field>
        </div>
        {local ? (
          <p>
            Use an installed model on your local Ollama service at
            127.0.0.1:11434. Choose a model with sufficient context for both
            documents and the job.
          </p>
        ) : (
          <Field
            label="OpenAI API key"
            hint="Stored with OS encryption. Generation sends the job and master documents to OpenAI and may incur API charges."
          >
            <input
              type="password"
              autoComplete="off"
              placeholder={data.key ? "Key saved · paste to replace" : "sk-…"}
              value={apiKey}
              onChange={(e) => key(e.target.value)}
            />
          </Field>
        )}
        <div className="footer">
          {data.key && !local ? (
            <Button
              onClick={() => {
                key("");
                run("prefs", { forget: true }, "Key removed");
              }}
            >
              Remove key
            </Button>
          ) : (
            <span />
          )}
          <Button
            className="primary"
            onClick={async () => {
              await run(
                "prefs",
                {
                  provider: p.provider,
                  [field]: p[field],
                  apiKey: local ? "" : apiKey,
                },
                "AI settings saved",
              );
              key("");
            }}
          >
            Save AI settings
          </Button>
        </div>
      </div>
      <div className="panel box">
        <h3>
          <Plug />
          Connect an assistant via MCP
        </h3>
        <p>
          Use Node.js 24+ and add this configuration to a trusted assistant that
          supports local MCP over stdio. It can search jobs, read notes, update
          applications, review experience, manage drafts and add sources. For
          review-only access, open Job feed → Experience unknown → Review with
          Dot. No tool submits applications.
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => allow(e.target.checked)}
          />
          Include permission to read my master documents and drafts in this
          configuration
        </label>
        <pre>{json}</pre>
        <Button
          icon={Copy}
          onClick={() => {
            api("copy", { text: json });
            toast("MCP configuration copied");
          }}
        >
          Copy configuration
        </Button>
      </div>
    </div>
  );
}
export function Settings() {
  const { data, run, setup, setAppearance, reload, toast } = useApp();
  const [p, set] = useState(data.prefs);
  const [status, report] = useState("Search changes save automatically");
  const revision = useRef(0);
  // Persist the small patch immediately. Rebuild the full feed just once on exit.
  useEffect(
    () => () => {
      if (revision.current) reload().catch((e) => toast(e.message, true));
    },
    [],
  );
  function saveSearch(patch) {
    set((old) => ({ ...old, ...patch }));
    const current = ++revision.current;
    report("Saving…");
    api("prefs", patch)
      .then(() => {
        if (current === revision.current) report("Saved locally");
      })
      .catch((e) => {
        if (current === revision.current) {
          report("Couldn’t save changes");
          toast(e.message, true);
        }
      });
  }
  const bind = (k) => ({
    value: p[k],
    onChange: (e) => saveSearch({ [k]: e.target.value }),
  });
  return (
    <div className="scroll content">
      <div className="panel box appearance">
        <div>
          <h3>
            <Palette />
            Appearance
          </h3>
          <small>Changes save immediately. System follows Windows.</small>
        </div>
        <div role="group" aria-label="Appearance">
          {[
            [Sun, "Light"],
            [Moon, "Dark"],
            [Monitor, "System"],
          ].map(([Icon, label]) => (
            <button
              key={label}
              aria-pressed={data.appearance === label.toLowerCase()}
              onClick={() => setAppearance(label.toLowerCase())}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="panel box">
        <div className="row">
          <h3>
            <SlidersHorizontal />
            Search preferences
          </h3>
          <div className="spacer" />
          <small role="status">{status}</small>
        </div>
        <p>
          The feed and alerts include the last 30 days plus open applications.
          Bookmarks and tracked jobs remain in Applications.
        </p>
        <div className="fields two">
          <Field label="Display name">
            <input {...bind("name")} placeholder="My workspace" />
          </Field>
          <Field label="Match jobs by">
            <select {...bind("focus")}>
              <option value="tech">Selected fields or keywords</option>
              <option value="custom">Custom keywords only</option>
              <option value="all">All roles</option>
            </select>
          </Field>
        </div>
        {p.focus === "tech" && (
          <div role="group" aria-label="Fields of interest">
            <div className="row">
              <strong>Fields of interest</strong>
              <div className="spacer" />
              <button
                className="text"
                onClick={() => saveSearch({ fields: fieldNames })}
              >
                Select all
              </button>
              <button
                className="text"
                onClick={() => saveSearch({ fields: defaultFields })}
              >
                Use defaults
              </button>
            </div>
            <div className="interestGrid">
              {interests.map(({ name, examples }) => {
                const checked = p.fields.includes(name);
                return (
                  <label className="check interestChoice" key={name}>
                    <input
                      type="checkbox"
                      aria-label={name}
                      checked={checked}
                      disabled={checked && p.fields.length === 1}
                      onChange={() =>
                        saveSearch({
                          fields: checked
                            ? p.fields.filter((f) => f !== name)
                            : [...p.fields, name],
                        })
                      }
                    />
                    <span>
                      <strong>{name}</strong>
                      <small>{examples}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
        <div className="fields two">
          <Field
            label="Include job title keywords"
            hint={
              p.focus === "custom" && !p.include.trim()
                ? "Add a keyword to show matching jobs."
                : "Any keyword can qualify a title. Separate with commas."
            }
          >
            <input
              {...bind("include")}
              disabled={p.focus === "all"}
              placeholder="e.g. trainee, IT-samordnare, säkerhetsanalytiker"
            />
          </Field>
          <Field
            label="Exclude job title keywords"
            hint="Exclusions take priority."
          >
            <input
              {...bind("exclude")}
              placeholder="e.g. senior, chef, gruppledare"
            />
          </Field>
        </div>
        <Field
          label="Preferred locations"
          hint="In order of preference. Recommended sorting also considers recency, remote work and employer variety."
        >
          <input {...bind("prefer")} />
        </Field>
        <hr />
        <h3>Experience</h3>
        <p>
          Recommended jobs start with graduate and entry-level roles, followed
          by preferred experience, then required experience. Limits apply to the
          minimum stated in each posting. A limit hides senior roles and keeps
          unclear listings in Experience unknown.
        </p>
        <div className="fields two">
          <Field label="Minimum years">
            <select
              value={p.minYears}
              disabled={p.maxYears === -1}
              onChange={(e) => saveSearch({ minYears: +e.target.value })}
            >
              {Array.from({ length: Math.max(p.maxYears, 0) + 1 }, (_, i) => (
                <option value={i} key={i}>
                  {i === 0 ? "0 · New graduate" : i}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Maximum years">
            <select
              value={p.maxYears}
              onChange={(e) =>
                saveSearch({
                  maxYears: +e.target.value,
                  minYears: Math.max(0, Math.min(p.minYears, +e.target.value)),
                })
              }
            >
              {Array.from({ length: 21 }, (_, i) => (
                <option value={i} key={i}>
                  {i}
                </option>
              ))}
              <option value={-1}>Any · Include senior and unknown</option>
            </select>
          </Field>
        </div>
      </div>
      <div className="panel box">
        <h3>
          <Bell />
          Automatic updates
        </h3>
        <div className="fields two">
          <Field label="Check for new jobs">
            <select
              value={p.interval}
              onChange={(e) => set({ ...p, interval: +e.target.value })}
            >
              {[2, 5, 10, 15, 30, 60, 0].map((t) => (
                <option key={t} value={t}>
                  {t ? "Every " + t + " minutes" : "Manual only"}
                </option>
              ))}
            </select>
          </Field>
          <label className="check">
            <input
              type="checkbox"
              checked={p.notify}
              onChange={(e) => set({ ...p, notify: e.target.checked })}
            />
            Desktop alerts for new matches
          </label>
        </div>
        <small>
          Leave Job Angler open or minimized to keep checking. The first import
          of each source is silent.
        </small>
        <div className="footer">
          <Button onClick={setup}>Run setup again</Button>
          <Button
            className="primary"
            onClick={() =>
              run(
                "prefs",
                { interval: p.interval, notify: p.notify },
                "Preferences saved",
              )
            }
          >
            Save preferences
          </Button>
        </div>
      </div>
      <div className="panel box">
        <h3>
          <Folder />
          Local storage
        </h3>
        <p>
          Search settings are saved in <strong>search-preferences.json</strong>{" "}
          in this folder. Your documents, jobs, notes and a backup of search
          settings live in a local SQLite database. Only the API key is
          encrypted. Keep this folder private.
        </p>
        <code>{data.folder}</code>
      </div>
    </div>
  );
}
