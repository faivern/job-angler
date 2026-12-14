const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { dbOpen } = require("../desktop/store.cjs");
const { normalize } = require("../desktop/sources.cjs");
const text =
  "Build reporting services with Python and React for our Nordic banking customers. Work with the product team to develop and monitor secure APIs. No experience required.";
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "angler-dedup-")),
    s = dbOpen(dir, false);
  t.after(() => {
    s.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const boards = ["Company", "Portal", "Third", "Fourth"].map((name, i) =>
    s.add("https://example.org/" + i, name),
  );
  for (const b of boards) s.ingest(b, []);
  function put(i, props = {}) {
    const b = boards[i];
    const j = {
      ...normalize(b, [
        [
          "Junior Software Developer",
          "Nordic Labs AB",
          "Göteborg",
          "/role/" + i,
          Date.now(),
          text,
        ],
      ])[0],
      ...props,
    };
    s.ingest(b, [j]);
    return j;
  }
  return { s, boards, put };
}
test("Fuzzy cross-posts share one card and alert without rewriting original listings", (t) => {
  const { s, boards, put } = fixture(t);
  const a = put(0);
  s.update(a.id, {
    notes: "Call on Tuesday",
    stage: "Applied",
    saved: true,
    drafts: { resume: "version one" },
  });
  const b = put(1, {
    company: "Nordic Labs Sweden AB",
    title: "Junior Software Developer – Payments",
    description: "Join us today. " + text,
    location: "Gothenburg, Sweden",
  });
  put(2, {
    title: "Junior Software Developer (Hybrid)",
    description: text + " Apply online.",
  });
  const { jobs, alerts } = s.snapshot();
  assert.equal(jobs.length, 1);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].job, a.id);
  assert.deepEqual(
    new Set(jobs[0].sources),
    new Set(boards.slice(0, 3).map((b) => b.id)),
  );
  assert.equal(jobs[0].stage, "Applied");
  assert.equal(jobs[0].saved, true);
  assert.equal(s.job(a.id).drafts.resume, "version one");
  assert.equal(s.job(b.id).url, b.url);
  s.toggle(boards[1].id, false);
  assert.equal(s.list()[0].sources.length, 2);
  s.toggle(boards[1].id, true);
  s.update(a.id, { hidden: true });
  assert.equal(s.snapshot().alerts.length, 0);
  assert.equal(s.list()[0].notes, "Call on Tuesday");
});
test("Separate cities, levels, employers and dissimilar descriptions stay independent", (t) => {
  const { s, put } = fixture(t);
  put(0);
  put(1, { location: "Stockholm" });
  put(2, { title: "Senior Software Developer" });
  put(3, { company: "Different AB" });
  assert.equal(s.list().length, 4);
  put(1, {
    description:
      "Maintenance of power grids and regional monitoring stations in the south of Sweden.",
  });
  assert.equal(s.list().length, 4);
});
test("A link-only copy needs a distinctive title and a known matching city", (t) => {
  const { s, put } = fixture(t);
  put(0);
  put(1, { description: "" });
  put(2, { description: "", location: "" });
  assert.equal(s.list().length, 2);
});
test("Independently tracked copies stay accessible", (t) => {
  const { s, put } = fixture(t);
  const a = put(0),
    b = put(1);
  s.update(a.id, { notes: "one" });
  s.update(b.id, { notes: "two" });
  assert.deepEqual(
    s
      .list()
      .map((j) => j.notes)
      .sort(),
    ["one", "two"],
  );
});
test("A saved link can gain a description from another source and keep its notes if paused", (t) => {
  const { s, boards, put } = fixture(t);
  const a = put(0, { description: "" });
  s.update(a.id, { notes: "keep", saved: true });
  const b = put(1);
  s.toggle(boards[0].id, false);
  const [j] = s.list();
  assert.equal(j.id, a.id);
  assert.equal(j.url, b.url);
  assert.equal(j.saved, true);
  assert.deepEqual(j.sources, [boards[1].id]);
  assert.equal(s.job(j.id).description, text);
  s.update(j.id, { stage: "Applied" });
  assert.equal(s.job(j.id).notes, "keep");
  s.toggle(boards[1].id, false);
  assert.equal(s.list()[0].url, a.url);
});
