const test = require("node:test");
const assert = require("node:assert/strict");
const { source, parse, safeUrl } = require("../desktop/sources.cjs");
const { dbOpen, category, defaults, match } = require("../desktop/store.cjs");
const { mkdtempSync } = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const feed = source("example.com/jobs");
test("Swedish IT fields qualify independently with keyword overrides and exclusions", () => {
  const { fieldNames } = require("../desktop/interests.mjs");
  const examples = {
    "IT-forensiker": "Cybersecurity",
    "SOC-analytiker": "Cybersecurity",
    "Junior systemutvecklare": "Software development",
    "Supporttekniker inom IT": "IT support",
    Molnarkitekt: "Cloud & DevOps",
    "BI-utvecklare": "Data & AI",
    Testutvecklare: "Testing & QA",
    Nätverkstekniker: "IT & infrastructure",
    Kravanalytiker: "Systems & requirements",
    Interaktionsdesigner: "UX & digital design",
    Produktägare: "IT project management",
  };
  assert.deepEqual(new Set(Object.values(examples)), new Set(fieldNames));
  const prefs = { ...defaults, maxYears: -1, fields: ["Cybersecurity"] };
  for (const [title, field] of Object.entries(examples)) {
    assert.equal(category(title), field, title);
    assert.equal(match({ title }, prefs), field === "Cybersecurity", title);
    assert.equal(match({ title }, { ...prefs, fields: [field] }), true);
  }
  const job = { title: "Trainee systemutvecklare" };
  assert.equal(match(job, { ...prefs, include: "utredare; trainee" }), true);
  assert.equal(
    match(job, { ...prefs, include: "trainee", exclude: "utvecklare" }),
    false,
  );
  assert.equal(category("Affärsutvecklare"), "");
});
test("local search JSON migrates existing settings, excludes secrets and recovers after damage", (t) => {
  const {
    restorePreferences,
    savePreferences,
  } = require("../desktop/preferences.cjs");
  const fs = require("node:fs");
  const home = mkdtempSync(path.join(os.tmpdir(), "angler-prefs-"));
  const file = path.join(home, "search-preferences.json");
  const s = dbOpen(home, false);
  t.after(() => {
    s.db.close();
    fs.rmSync(home, { recursive: true, force: true });
  });
  s.write("settings", {
    include: "IT-säkerhet",
    prefer: "Malmö",
    interval: 15,
    name: "Private",
    apiKey: "secret",
  });
  restorePreferences(home, s);
  const original = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.equal(original.prefer, "Malmö");
  assert.equal(original.include, "IT-säkerhet");
  assert.ok(
    !("apiKey" in original || "name" in original || "interval" in original),
  );
  savePreferences(home, s, {
    ...s.settings(),
    fields: ["Cybersecurity"],
    prefer: "Göteborg",
  });
  s.write("settings", { interval: 30 });
  restorePreferences(home, s);
  assert.equal(s.settings().prefer, "Göteborg");
  assert.equal(s.settings().interval, 30);
  assert.deepEqual(s.settings().fields, ["Cybersecurity"]);
  fs.writeFileSync(file, "{broken");
  restorePreferences(home, s);
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).prefer, "Göteborg");
  assert.ok(fs.readdirSync(home).some((f) => f.endsWith(".bak")));
});
test("the next fetch follows the earliest automatic source including retry delays", () => {
  const { nextFetchAt } = require("../desktop/store.cjs");
  const minute = 60000;
  const prefs = { interval: 10 };
  const skipped = [
    { checked: 0, enabled: false },
    { checked: 0, enabled: true, manual: true },
  ];
  const board = { checked: 120 * minute, enabled: true };
  const recent = { ...board, checked: 125 * minute };
  const throttled = { ...board, error: "HTTP 429" };
  const linkedIn = { ...board, provider: "LinkedIn" };
  assert.equal(nextFetchAt(skipped, prefs), null);
  assert.equal(nextFetchAt([board], { interval: 0 }), null);
  assert.equal(nextFetchAt([...skipped, recent, board], prefs), 130 * minute);
  assert.equal(nextFetchAt([recent, board], { interval: 2 }), 122 * minute);
  assert.equal(nextFetchAt([throttled, linkedIn], prefs), 180 * minute);
  assert.equal(nextFetchAt([throttled], prefs), 210 * minute);
});
test("refresh counts eligible sources once and excludes unrelated shared results", async (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "angler-progress-"));
  const s = dbOpen(dir, false);
  t.after(() => {
    s.db.close();
    require("node:fs").rmSync(dir, { recursive: true, force: true });
  });
  s.add(null, "Alpha", []);
  s.add(null, "Beta", ["Alpha"]);
  s.toggle(s.add(null, "Gamma", []).id, false);
  const direct = s.add("example.com/jobs");
  const watches = require("../desktop/watch.cjs");
  t.mock.method(watches, "scanCurrent", async () =>
    parse(
      feed,
      JSON.stringify([
        { title: "Junior Developer", company: "Alpha", url: "/1" },
        { title: "Junior Designer", company: "Gamma", url: "/2" },
      ]),
    ),
  );
  t.mock.method(require("node:https"), "get", (_url, _opts, respond) => {
    const stream = require("node:stream").Readable.from([]);
    stream.statusCode = 503;
    respond(stream);
    return stream;
  });
  const samples = [];
  const result = await s.sync(null, false, undefined, false, {
    onProgress: (p) => samples.push(p),
  });
  assert.equal(samples[0].checked, 0);
  assert.ok(
    samples.every(
      (p, i) => p.total === 3 && p.checked >= (samples[i - 1]?.checked || 0),
    ),
  );
  assert.ok(samples.some((p) => p.phase === "match"));
  assert.equal(samples.at(-1).phase, "update");
  assert.equal(samples.at(-1).checked, 3);
  assert.equal(samples.at(-1).fetched, 1);
  assert.equal(result.errors.length, 1);
  assert.equal(result.checked, 3);
  assert.equal((await s.sync(direct.id, true)).checked, 0);
  assert.equal((await s.sync("missing")).total, 0);
});
test("public URLs and company boards", () => {
  for (const u of [
    "http://example.org",
    "file:///xyz",
    "https://127.0.0.1",
    "https://localhost",
    "https://example.org:3000",
    "https://user:pass@example.org",
  ])
    assert.throws(() => safeUrl(u));
  assert.equal(
    source("jobs.ashbyhq.com/example/foo").endpoint,
    "https://api.ashbyhq.com/posting-api/job-board/example",
  );
  assert.equal(source("jobs.lever.co/abc").kind, "Lever");
  assert.equal(
    source("https://job-boards.greenhouse.io/abc").kind,
    "Greenhouse",
  );
  assert.equal(source("arbetsformedlingen.se/platsbanken").kind, "Platsbanken");
});
test("RSS, Atom, static links, JSON-LD and JSON parse safely", () => {
  const [a] = parse(
    feed,
    "<rss><item><title>Security Engineer</title><link>https://example.com/1?utm_source=a</link><description><![CDATA[<script>skip()</script><p>A &amp; B</p>]]></description></item></rss>",
  );
  assert.equal(a.description, "A & B");
  assert.equal(
    parse(
      feed,
      '<feed><entry><title>Developer</title><link href="/1"/></entry></feed>',
    )[0].id,
    a.id,
  );
  assert.equal(
    parse(feed, '<a href="/jobs/1234">Backend Engineer</a>')[0].title,
    "Backend Engineer",
  );
  const [b] = parse(
    feed,
    '<script type="application/ld+json">{"@graph":[{"@type":"JobPosting","title":"Developer","hiringOrganization":{"name":"ACME"},"url":"/1"}]}</script>',
  );
  assert.equal(b.id, a.id);
  assert.equal(b.company, "ACME");
  assert.throws(() => parse(feed, "<p>Sign in</p>"));
  assert.throws(() =>
    parse(feed, '[{"title":"Test","url":"javascript:alert(1)"}]'),
  );
  const [c] = parse(
    source("jobs.lever.co/acme"),
    '[{"text":"SOC analyst","hostedUrl":"https://example.com/job","categories":{"location":"Remote"},"lists":[{"text":"Skills","content":"<li>Python</li>"}]}]',
  );
  assert.equal(c.mode, "Remote");
  assert.match(c.description, /Python/);
});
test("initial imports silent, new matches notified once, state survives refresh and removal", (t) => {
  const s = dbOpen(mkdtempSync(path.join(os.tmpdir(), "scout-db-")), false);
  t.after(() => s.db.close());
  const b = s.add(feed.url);
  assert.throws(() => s.add(feed.url));
  const jobs = parse(
    feed,
    '[{"title":"Backend Engineer","url":"/1"},{"title":"Junior SOC analyst","url":"/2"},{"title":"Accountant","url":"/3"}]',
  );
  assert.equal(s.ingest(b, jobs.slice(0, 1)).length, 0);
  assert.equal(s.ingest(b, jobs).length, 1);
  assert.equal(s.ingest(b, jobs).length, 0);
  assert.equal(s.snapshot().alerts.length, 1);
  s.seen();
  assert.equal(s.snapshot().alerts[0].read, 1);
  const id = jobs[0].id;
  s.update(id, { saved: true, notes: "follow up", stage: "Applied" });
  s.ingest(b, jobs);
  assert.equal(s.job(id).notes, "follow up");
  s.remove(b.id);
  assert.equal(s.list().length, 1);
  assert.equal(s.list()[0].active, false);
  assert.equal(s.list()[0].stage, "Applied");
});
test("user-configurable fields and exclusions", () => {
  assert.equal(category("Brand designer AI"), "");
  assert.equal(category("IT-säkerhetsspecialist"), "Cybersecurity");
  assert.equal(category("Junior full-stack developer"), "Software development");
  const job = { title: "Senior designer" };
  assert.equal(match(job, { ...defaults, include: "designer" }), false);
  assert.equal(
    match(job, { ...defaults, maxYears: -1, include: "designer" }),
    true,
  );
  assert.equal(
    match(job, {
      ...defaults,
      maxYears: -1,
      include: "designer",
      exclude: "Senior",
    }),
    false,
  );
});
