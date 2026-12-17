import React, {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { isPending, isTracked } from "../desktop/stages.mjs";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";
import "./styles.css";
import "./glass.css";
import { GlassOverview } from "./GlassOverview";
import {
  BriefcaseBusiness,
  Layers,
  Files,
  Sparkles,
  Settings,
  Plus,
  Bell,
  RefreshCw,
  Minus,
  Square,
  X,
  ChevronRight,
  UserRound,
  Check,
  TriangleAlert,
  LayoutGrid,
  Globe2,
  Sun,
  Moon,
} from "lucide-react";
import { Ctx, api, Button, Modal, Empty, ago } from "./ui";
import {
  Setup,
  Add,
  Sources,
  Documents,
  Settings as Preferences,
  AITools,
} from "./forms";
import { Feed } from "./feed";
import { SelectionMenu } from "./SelectionMenu";
import { FetchBadge, RefreshControl } from "./RefreshControl";
const feed = ["Job feed", "Applications"];
const pages = {
  "Job map": React.lazy(() => import("./map")),
  Sources,
  Documents,
  "AI tools": AITools,
  Settings: Preferences,
};
function WindowControls() {
  return (
    <div className="frame">
      {[
        ["min", Minus, "Minimize"],
        ["max", Square, "Maximize or restore"],
        ["close", X, "Close Job Angler"],
      ].map(([op, Icon, title]) => (
        <button key={op} title={title} onClick={() => api(op)}>
          <Icon />
        </button>
      ))}
    </div>
  );
}

async function revealWorkspace() {
  const screen = document.getElementById("launch");
  if (!screen) return;
  try {
    // Let the short entrance finish on fast starts. Never wait for the looping artwork.
    const brand = screen.querySelector(".launchBrand");
    const entrance = brand
      .getAnimations()
      .find((animation) => animation.animationName === "launchEnter");
    if (entrance) await entrance.finished;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const options = {
        duration: 320,
        easing: "cubic-bezier(.4,0,.2,1)",
        fill: "forwards",
      };
      brand.animate(
        [{ transform: "none" }, { transform: "translateY(-8px) scale(.97)" }],
        options,
      );
      await screen.animate([{ opacity: 1 }, { opacity: 0 }], options).finished;
    }
  } catch {
    // The OS can cancel running animations when motion preferences change.
  } finally {
    screen.remove();
  }
}

