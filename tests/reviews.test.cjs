const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { dbOpen } = require("../desktop/store.cjs");

const start = "Passar dig som söker ditt första jobb efter examen.";
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "angler-review-"));
  const s = dbOpen(dir, false);
  t.after(() => {
    s.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const board = s.add("https://example.com/jobs");
  function item(i, description = start) {
    return {
      id: String(i).padStart(24, "0"),
      title: "Software Developer",
      company: "Example",
      location: "Lund",
      description,
      posted: Date.now() - i * 1000,
    };
  }
  return { s, board, item, dir };
}
const answer = (j, kind = "entry", years = 0, evidence = start) => ({
  key: j.key,
  kind,
  years,
  evidence,
});

test("Only relevant, pending, text-backed unknowns are sent once, with minimal data", (t) => {
  const { s, board, item } = fixture(t);
  s.ingest(board, [
    item(1),
    item(2, " "),
    item(3, "Five years of experience"),
    item(4),
    item(5),
    { ...item(6), title: "Florist" },
    { ...item(7), deadline: Date.now() - 2000 },
  ]);
  s.update(item(1).id, {
    notes: "Private",
    drafts: { resume: "private" },
    saved: true,
  });
  s.update(item(4).id, { stage: "Applied" });
  s.update(item(5).id, { hidden: true });
  const other = s.add("https://example.net/vacancies");
  s.ingest(other, [
    { ...item(8, start + " Läs mer."), url: "https://example.net/8" },
  ]);
  const batch = s.batch();
  assert.equal(batch.pending, 1);
  assert.deepEqual(Object.keys(batch.jobs[0]), ["key", "title", "description"]);
  assert.ok(batch.jobs[0].description.includes("Läs mer"));
  assert.doesNotMatch(JSON.stringify(batch), /private|example\.net/i);
  assert.ok(s.list().find((j) => j.id === item(2).id).experience.noText);
  assert.equal(s.review([answer(batch.jobs[0])], true).results.length, 1);
  const j = s.job(item(1).id);
  assert.equal(j.experience.kind, "entry");
  assert.equal(j.notes, "Private");
  assert.equal(j.drafts.resume, "private");
  assert.equal(s.batch().pending, 0);
});

test("Review matches use the selected range, survive relaunch and can be reset", (t) => {
  const { s, board, item, dir } = fixture(t);
  const examples = [
    ["entry", 0, start, true],
    [
      "preferred",
      null,
      "Meriterande om du tidigare har jobbat med drift.",
      true,
    ],
    ["required", 2, "Du ska ha minst 24 månader i denna roll.", true],
    ["required", 5, "Du ska ha minst 60 månader i denna roll.", false],
    ["required", null, "Yrkesvana krävs för tjänsten.", false],
    ["senior", null, "You will be the most senior person on this team.", false],
    ["unknown", null, "We build mobile apps with experienced mentors.", false],
  ];
  s.ingest(
    board,
    examples.map((x, i) => item(i, x[2])),
  );
  const batch = s.batch();
  assert.equal(batch.pending, examples.length);
  const rows = batch.jobs.map((j, i) =>
    answer(j, examples[i][0], examples[i][1], i === 6 ? "" : j.description),
  );
  const input = "```json\n" + JSON.stringify(rows) + "\n```";
  assert.deepEqual(
    s.review(input).results.map((x) => x.matches),
    examples.map((x) => x[3]),
  );
  assert.equal(s.batch().pending, examples.length);
  s.review(input, true);
  const second = dbOpen(dir, false);
  try {
    assert.equal(second.batch().pending, 0);
    assert.equal(second.list().filter((j) => j.matched).length, 3);
    second.write("settings", { minYears: 1, maxYears: 3 });
    assert.equal(second.list().filter((j) => j.matched).length, 1);
    second.resetReview(rows[0].key);
    assert.equal(s.batch().pending, 1);
  } finally {
    second.db.close();
  }
});

test("Reject invented quotes, invalid numbers, duplicates, changed and newly applied postings", (t) => {
  const { s, board, item } = fixture(t);
  s.ingest(board, [item(1), item(2), item(3), item(4), item(5)]);
  const [a, b, c, d, e] = s.batch().jobs;
  assert.throws(() => s.review("invalid", true), /JSON/);
  assert.throws(() => s.batch({ limit: 21 }));
  s.ingest(board, [item(3, start + " New requirements.")]);
  s.update(item(4).id, { stage: "Applied" });
  const report = s.review(
    [
      answer(a),
      answer(a),
      answer(b, "entry", 0, "No work experience needed."),
      answer(c),
      answer(d),
      answer(e, "entry", 4),
    ],
    true,
  );
  assert.equal(report.skipped.length, 5);
  assert.equal(report.results.length, 1);
  assert.equal(s.batch().pending, 3);
  s.ingest(board, [item(1, start + " New text.")]);
  assert.equal(s.batch().pending, 4);
  s.ingest(board, [item(1, "6 years of experience")]);
  assert.equal(s.job(item(1).id).experience.years, 6);
  assert.equal(s.list().find((j) => j.id === item(1).id).matched, false);
});

test("A cached batch respects deadlines and application changes in another client", (t) => {
  const { s, board, item, dir } = fixture(t);
  const now = Date.now();
  t.mock.method(Date, "now", () => now);
  s.ingest(board, [{ ...item(1), deadline: now + 1000 }, item(2)]);
  const pending = s.batch();
  assert.equal(pending.pending, 2);
  const other = dbOpen(dir, false);
  try {
    other.update(item(2).id, { stage: "Applied" });
  } finally {
    other.db.close();
  }
  assert.equal(s.batch().pending, 1);
  Date.now.mock.mockImplementation(() => now + 1001);
  assert.equal(
    s.review(
      pending.jobs.map((j) => answer(j)),
      true,
    ).skipped.length,
    2,
  );
  assert.equal(s.batch().pending, 0);
});

test("Batch honors filtered order and keeps full text for a long posting", (t) => {
  const { s, board, item } = fixture(t);
  const long = "Full text. ".repeat(3500) + start;
  s.ingest(board, [item(1), item(2, long), item(3)]);
  const scoped = s.batch({ ids: [item(2).id, item(1).id] });
  assert.equal(scoped.pending, 2);
  assert.equal(scoped.jobs.length, 1);
  assert.equal(scoped.jobs[0].description, long);
  assert.equal(s.batch({ ids: [] }).jobs.length, 0);
});
