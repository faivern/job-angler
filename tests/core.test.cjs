const test = require("node:test");
const assert = require("node:assert/strict");
const { source, parse, safeUrl } = require("../desktop/sources.cjs");
const { dbOpen, category, defaults, match } = require("../desktop/store.cjs");
const { mkdtempSync } = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const feed = source("example.com/jobs");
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