function ReviewMeter({ status: s }) {
  const { run } = React.useContext(Ctx);
  const action = s.error ? "Retry" : s.enabled ? "Pause" : "Resume";
  return (
    <section
      className="reviewMeter"
      title={
        s.error || "Reviews experience on this computer across all locations"
      }
    >
      <div className="row">
        <Sparkles />
        Local AI
        <div className="spacer" />
        <button
          className="text"
          onClick={() =>
            run("autoReview", { enabled: !s.enabled || !!s.error })
          }
        >
          {action}
        </button>
      </div>
      <small>
        {s.error
          ? "Review stopped"
          : !s.enabled
            ? "Review paused"
            : s.running
              ? "Reviewing " + s.done + " / " + s.total
              : s.done
                ? s.done + " checked · " + s.matched + " in range"
                : "All caught up"}
      </small>
      {s.running && (
        <progress
          aria-label="Experience reviews"
          max={s.total}
          value={s.done}
        />
      )}
    </section>
  );
}
function App() {
  const [data, set] = useState(null),
    [page, route] = useState("Job feed"),
    [sourceView, setSourceView] = useState(null),
    [modal, open] = useState(""),
    [selected, setSelected] = useState(""),
    [epoch, remount] = useState(0),
    [retrying, setRetrying] = useState(false),
    [refresh, setRefresh] = useState(null),
    [msg, notify] = useState(),
    [, tick] = useState(0);
  const timer = useRef(),
    notice = useRef();
  const toast = (text, error = false) => {
    clearTimeout(timer.current);
    notify({ text, error });
    notice.current?.showPopover();
    timer.current = setTimeout(
      () => notice.current?.hidePopover(),
      error ? 6200 : 2800,
    );
  };
  async function reload() {
    set(await api("snapshot"));
  }
  async function setAppearance(mode) {
    try {
      const appearance = await api("appearance", { mode });
      set((old) => ({ ...old, appearance }));
    } catch (e) {
      toast(e.message, true);
    }
  }
  async function retryStartup() {
    setRetrying(true);
    try {
      await reload();
      notify(null);
    } catch (e) {
      notify({ text: e.message, error: true });
    } finally {
      setRetrying(false);
    }
  }
  function go(p, id = "", source = null) {
    open("");
    setSourceView(source);
    route(p);
    setSelected(id);
    remount((x) => x + 1);
  }
  // A desktop notification can outlive the card that generated it.
  const selectNotification = useEffectEvent((id) => {
    const job = data?.jobs.find(
      (j) => j.id === id || j.variants?.some((v) => v.id === id),
    );
    go(job && !isPending(job) ? "Applications" : "Job feed", id);
  });
  useEffect(() => {
    reload().catch((e) => notify({ text: e.message, error: true }));
    const off = window.jobAngler.listen((e) => {
      if (e.reviewStatus)
        set((old) => {
          if (!old) return old;
          const changes = new Map(e.changes.map((c) => [c.key, c]));
          return {
            ...old,
            reviewStatus: e.reviewStatus,
            jobs: !changes.size
              ? old.jobs
              : old.jobs.map((j) => {
                  const c = changes.get(j.experience.key);
                  return c
                    ? {
                        ...j,
                        experience: c.experience,
                        matched: c.matched && j.relevant,
                      }
                    : j;
                }),
          };
        });
      if (e.refresh) reload();
      if ("busy" in e) set((old) => (old ? { ...old, busy: e.busy } : old));
      if (e.select) selectNotification(e.select);
    });
    const t = setInterval(() => tick((x) => x + 1), 20000);
    return () => {
      off();
      clearInterval(t);
    };
  }, []);
  async function run(op, args, message) {
    try {
      const res = await api(op, args);
      await reload();
      if (message) toast(message);
      return res ?? true;
    } catch (e) {
      toast(e.message, true);
      return false;
    }
  }
  async function patch(id, patch, message) {
    try {
      const updated = await api("update", { id, patch });
      set((old) => ({
        ...old,
        jobs: old.jobs.map((j) =>
          j.id === id
            ? {
                ...j,
                ...patch,
                changed: updated.changed,
                hasDraft: !!Object.keys(updated.drafts).length,
              }
            : j,
        ),
      }));
      if (message) toast(message);
    } catch (e) {
      toast(e.message, true);
    }
  }
  async function sync(id) {
    if (refresh || data.busy) return;
    const started = Date.now();
    notice.current?.hidePopover();
    setRefresh({ started });
    try {
      const result = await api("sync", { id });
      await reload();
      if (!result.checked && !result.stopped) {
        setRefresh(null);
        toast("Add or enable a source first");
        return;
      }
      setRefresh({ started, result });
    } catch (e) {
      setRefresh(null);
      toast(e.message, true);
    }
  }
  const ready = !!data || !!msg;
  // Filter after duplicate grouping, without changing stored bookmarks or notes.
  const pending = useMemo(() => data?.jobs.filter(isPending), [data?.jobs]);
  const matchCount = useMemo(
    () => pending?.filter((job) => job.matched && !job.hidden).length ?? 0,
    [pending],
  );
  const trackedCount = useMemo(
    () => data?.jobs.filter(isTracked).length ?? 0,
    [data?.jobs],
  );
  const applications = useMemo(
    () => data?.jobs.filter((j) => isTracked(j) || (j.saved && !j.hidden)),
    [data?.jobs],
  );
  const workspace = useMemo(() => {
    if (!data) return null;
    const ids = new Set(pending.map((j) => j.id));
    return {
      ...data,
      jobs: page === "Applications" ? applications : pending,
      alerts: data.alerts.filter((a) => ids.has(a.job)),
    };
  }, [data, page, pending, applications]);
  useEffect(() => {
    if (ready) revealWorkspace();
  }, [ready]);
  if (!data)
    return (
      <div className="launchFrame">
        <WindowControls />
        {msg && (
          <div className="launchError" role="alert">
            <h2>Couldn’t open your workspace</h2>
            <p>{msg.text}</p>
            <Button
              className="primary"
              icon={RefreshCw}
              busy={retrying}
              onClick={retryStartup}
            >
              Try again
            </Button>
          </div>
        )}
      </div>
    );
  const { boards, prefs, alerts, docs, busy } = workspace;
  const enabled = boards.filter((b) => b.enabled && !b.manual),
    errors = enabled.filter((b) => b.error).length;
  const last = Math.max(0, ...enabled.map((b) => b.success));
  const complete = [
    docs.resume.trim(),
    docs.letter.trim(),
    enabled.length,
  ].filter(Boolean).length;
  const unread = alerts.filter((a) => !a.read).length;
  const add = () => open("add"),
    setup = () => open("setup"),
    close = () => open("");
  function confirmRefresh(id) {
    if (busy || refresh) return;
    if (!enabled.length) return toast("Add or enable a source first");
    open({ type: "refresh", id });
  }
  const nav = (name, Icon, count) => (
    <button
      onClick={() => go(name)}
      className={"nav " + (name === page ? "active" : "")}
    >
      <Icon />
      {name}
      {!!count && <span className="count">{count}</span>}
    </button>
  );
  const View = pages[page] || Feed;
  return (
    <Ctx.Provider
      value={{
        data: workspace,
        setAppearance,
        page,
        sourceView,
        selected,
        setSelected,
        add,
        setup,
        go,
        toast,
        reload,
        run,
        patch,
        sync: confirmRefresh,
      }}
    >
      <div className="app">
        <aside>
          <div className="brand">
            <img src="./job-angler.png" alt="" />
            Job Angler
          </div>
          <div className="group">Job search</div>
          {nav("Job feed", LayoutGrid)}
          {nav("Job map", Globe2)}
          {nav("Applications", BriefcaseBusiness, applications.length)}
          <div className="group">Workspace</div>
          {nav("Sources", Layers, boards.length)}
          {nav("Documents", Files)}
          {nav("AI tools", Sparkles)}
          {data.reviewStatus?.installed && (
            <ReviewMeter status={data.reviewStatus} />
          )}
          <div className="spacer" />
          {!prefs.setup && (
            <button className="setup" onClick={setup}>
              <div className="row">
                <strong>Set up Job Angler</strong>
                <ChevronRight />
              </div>
              <div className="progress">
                <div style={{ width: (100 * complete) / 3 + "%" }} />
              </div>
              <span>{complete} of 3 steps complete</span>
              <img alt="" src="./ridge.svg" />
            </button>
          )}
          {nav("Settings", Settings)}
          <button className="profile" onClick={() => go("Settings")}>
            <div className="avatar">
              {prefs.name ? prefs.name.charAt(0).toUpperCase() : <UserRound />}
            </div>
            <div>
              <strong>{prefs.name || "My profile"}</strong>
              <small>Local profile</small>
            </div>
            <ChevronRight />
          </button>
        </aside>
        <main>
          <WindowControls />
          <header>
            <div>
              <div className="row">
                <h1>{page}</h1>
                {(feed.includes(page) || page === "Job map") && <FetchBadge />}
              </div>
              <div className="subtitle">
                {busy ? (
                  "Checking sources…"
                ) : errors ? (
                  <button className="text error" onClick={() => go("Sources")}>
                    {errors} {errors === 1 ? "source needs" : "sources need"}{" "}
                    attention
                  </button>
                ) : last ? (
                  "Updated " + ago(last, true).toLowerCase()
                ) : (
                  "Waiting for first sync"
                )}{" "}
                <i /> {enabled.length} active{" "}
                {enabled.length === 1 ? "source" : "sources"}
              </div>
            </div>
            <div className="spacer" />
            <Button
              className="ghost toDark"
              title="Switch to dark mode"
              icon={Moon}
              onClick={() => setAppearance("dark")}
            />
            <Button
              className="ghost toLight"
              title="Switch to light mode"
              icon={Sun}
              onClick={() => setAppearance("light")}
            />
            <Button
              className="ghost bell"
              title="Notifications"
              icon={Bell}
              onClick={() => open("alerts")}
            >
              {unread > 0 ? <b /> : null}
            </Button>
            <RefreshControl
              refresh={refresh}
              finish={setRefresh}
              start={confirmRefresh}
            >
              <WindowControls />
            </RefreshControl>
            <Button icon={Plus} className="primary" onClick={add}>
              Add source
            </Button>
          </header>
          {page === "Job feed" && (
            <GlassOverview
              matches={matchCount}
              tracked={trackedCount}
              sources={enabled.length}
              unread={unread}
              go={go}
              openAlerts={() => open("alerts")}
            />
          )}
          <React.Suspense fallback={<div role="status">Loading map…</div>}>
            <View key={page + epoch} />
          </React.Suspense>
        </main>
      </div>
      {!refresh && <SelectionMenu />}
      {modal.type === "refresh" && (
        <Modal
          title={modal.id ? "Refresh this source?" : "Refresh jobs now?"}
          close={close}
        >
          <p>
            {modal.id
              ? "Check " + enabled.find((b) => b.id === modal.id)?.name
              : "Check " +
                enabled.length.toLocaleString("en-US") +
                (enabled.length === 1
                  ? " enabled source"
                  : " enabled sources")}{" "}
            for jobs now?{" "}
            {!modal.id &&
              enabled.length > 10 &&
              "This can send many requests. "}
            The workspace will pause until the refresh finishes or you stop it.
          </p>
          <div className="footer">
            <Button onClick={close}>Cancel</Button>
            <Button
              className="primary"
              icon={RefreshCw}
              disabled={busy}
              onClick={() => {
                close();
                sync(modal.id);
              }}
            >
              Refresh now
            </Button>
          </div>
        </Modal>
      )}
      {modal === "setup" && <Setup close={close} />}
      {modal === "add" && <Add close={close} />}
      {modal === "alerts" && (
        <Modal title="Notifications" close={close}>
          {alerts.length ? (
            <>
              <div className="row">
                <span>{unread} unread</span>
                <div className="spacer" />
                <button className="text" onClick={() => run("seen")}>
                  Mark all as read
                </button>
              </div>
              {alerts.map((a) => {
                const j = pending.find((j) => j.id === a.job);
                return (
                  <button
                    className="alert"
                    key={a.id}
                    disabled={!j?.matched}
                    onClick={() => {
                      if (j.hidden) patch(j.id, { hidden: false });
                      go("Job feed", a.job);
                    }}
                  >
                    {!a.read && <i className="dot" />}
                    <span>
                      {j?.title || "Listing archived"}
                      <small>
                        {j?.company} · {ago(a.stamp)}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                );
              })}
            </>
          ) : (
            <Empty icon={Bell} title="You’re all caught up">
              <p>
                New matches will appear here after the first sync.{" "}
                {workspace.nextFetchAt !== null
                  ? "Job Angler checks every " + prefs.interval + " minutes."
                  : "Automatic checking is paused."}
              </p>
              <Button onClick={() => go("Settings")}>
                Notification settings
              </Button>
            </Empty>
          )}
        </Modal>
      )}
      <div
        className={"toast " + (msg?.error ? "bad" : "")}
        ref={notice}
        popover="manual"
      >
        {msg?.error ? <TriangleAlert /> : <Check />}
        {msg?.text}
      </div>
    </Ctx.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
