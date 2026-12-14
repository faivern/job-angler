const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const { rowsFor, route } = require("../desktop/portals.cjs");
const {
  normalize,
  source,
  parse,
  plain,
  fromClipboard,
} = require("../desktop/sources.cjs");
const { dbOpen, checkPeriod } = require("../desktop/store.cjs");
function board(url, body) {
  const s = source(url);
  const p = route(s);
  return normalize(s, rowsFor(p.type, body, s, plain), p.url);
}
test("Recruiter homepages resolve to public listing feeds, retaining board identities", () => {
  for (const [site, host] of [
    ["xamera.se", "jobb.xamera.se"],
    ["www.tacting.com/en/", "tacting.teamtailor.com"],
    ["senterprise.se/lediga-jobb/", "jobb.senterprise.se"],
    ["careers.redpill-linpro.com", "careers.redpill-linpro.com"],
    ["jobb.advania.se", "jobb.advania.se"],
  ]) {
    assert.equal(route(source(site)).url, "https://" + host + "/jobs.rss");
  }
  const x = parse(
    source("xamera.se"),
    "<rss><channel><title>Xamera</title><item><title>Security Engineer</title><tt:locations><tt:location><tt:city>Göteborg</tt:city></tt:location></tt:locations><link>https://jobb.xamera.se/jobs/123</link><description>&lt;p&gt;C# &amp;amp; SQL&lt;/p&gt;</description></item></channel></rss>",
  )[0];
  assert.equal(x.company, "Xamera");
  assert.equal(x.location, "Göteborg");
  assert.equal(x.description, "C# & SQL");
});
test("Friday, Framtiden and Visma use job records instead of navigation links", () => {
  const [f] = board(
    "friday.se/lediga-jobb/",
    '<div data-job-url="/pnty_job/123"><span class="job-location">Borås</span><span class="post-date">2026.01.01</span><h5 class="job-title-text">BI-utvecklare</h5><div class="uk-hidden">H&#228;r</div></div>',
  );
  assert.equal(f.title, "BI-utvecklare");
  assert.equal(f.description, "Här");
  assert.ok(f.posted);
  const [zoho] = board(
    "www.framtiden.com",
    '<input id="jobs" value="[{&quot;Posting_Title&quot;:&quot;Developer&quot;,&quot;City&quot;:&quot;Örebro&quot;,&quot;id&quot;:&quot;12345&quot;}]">',
  );
  assert.equal(zoho.url, "https://jobb.framtiden.com/jobs/Careers/12345");
  const [v] = board(
    "recruit.visma.com/External/Example/AssignmentList.aspx?guidExtSoftware=123",
    '<title>Lediga jobb - FRA</title><a href="/AssignmentView.aspx?guid=abc"><h2>Systemintegratör</h2><p>Teknik</p><p>Stockholm</p><p><b>2026-01-01</b></p><p><b>2026-12-01</b></p></a>',
  );
  assert.equal(v.company, "FRA");
  assert.equal(v.location, "Stockholm");
  assert.ok(v.deadline > v.posted);
});
test("Filters resolve country and skip closed trainee programmes", () => {
  const p = route(source("nordictechjobs.com/?countries=Denmark&page=10"));
  const input = JSON.parse(new URL(p.url).searchParams.get("input"))[0];
  assert.deepEqual(input.countries, ["Denmark"]);
  assert.equal(input.page, 1);
  const entries = board(
    "karriarforetagen.se/traineeprogram/",
    '<script>var trainees = [{"t":"Closed","u":"Stängd","p":"/trainee/a"},{"t":"Tech Trainee","u":"Öppen till 04 Jan, 2027","p":"/trainee/b","f":"Example","c":"IT"}];</script>',
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].title, "Tech Trainee");
  assert.ok(entries[0].deadline);
});
test("Browser import keeps same-site job links and deduplicates Indeed tracking URLs", () => {
  const s = source("se.indeed.com");
  const jobs = fromClipboard(
    s,
    '<a href="/rc/clk?jk=abc&amp;from=tracking">Backend Engineer</a><a href="/viewjob?jk=abc">Backend Engineer</a><a href="https://other.invalid/?jk=def">Sales Director</a>',
  );
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].url, "https://se.indeed.com/viewjob?jk=abc");
  assert.throws(() =>
    fromClipboard(
      source("stackholm.dev/map"),
      '<a href="/company/a">Acme Ltd</a>',
    ),
  );
  assert.equal(checkPeriod({ error: "HTTP 429" }, { interval: 2 }), 90 * 60000);
});
test("LinkedIn normalizes public job IDs and strips session-specific parameters", () => {
  const [job] = board(
    "www.linkedin.com/jobs/",
    '<a href="/jobs/suggested-topic">Sales</a><div data-entity-urn="urn:li:jobPosting:1234"><a href="/jobs/view/test-1234?trk=123">Developer</a><h3>Developer</h3><h4>Example</h4><span class="job-search-card__location">Malmö</span><time datetime="2026-01-01"></time></div>',
  );
  assert.equal(job.url, "https://www.linkedin.com/jobs/view/1234");
  assert.equal(job.company, "Example");
  assert.equal(job.location, "Malmö");
});
test("Repair replaces stale category links with a quiet baseline and retains notes", (t) => {
  const s = dbOpen(
    fs.mkdtempSync(path.join(os.tmpdir(), "scout-repair-")),
    false,
  );
  t.after(() => s.db.close());
  const b = s.add("www.framtiden.com", "Framtiden");
  const [old] = normalize(b, [["Careers", "Example", "", "/jobs/Careers"]]);
  s.ingest(b, [old]);
  s.update(old.id, { saved: true, notes: "Private note" });
  const board = s.boards()[0];
  s.ingest(
    board,
    normalize(b, [["Developer", "Example", "", "/jobs/Careers/1"]]),
  );
  assert.equal(s.job(old.id).notes, "Private note");
  assert.equal(s.list().filter((j) => j.active).length, 1);
  assert.equal(s.snapshot().alerts.length, 0);
  assert.equal(
    s.ingest(
      s.boards()[0],
      normalize(b, [
        ["Junior IT Specialist", "Example", "", "/jobs/Careers/2"],
      ]),
    ).length,
    1,
  );
});
