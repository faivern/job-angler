const { fork } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");
const { decision } = require("./reviews.cjs");

function worker() {
  return fork(path.join(__dirname, "local-review.cjs"), [], {
    windowsHide: true,
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: ["ignore", "ignore", "ignore", "ipc"],
  });
}

function autoReview({
  store,
  folder,
  event,
  spawn = worker,
  refreshing = () => false,
}) {
  const dir = path.join(folder, "experience-ai");
  const installed = existsSync(path.join(dir, "qwen3-4b.gguf"));
  const state = {
    installed,
    enabled: installed && store.read("autoReview", true),
    running: false,
    done: 0,
    total: 0,
    matched: 0,
    error: "",
  };
  let child,
    timer,
    timeout,
    closed = false;
  const notify = (changes = []) =>
    event({ reviewStatus: { ...state }, changes });
  function stop() {
    clearTimeout(timer);
    clearTimeout(timeout);
    timeout = null;
    const proc = child;
    child = null;
    proc?.kill();
    state.running = false;
  }
  function fail() {
    stop();
    state.error =
      "Local review stopped. Check the model and available GPU memory.";
    notify();
  }
  function schedule(delay = 600) {
    if (closed || !state.enabled || state.error || timeout) return;
    clearTimeout(timer);
    timer = setTimeout(next, delay);
  }
  function next() {
    if (refreshing()) return schedule(3000);
    try {
      const { pending, jobs } = store.batch({ limit: 8, auto: true });
      if (!jobs.length) {
        stop();
        state.total = state.done;
        notify();
        return;
      }
      if (!child) {
        state.done = state.matched = 0;
        state.running = true;
        const proc = (child = spawn());
        const onError = () => {
          if (child === proc) fail();
        };
        proc.once("error", onError);
        proc.once("exit", onError);
      }
      state.total = state.done + pending;
      notify();
      const current = child;
      timeout = setTimeout(fail, 180000);
      current.once("message", ({ results }) => {
        if (child !== current) return;
        clearTimeout(timeout);
        timeout = null;
        try {
          if (
            !Array.isArray(results) ||
            results.length !== jobs.length ||
            results.some((r, i) => r.key !== jobs[i].key)
          )
            return fail();
          const report = store.review(results, true, true);
          const changes = report.results.map((r) => ({
            key: r.key,
            matched: r.matches,
            experience: {
              ...decision(r),
              key: r.key,
              local: true,
              heading: r.heading,
            },
          }));
          state.done += changes.length;
          state.matched += changes.filter((x) => x.matched).length;
          notify(changes);
          if (
            report.skipped.some((x) => !x.reason.startsWith("Posting changed"))
          )
            return fail();
          schedule(50);
        } catch {
          fail();
        }
      });
      current.send({ dir, jobs });
    } catch {
      fail();
    }
  }
  return {
    status: () => ({ ...state }),
    schedule,
    enable(value) {
      stop();
      timeout = null;
      state.enabled = installed && !!value;
      store.write("autoReview", state.enabled);
      state.error = "";
      notify();
      schedule();
    },
    close() {
      closed = true;
      stop();
    },
  };
}
module.exports = { autoReview };
