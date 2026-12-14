const test = require("node:test");
const assert = require("node:assert/strict");
const {
  source,
  route,
  parse,
  normalize,
  fromClipboard,
} = require("../desktop/sources.cjs");
const { rowsFor } = require("../desktop/publishers.cjs");
const { watch, selectJobs, scan } = require("../desktop/watch.cjs");

test("Custom RSS handles boards between hiring rounds and rejects an HTML error page", () => {
  const b = source("careers.example.com/jobs.rss");
  assert.equal(route(b).url, b.url);
  assert.deepEqual(
    parse(
      b,
      '<?xml version="1.0"?><rss version="2.0"><channel><title>Example</title></channel></rss>',
    ),
    [],
  );
  assert.throws(() => parse(b, "<html>Unavailable</html>"));
});
test("Varbi reads one vacancy per row, retaining location and deadline", () => {
  const b = source("example.varbi.com");
  const a = '<a href="/se/what:job/jobID:23/">';
  const rows = rowsFor(
    route(b).type,
    "<table><tr><td>" +
      a +
      "IT analyst</a></td><td>" +
      a +
      "Lund</a></td><td>Example</td><td>2031-02-01</td></tr></table>",
  );
  const jobs = normalize(b, rows);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].title, "IT analyst");
  assert.equal(jobs[0].location, "Lund");
  assert.ok(jobs[0].deadline);
});
test("SmartRecruiters links to the public job and preserves Sweden filters", () => {
  const b = source(
    "https://api.smartrecruiters.com/v1/companies/Example/postings?country=se",
  );
  assert.match(route(b).url, /country=se/);
  const [j] = normalize(
    b,
    rowsFor(
      route(b).type,
      JSON.stringify({
        content: [
          {
            id: "123",
            name: "Software engineer",
            company: { identifier: "Example", name: "Example" },
            location: { fullLocation: "Lund", hybrid: true },
          },
        ],
      }),
    ),
  );
  assert.equal(j.url, "https://jobs.smartrecruiters.com/Example/123");
  assert.equal(j.mode, "Hybrid");
});
test("Jooble uses only copied public job links from the chosen domain", () => {
  const b = source("https://se.jooble.org/jobb-developer");
  assert.ok(route(b).manual);
  const jobs = fromClipboard(
    b,
    '<a href="/desc/123?utm_source=abc">Developer</a><a href="/jobs/c">Career news</a><a href="https://example.com/desc/123">Engineer</a>',
  );
  assert.deepEqual(
    jobs.map((x) => x.url),
    ["https://se.jooble.org/desc/123"],
  );
});
test("Employer watches respect short names, Swedish suffixes and aliases", () => {
  const b = watch("", "XYZ", ["Example Group"]);
  const jobs = [
    "XYZ Aktiebolag",
    "XYZ unrelated AB",
    "Example Group Sweden AB",
    "Other",
  ].map((company) => ({ company }));
  assert.deepEqual(selectJobs(b, jobs), [jobs[0], jobs[2]]);
  assert.throws(() => watch("", ""));
});
test("Shared Platsbanken scan overlaps the offset boundary and de-duplicates by job id", async () => {
  let pages = 0;
  const jobs = await scan(0, async (b) => {
    assert.ok(b.endpoint.includes("occupation-field="));
    assert.ok(!b.endpoint.includes("employer="));
    if (++pages === 21) {
      assert.ok(b.endpoint.includes("published-before="));
      return [{ id: 1999 }, { id: 2000 }];
    }
    return Array.from({ length: 100 }, (_, i) => ({
      id: 100 * (pages - 1) + i,
      posted: Date.now() - i * 1000,
    }));
  });
  assert.equal(jobs.length, 2001);
});
