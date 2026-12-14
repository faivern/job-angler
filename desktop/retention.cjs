const { WINDOW, openApplication } = require("./freshness.cjs");

// An expired URL keeps just a hashed ID and zero cutoff so a dateless
// re-import can't start a new 30-day clock. NULL means open application.
function retention(db, transaction) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS jobAge(id TEXT PRIMARY KEY, expires INTEGER);" +
      "CREATE INDEX IF NOT EXISTS jobAgeDue ON jobAge(expires);" +
      "CREATE INDEX IF NOT EXISTS linksByJob ON links(job);" +
      "CREATE INDEX IF NOT EXISTS aliasesByJob ON jobAliases(job);",
  );
  const save = db.prepare("INSERT OR REPLACE INTO jobAge VALUES(?,?)");
  const read = db.prepare("SELECT expires FROM jobAge WHERE id=?");
  const expiry = (j, found) =>
    openApplication(j) ? null : (j.posted || found) + WINDOW;
  const missing = db.prepare(
    "SELECT j.id,j.data,j.found FROM jobs j LEFT JOIN jobAge a ON a.id=j.id WHERE a.id IS NULL",
  );
  if (missing.get())
    transaction(() => {
      for (const row of missing.all()) {
        const j = JSON.parse(row.data);
        save.run(row.id, j.manual ? null : expiry(j, row.found));
      }
    });
  const clean = [
    "INSERT OR REPLACE INTO jobAge SELECT alias,0 FROM jobAliases WHERE job=?",
    "DELETE FROM jobAliases WHERE job=?",
    "DELETE FROM links WHERE job=?",
    "DELETE FROM alerts WHERE job=?",
    "DELETE FROM jobs WHERE id=? AND state='{}' AND drafts='{}'",
  ].map((sql) => db.prepare(sql));
  function retire(id) {
    for (const stmt of clean) stmt.run(id);
    save.run(id, 0);
  }
  const due = db.prepare("SELECT id FROM jobAge WHERE expires>0 AND expires<?");
  function sweep(now = Date.now()) {
    if (!due.get(now)) return false;
    return transaction(() => {
      const rows = due.all(now);
      for (const row of rows) retire(row.id);
      return rows.length > 0;
    });
  }
  function expired(id, now = Date.now()) {
    const age = read.get(id);
    return age != null && age.expires != null && age.expires < now;
  }
  function accept(j, now) {
    const previous = read.get(j.id);
    // Retain a known publication date when a later feed gives only a link.
    let cutoff = expiry(j, now);
    if (cutoff != null && !j.posted && previous?.expires != null)
      cutoff = previous.expires;
    if (cutoff != null && cutoff < now) {
      if (previous?.expires !== 0) retire(j.id);
      return false;
    }
    if (previous?.expires !== cutoff) save.run(j.id, cutoff);
    return true;
  }
  // A partial feed can supply a publication date long after the first,
  // undated link. Remove it immediately, even when the feed only adds jobs.
  const alias = db.prepare("SELECT job FROM jobAliases WHERE alias=?");
  function reject(ids) {
    if (!ids.size) return;
    transaction(() => {
      for (const id of ids) {
        const key = alias.get(id)?.job || id;
        const age = read.get(key);
        if (!age) save.run(key, 0);
        else if (age.expires !== 0 && age.expires !== null) retire(key);
      }
    });
  }
  sweep();
  return { sweep, expired, accept, reject };
}
module.exports = { retention };
