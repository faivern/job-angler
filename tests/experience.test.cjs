const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const fs = require("node:fs");
const { assess, allowed } = require("../desktop/experience.cjs");
const { dbOpen, defaults } = require("../desktop/store.cjs");
const { normalize } = require("../desktop/sources.cjs");
function sample(t) {
  const s = dbOpen(
    fs.mkdtempSync(path.join(os.tmpdir(), "scout-experience-")),
    false,
  );
  t.after(() => s.db.close());
  return s;
}
test("Swedish and English minimums, ranges and evidence", () => {
  for (const [text, n, kind = "required"] of [
    ["Minst tre års dokumenterad yrkeserfarenhet", 3],
    ["2–5 års erfarenhet av programmering", 2],
    ["1 to 3 years of Java experience", 1],
    ["Over 3 years of software development experience", 4],
    ["Five years’ experience in IT", 5],
    ["3+ years working with cloud services", 3],
    ["Minst fyra år som utvecklare", 4],
    ["5 YOE", 5],
    ["No previous experience required", 0, "entry"],
    ["Ingen tidigare erfarenhet krävs", 0, "entry"],
    ["3 års erfarenhet är meriterande", 3, "preferred"],
    ["Preferred qualifications:\n2 years of experience", 2, "preferred"],
    ["Two years of experience preferred", 2, "preferred"],
    ["0-3 years of relevant experience", 0, "entry"],
    ["1 year of experience required. 5 years of experience preferred.", 1],
    ["1 year of experience with Git. 6 years of professional experience.", 6],
  ]) {
    const e = assess({ title: "Developer", description: text });
    assert.deepEqual([e.years, e.kind], [n, kind], text);
    assert.ok(e.evidence);
    assert.equal(allowed(e, defaults), n <= 3);
  }
});
test("Title and description seniority take priority without confusing colleagues, degree or tenure", () => {
  for (const title of [
    "Senior Javautvecklare",
    "Lead Engineer",
    "Sr. Security Analyst",
    "Principal Engineer",
    "Staff Developer",
    "IT-chef",
  ])
    assert.equal(
      assess({ title, description: "1 year of experience" }).kind,
      "senior",
      title,
    );
  for (const title of [
    "Nyexaminerad systemutvecklare",
    "Nyutexaminerad IT-tekniker",
    "Trainee Developer",
    "Junior Engineer",
    "Graduate Developer",
  ])
    assert.equal(
      assess({
        title,
        description: "Work with senior engineers. Four year university degree.",
      }).kind,
      "entry",
    );
  for (const description of [
    "",
    "A 5-year contract. 3 years of university studies.",
    "4 års utbildning vid högskola.",
    "We have 10 years of experience.",
    "Work with senior developers on software.",
    "Du behöver inte ha erfarenhet av samtliga områden.",
  ])
    assert.equal(
      assess({ title: "Developer", description }).kind,
      "unknown",
      description,
    );
  assert.equal(
    assess({
      title: "Developer",
      description: "Vi söker en senior utvecklare.",
    }).kind,
    "senior",
  );
  assert.equal(
    assess({
      title: "Junior Developer",
      description: "Minst 5 års arbetslivserfarenhet.",
    }).years,
    5,
  );
  const list = [
    "3 years of experience required",
    "No experience required",
    "3 years of experience preferred",
  ]
    .map((description) => assess({ description }))
    .sort((a, b) => a.rank - b.rank);
  assert.deepEqual(
    list.map((x) => x.kind),
    ["entry", "preferred", "required"],
  );
});
test("Live filter covers alerts, settings updates, old jobs and saved state", (t) => {
  const s = sample(t),
    b = s.add("example.com/jobs");
  const rows = normalize(b, [
    ["Senior Software Engineer", "", "", "/senior"],
    ["Software engineer", "", "", "/unclear"],
    ["Software Engineer", "", "", "/4", "", "4 years of experience"],
    ["Junior developer", "", "", "/eligible", "", "Three years of experience"],
    ["Junior developer", "", "", "/5", "", "5+ years of experience"],
  ]);
  s.ingest(b, []);
  assert.deepEqual(
    s.ingest(b, rows).map((x) => x.id),
    [rows[3].id],
  );
  s.update(rows[3].id, {
    saved: true,
    notes: "Keep",
    stage: "Applied",
    drafts: { letter: "draft" },
  });
  assert.equal(s.snapshot().alerts.length, 1);
  s.write("settings", { minYears: 0, maxYears: 1 });
  assert.equal(s.list().filter((x) => x.matched).length, 0);
  assert.equal(s.snapshot().alerts.length, 0);
  assert.equal(s.job(rows[3].id).drafts.letter, "draft");
  assert.equal(s.list().find((x) => x.saved).notes, "Keep");
  s.write("settings", { maxYears: -1 });
  assert.equal(s.list().filter((x) => x.matched).length, 5);
});
