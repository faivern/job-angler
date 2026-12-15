import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Clock3,
  Pause,
  RefreshCw,
  Square,
  TriangleAlert,
} from "lucide-react";
import { api, Button, useApp } from "./ui";
import { FishingLake } from "./FishingLake";
import "./refresh.css";

const format = (n) => n.toLocaleString("en-US");
function minutesSeconds(seconds) {
  return [Math.floor(seconds / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function FetchBadge() {
  const {
    data: { busy, nextFetchAt, prefs },
  } = useApp();
  if (busy)
    return (
      <span className="fetchBadge">
        <RefreshCw className="spin" />
        Fetching…
      </span>
    );
  if (nextFetchAt === null)
    return (
      <span
        className="fetchBadge off"
        title={
          prefs.interval
            ? "Enable a source to resume automatic checks"
            : "Automatic updates are off in Settings"
        }
      >
        <Pause />
        {prefs.interval ? "Paused" : "Manual only"}
      </span>
    );
  return <Countdown due={nextFetchAt} interval={prefs.interval} />;
}

function Countdown({ due, interval }) {
  // Use the deadline after sleep or minimization instead of counting timer ticks.
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const seconds = Math.ceil((due - now) / 1000);
  const title =
    seconds > 0
      ? "Next source due at " +
        new Date(due).toLocaleTimeString() +
        " · Every " +
        interval +
        " minutes"
      : "Waiting for the next automatic check";
  return (
    <span className="fetchBadge" role="timer" title={title}>
      <Clock3 />
      {seconds > 0
        ? "Next fetch in " + minutesSeconds(seconds)
        : "Fetch due now"}
    </span>
  );
}

function Elapsed({ started }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [started]);
  return minutesSeconds(seconds);
}

// Keep frequent progress ticks local so the feed and map don't re-render for every board.
export function RefreshControl({ refresh, finish, start, children }) {
  const { data } = useApp();
  const [progress, update] = useState(data.progress);
  useLayoutEffect(() => {
    if (refresh?.started) update(null);
  }, [refresh?.started]);
  useEffect(
    () =>
      window.jobAngler.listen((e) => {
        if ("progress" in e) update(e.progress);
      }),
    [],
  );
  const current = refresh?.result || progress;
  const { checked = 0, total = 0, fetched = 0, phase } = current || {};
  const percent = total ? Math.floor((100 * checked) / total) : 0;
  return (
    <>
      <Button icon={RefreshCw} busy={data.busy} onClick={() => start()}>
        {data.busy && !refresh && total
          ? phase === "update"
            ? "Updating…"
            : percent + "% · " + format(fetched) + " fetched"
          : "Refresh"}
      </Button>
      {refresh &&
        createPortal(
          <RefreshDialog
            refresh={refresh}
            progress={current}
            percent={percent}
            finish={finish}
          >
            {children}
          </RefreshDialog>,
          document.body,
        )}
    </>
  );
}

function RefreshDialog({ refresh, progress, percent, finish, children }) {
  const dialog = useRef(null);
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState("");
  const { started, result } = refresh;
  const { checked = 0, total, fetched = 0, phase, name } = progress || {};
  const issues = result?.errors.length;
  const stopped = result?.stopped;
  const done = !!result;
  const updating = phase === "update";
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => finish(null), issues ? 4500 : 2100);
    return () => clearTimeout(timer);
  }, [done, issues, finish]);
  async function stop() {
    setStopping(true);
    setProblem("");
    try {
      await api("stopSync");
    } catch (e) {
      setProblem(e.message);
      setStopping(false);
    }
  }
  let title = "Fishing for jobs";
  let status = name ? "Checking " + name : "Checking sources…";
  if (!progress) status = "Preparing your sources…";
  if (phase === "match")
    status = "Matching employers" + (name ? " · " + name : "");
  if (stopping) status = "Stopping refresh…";
  if (updating) status = "Updating your feed…";
  if (done) {
    title = stopped
      ? "Refresh stopped"
      : issues
        ? "Refresh finished"
        : "Feed updated";
    status = issues
      ? format(issues) +
        (issues === 1 ? " check failed" : " checks failed") +
        " · See Sources for details"
      : stopped
        ? "Completed checks have been saved."
        : "You’re up to date";
  }
  return (
    <dialog
      ref={dialog}
      className="refreshScreen"
      aria-labelledby="refreshTitle"
      onCancel={(event) => {
        event.preventDefault();
        if (done) finish(null);
      }}
    >
      {children}
      <section className={"refreshCard" + (done ? " finished" : "")}>
        <FishingLake />
        <div className="refreshBody">
          <div className="row">
            <h2 id="refreshTitle" aria-live="polite">
              {title}
            </h2>
            <div className="spacer" />
            <strong className="refreshPercent">
              {percent}
              <span>%</span>
            </strong>
          </div>
          <div
            className={"refreshTrack" + (!checked ? " casting" : "")}
            role="progressbar"
            aria-label="Sources checked"
            aria-valuenow={total ? percent : undefined}
            aria-valuetext={
              total ? checked + " of " + total + " sources checked" : undefined
            }
          >
            <div
              style={{ width: total ? (100 * checked) / total + "%" : "0%" }}
            />
          </div>
          <div
            className={"refreshStatus" + (issues || problem ? " error" : "")}
          >
            {issues || problem ? <TriangleAlert /> : done ? <Check /> : <i />}
            <span>{problem || status}</span>
          </div>
          <dl className="refreshStats">
            <div>
              <dt>Sources checked</dt>
              <dd>
                {format(checked)}
                {total > 0 && <span> / {format(total)}</span>}
              </dd>
            </div>
            <div>
              <dt>Jobs fetched</dt>
              <dd>{format(fetched)}</dd>
            </div>
            <div>
              <dt>{done ? "New matches" : "Elapsed"}</dt>
              <dd>
                {done ? (
                  format(result.alerts.length)
                ) : (
                  <Elapsed started={started} />
                )}
              </dd>
            </div>
          </dl>
          <div className="refreshActions">
            {done ? (
              <Button icon={Check} onClick={() => finish(null)}>
                Done
              </Button>
            ) : (
              <Button
                icon={Square}
                disabled={stopping || updating}
                onClick={stop}
              >
                {updating
                  ? "Finishing…"
                  : stopping
                    ? "Stopping…"
                    : "Stop refresh"}
              </Button>
            )}
          </div>
        </div>
      </section>
    </dialog>
  );
}
