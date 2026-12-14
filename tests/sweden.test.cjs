const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os");
const { dbOpen } = require("../desktop/store.cjs");
const { plan } = require("../desktop/public-sector.cjs");
const { selectJobs, mergePublic } = require("../desktop/watch.cjs");
const { normalize } = require("../desktop/sources.cjs");
const { rowsFor } = require("../desktop/publishers.cjs");
function store(t) {
  const s = dbOpen(
    fs.mkdtempSync(path.join(os.tmpdir(), "scout-public-")),
    false,
  );
  t.after(() => s.db.close());
  return s;
}
test("Nationwide install upgrades existing watches, preserves pause state and remains idempotent", (t) => {
  const s = store(t);
  const old = s.add("https://www.csn.se/", "CSN", [
    "Centrala studiestödsnämnden",
  ]);
  s.toggle(old.id, false);
  s.add("https://skatteverket.varbi.com/", "Skatteverket");
  s.add("https://example.com/", "Malmö stad", ["Malmö kommun"]);
  assert.equal(s.addPublic(), 542);
  assert.equal(s.addPublic(), 0);
  const group = s.boards();
  assert.equal(group.length, 542);
  assert.equal(
    new Set(group.filter((b) => b.sector === "municipality").map((b) => b.code))
      .size,
    290,
  );
  assert.equal(
    new Set(group.filter((b) => b.sector === "agency").map((b) => b.org)).size,
    252,
  );
  const csn = group.find((b) => b.id === old.id);
  assert.equal(csn.enabled, 0);
  assert.equal(csn.provider, "ReachMee");
  assert.equal(
    group.find((x) => x.name === "Konsumentverket").provider,
    "Varbi",
  );
  const rows = [
    { company: "Malmö kommun" },
    { company: "Malmö kommunfastigheter AB" },
    { company: "CSN", employerOrg: "5555555555" },
    { company: "Unrelated", employerOrg: csn.org },
  ];
  assert.deepEqual(selectJobs(csn, rows), [rows[3]]);
  assert.deepEqual(
    selectJobs(
      group.find((x) => x.name === "Malmö stad"),
      rows,
    ),
    [rows[0]],
  );
});
test("Varbi recognizes empty boards, rejects error pages and keeps open applications", () => {
  assert.deepEqual(
    rowsFor("Varbi", "<p>För tillfället finns inga lediga tjänster</p>"),
    [],
  );
  assert.throws(() => rowsFor("Varbi", "<p>Service unavailable</p>"));
  assert.match(
    rowsFor(
      "Varbi",
      '<a href="/what:spontaneous/jobID:23/">IT developer</a>',
    )[0][0],
    /Spontanansökan/,
  );
  const result = rowsFor(
    "ReachMee",
    '<table><tr><td><a href="/ext/I021/1616/job?job_id=1">IT support</a></td><td>2027-01-30</td><td>Lund</td></tr></table>',
  )[0];
  assert.equal(result[2], "Lund");
  assert.equal(result[9], "2027-01-30T23:59:59");
});
test("Platsbanken and direct cross-posts share notes, source links and one alert", (t) => {
  const s = store(t),
    p = s.add("https://arbetsformedlingen.se/platsbanken"),
    d = s.add("https://test.varbi.com");
  s.ingest(p, []);
  s.ingest(d, []);
  const direct = normalize(d, [
    ["Junior developer", "Test", "Lund", "/se/what:job/jobID:35/"],
  ]);
  const pb = normalize(p, [
    [
      "Junior developer",
      "Test",
      "Lund",
      "/annonser/456",
      0,
      "No experience required",
      "",
      "",
      "https://test.varbi.com/se/what:job/jobID:35/apply:1/",
    ],
  ]);
  assert.equal(s.ingest(d, direct).length, 1);
  s.update(direct[0].id, { saved: true, notes: "Keep" });
  const combined = mergePublic(direct, pb);
  assert.equal(combined.length, 1);
  assert.equal(s.ingest(d, combined).length, 0);
  assert.equal(s.ingest(p, pb).length, 0);
  const snap = s.snapshot();
  assert.equal(snap.jobs.length, 1);
  assert.equal(snap.jobs[0].sources.length, 2);
  assert.equal(snap.jobs[0].notes, "Keep");
  assert.equal(snap.alerts.length, 1);
});
