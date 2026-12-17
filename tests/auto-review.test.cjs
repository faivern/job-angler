const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { dbOpen } = require("../desktop/store.cjs");
const { autoReview } = require("../desktop/auto-review.cjs");
const { interpret } = require("../desktop/local-review.cjs");
const { cue, excerpts } = require("../desktop/screen.cjs");

const text = "Du har arbetat med Java en längre tid.";
function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "angler-local-"));
  const store = dbOpen(folder, false);
  const board = store.add("https://example.org/jobs");
  function add(i, description = text) {
    store.ingest(board, [
      {
        id: String(i).padStart(24, "0"),
        company: "Example",
        title: "Python developer",
        location: "Lund",
        description,
      },
    ]);
  }
  const dir = path.join(folder, "experience-ai");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "qwen3-4b.gguf"), "test");
  t.after(() => {
    store.db.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  return { folder, store, add };
}

test("Screening skips missing text and jobs without experience cues, keeping records recoverable", (t) => {
  const { store, add } = fixture(t);
  for (const [i, s] of [
    "",
    "Vi söker en utvecklare inom IT.",
    text,
    "Tidigare arbetslivserfarenhet är meriterande.",
    "You have worked with incident response.",
    "This could be your first job.",
    "Senior role",
    "3 years of experience",
  ].entries())
    add(i, s);
  assert.equal(store.list().filter((j) => j.experience.screened).length, 2);
  assert.equal(store.batch().pending, 4);
  add(1, "Du har erfarenhet av programmering.");
  assert.equal(store.batch().pending, 5);
  assert.equal(cue.test("Vi söker dig som jobbat länge med IT."), true);
});
test("Local decisions require verifiable evidence, numeric years and optional wording", () => {
  assert.equal(
    interpret("x", excerpts("Up to 9 years of experience."), "required 9 1")
      .kind,
    "unknown",
  );
  assert.equal(
    interpret("x", excerpts("User experience design."), "senior ? 1").kind,
    "unknown",
  );
  assert.deepEqual(
    excerpts(
      "Meriterande:\nCV med relevanta professionella erfarenheter och kunskaper.",
    ),
    [],
  );
  assert.equal(interpret("x", excerpts(text), "required 3 1").years, null);
  assert.equal(interpret("x", excerpts(text), "entry ? 1").kind, "unknown");
  assert.equal(interpret("x", excerpts(text), "preferred ? 1").kind, "unknown");
  assert.equal(
    interpret(
      "x",
      excerpts("Meriterande:\nErfarenhet av Windows"),
      "preferred ? 1",
    ).kind,
    "preferred",
  );
  assert.equal(
    interpret("x", excerpts("Minst 3-års erfarenhet."), "required 3 1").years,
    3,
  );
  assert.equal(interpret("x", excerpts(text), "required ? 2").kind, "unknown");
});
test("The automatic queue drains in batches, restarts on new jobs and honors manual resets", async (t) => {
  const { store, folder, add } = fixture(t);
  for (let i = 0; i < 17; i++) add(i);
  const sizes = [];
  let finish;
  const controller = autoReview({
    store,
    folder,
    spawn() {
      const proc = new EventEmitter();
      proc.kill = () => {};
      proc.send = ({ jobs }) => {
        sizes.push(jobs.length);
        setImmediate(() =>
          proc.emit("message", {
            results: jobs.map((j) =>
              interpret(j.key, excerpts(j.description), "required ? 1"),
            ),
          }),
        );
      };
      return proc;
    },
    event: ({ reviewStatus: s }) => {
      if (!s.running) finish(s);
    },
  });
  t.after(() => controller.close());
  function drain() {
    return new Promise((resolve) => {
      finish = resolve;
      controller.schedule(1);
    });
  }
  assert.equal((await drain()).done, 17);
  assert.deepEqual(sizes, [8, 8, 1]);
  const saved = store.list()[0];
  assert.ok(saved.experience.local);
  store.resetReview(saved.experience.key);
  add(18);
  assert.equal((await drain()).done, 1);
  assert.equal(store.batch().pending, 1);
  assert.equal(store.batch({ auto: true }).pending, 0);
  controller.enable(false);
  assert.equal(store.read("autoReview"), false);
});
test("A paused or failed worker cannot overwrite the queue", async (t) => {
  const { store, folder, add } = fixture(t);
  add(1);
  const proc = new EventEmitter();
  proc.kill = () => {};
  const started = new Promise((resolve) => {
    proc.send = resolve;
  });
  const controller = autoReview({
    store,
    folder,
    event: () => {},
    spawn: () => proc,
  });
  t.after(() => controller.close());
  controller.schedule(1);
  const { jobs } = await started;
  controller.enable(false);
  proc.emit("message", {
    results: [interpret(jobs[0].key, excerpts(text), "required ? 1")],
  });
  assert.equal(store.batch().pending, 1);
  controller.enable(true);
  const retry = new Promise((resolve) => {
    proc.send = resolve;
  });
  controller.schedule(1);
  await retry;
  proc.emit("message", { error: true });
  assert.ok(controller.status().error);
  assert.equal(store.batch().pending, 1);
});
