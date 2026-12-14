const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const { dbOpen } = require("../desktop/store.cjs");
const { normalize, parse } = require("../desktop/sources.cjs");
const { load } = require("../desktop/portals.cjs");
const { scanCurrent } = require("../desktop/watch.cjs");
const { WINDOW, openApplication, tooOld } = require("../desktop/freshness.cjs");
function setup(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "angler-age-"));
  const s = dbOpen(home, false),
    b = s.add("example.com/jobs");
  t.after(() => {
    if (s.db.isOpen) s.db.close();
    fs.rmSync(home, { recursive: true, force: true });
  });
  s.ingest(b, []);
  return { home, s, b };
}
test("A partial board reveals the old publication date after first discovery", async (t) => {
  const { s, b } = setup(t);
  const { Readable } = require("node:stream");
  const job = { title: "Junior Developer", url: "/a" };
  t.mock.method(require("node:https"), "get", (_url, _opts, respond) => {
    const stream = Readable.from([Buffer.from(JSON.stringify([job]))]);
    stream.statusCode = 200;
    respond(stream);
    return stream;
  });
  for (const [datePosted, count] of [
    [undefined, 1],
    ["2020-05-01", 0],
    [undefined, 0],
  ]) {
    job.datePosted = datePosted;
    const result = await s.sync(b.id);
    assert.deepEqual(result.errors, []);
    assert.equal(s.list().length, count);
    assert.equal(s.snapshot().alerts.length, count);
  }
});
test("Publication cutoff is exclusive at exactly 30 days, regardless of a later deadline", () => {
  const now = Date.now(),
    j = { posted: now - WINDOW, deadline: now + WINDOW };
  assert.equal(tooOld(j, now), false);
  assert.equal(tooOld(j, now + 1), true);
  assert.equal(tooOld({ found: now - WINDOW - 1 }, now), true);
});
test("Recognizes Swedish and English open applications without accepting ordinary open vacancies", () => {
  for (const title of [
    "Spontanansökan – IT",
    "Spontan-ansokan",
    "Öppen ansökan",
    "Intresseanmälan",
    "Open Apply",
    "Open application - Security",
    "Unsolicited application",
    "Speculative Application",
    "General Applications",
    "Talent pool",
    "Expression of interest",
    "Framtida möjligheter",
  ])
    assert.equal(openApplication({ title }), true, title);
  assert.ok(
    openApplication({
      description: "Detta är en spontanansökan för framtida tjänster.",
    }),
  );
  assert.ok(
    openApplication({ url: "https://example.com/jobs/123-open-application" }),
  );
  for (const title of [
    "Open source developer",
    "Applications Engineer",
    "Open position",
    "Applications open now",
    "Talent acquisition specialist",
    "Rolling applications",
  ])
    assert.equal(
      openApplication({
        title,
        description:
          "Apply now! For other jobs we accept open applications on our website.",
      }),
      false,
      title,
    );
});
test("Refuse old postings on partial and full imports, retain open applications subject to deadline and experience", (t) => {
  const { s, b } = setup(t);
  const old = Date.now() - WINDOW * 2;
  const rows = normalize(b, [
    ["Junior Developer", "A", "Lund", "/1", old],
    ["Spontanansökan – Junior Developer", "A", "Lund", "/2", old],
    ["Senior Developer - Open Application", "A", "Lund", "/3", old],
    [
      "Junior Developer - Open Application",
      "A",
      "Lund",
      "/4",
      old,
      "",
      "",
      "",
      "",
      Date.now() - 5000,
    ],
  ]);
  for (const full of [false, true]) s.ingest({ ...b, full }, rows);
  const snap = s.snapshot();
  assert.deepEqual(
    snap.jobs.filter((j) => j.matched).map((j) => j.id),
    [rows[1].id],
  );
  assert.equal(snap.jobs.length, 3);
  assert.deepEqual(
    snap.alerts.map((a) => a.job),
    [rows[1].id],
  );
  assert.equal(s.boards()[0].total, 3);
  assert.throws(() => s.job(rows[0].id), /not found/);
});
test("An undated posting expires from first discovery, stays gone after re-import and permits a genuinely new post", (t) => {
  const { s, b } = setup(t);
  const start = Date.now();
  t.mock.method(Date, "now", () => start);
  const rows = normalize(b, [["Junior developer", "A", "Lund", "/1"]]);
  s.ingest(b, rows);
  Date.now.mock.mockImplementation(() => start + WINDOW);
  s.ingest(b, rows);
  assert.equal(s.list().length, 1);
  Date.now.mock.mockImplementation(() => start + WINDOW + 1);
  assert.ok(s.sweep());
  assert.equal(s.sweep(), false);
  s.ingest(b, rows);
  assert.equal(s.list().length, 0);
  assert.equal(s.snapshot().alerts.length, 0);
  assert.equal(s.ingest(b, [{ ...rows[0], posted: Date.now() }]).length, 1);
});
test("Upgrading a profile purges old originals, links and alerts and protects saved work", (t) => {
  const { s, b, home } = setup(t);
  const jobs = normalize(b, [
    ["Junior Software Engineer", "A", "Oslo", "/1"],
    ["Junior IT analyst", "A", "Lund", "/2"],
    ["Open Application - Junior IT", "A", "Stockholm", "/3"],
  ]);
  s.ingest(b, jobs);
  s.update(jobs[1].id, {
    saved: true,
    notes: "Keep",
    stage: "Applied",
    drafts: { letter: "Cover letter" },
  });
  s.db
    .prepare("INSERT INTO jobAliases VALUES(?,?)")
    .run("old-link", jobs[0].id);
  s.db.prepare("UPDATE jobs SET found=?").run(Date.now() - WINDOW - 5000);
  s.db.exec("DROP TABLE jobAge");
  s.db.close();
  const app = dbOpen(home, false);
  try {
    const snap = app.snapshot();
    assert.equal(snap.jobs.length, 2);
    assert.equal(snap.jobs.filter((j) => j.active).length, 1);
    assert.equal(app.boards()[0].total, 1);
    assert.equal(snap.alerts.length, 1);
    assert.equal(snap.jobs.find((j) => j.saved).agedOut, true);
    assert.equal(app.job(jobs[1].id).drafts.letter, "Cover letter");
    assert.equal(app.job(jobs[1].id).notes, "Keep");
    assert.deepEqual(app.db.prepare("PRAGMA foreign_key_check").all(), []);
    app.ingest(b, [{ ...jobs[0], id: "old-link" }]);
    assert.equal(app.list().length, 2);
  } finally {
    app.db.close();
  }
});
test("Old portal results skip detail requests and a healthy all-old feed yields zero", async (t) => {
  const { b } = setup(t);
  const calls = [];
  const plan = {
    type: "Visma",
    url: "https://example.com/AssignmentList.aspx",
  };
  await load(
    plan,
    b,
    { relevant: () => true },
    async (url) => {
      calls.push(url);
      return {
        body: '<a href="/AssignmentView.aspx?id=1"><h2>IT support</h2><b>2020-05-01</b></a>',
      };
    },
    (x) => x,
  );
  assert.deepEqual(calls, [plan.url]);
  assert.deepEqual(
    parse(
      b,
      JSON.stringify([
        { title: "Junior Developer", url: "/a", datePosted: "2020-05-01" },
      ]),
      b.url,
      (j) => !tooOld(j),
    ),
    [],
  );
});
test("Swedish scans request recent pages and a separate search for older open applications", async () => {
  const history = [];
  const data = await scanCurrent(0, async (b) => {
    const params = new URL(b.endpoint).searchParams;
    history.push(params);
    const old = Date.now() - WINDOW - 10000;
    return params.has("q")
      ? [
          { title: "Spontanansökan IT", posted: old, id: "open" },
          { title: "Software Developer", posted: old, id: "other" },
        ]
      : [{ title: "Developer", posted: Date.now(), id: "new" }];
  });
  assert.ok(history[0].has("published-after"));
  assert.match(history[1].get("q"), /spontanansökan/);
  assert.ok(history[1].has("published-before"));
  assert.deepEqual(
    data.map((x) => x.id),
    ["new", "open"],
  );
});
