const { source, collect, openQuery } = require("./sources.cjs");
const {
  WINDOW,
  localDate,
  tooOld,
  openApplication,
} = require("./freshness.cjs");
const key = (s) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .trim()
    .replace(/\s+(aktiebolag|ab|as|ltd|inc\.?)$/, "")
    .replace(/[^\p{Letter}\p{Number}]/gu, "");
function watch(url, name, aliases = []) {
  if (!name?.trim()) throw Error("Enter the employer’s name.");
  const b = source(
    url ||
      "https://arbetsformedlingen.se/platsbanken/annonser?q=" +
        encodeURIComponent(name.trim()),
    name,
  );
  const id = source(
    "https://jobsearch.api.jobtechdev.se/search?employer=" +
      encodeURIComponent(key(b.name)),
  ).id;
  return { ...b, id: "watch-" + id, kind: "Employer watch", aliases };
}
function selectJobs(board, jobs) {
  const names = [board.name, ...board.aliases].map(key).filter(Boolean);
  return jobs.filter((j) => {
    if (board.org && j.employerOrg)
      return j.employerOrg.replace(/-/g, "") === board.org;
    const company = key(j.company || "");
    if (board.sector) return names.includes(company);
    return names.some(
      (n) => company === n || (n.length >= 6 && company.startsWith(n)),
    );
  });
}
function postingKey(link) {
  if (!link) return "";
  const url = new URL(link);
  const id = url.pathname.match(/\/jobID:(\d+)/i)?.[1];
  if (id && url.hostname.endsWith(".varbi.com")) return "varbi" + id;
  const rm = url.searchParams.get("job_id") || url.searchParams.get("rmjob");
  if (rm && url.hostname.endsWith(".reachmee.com"))
    return url.pathname.split("/").slice(1, 4).join("/") + "/" + rm;
  return "";
}
// Only compare rows already resolved to the same employer. Ambiguous
// titles need a shared provider ID, location or closing date.
function mergePublic(direct, published) {
  const remaining = new Set(published),
    out = [];
  for (const d of direct) {
    const ref = postingKey(d.url);
    const matches = [...remaining].filter((p) => {
      const other = postingKey(p.apply);
      if (ref && other) return ref === other;
      return (
        key(p.title) === key(d.title) &&
        ((p.location && key(p.location) === key(d.location)) ||
          (p.deadline &&
            d.deadline &&
            Math.abs(p.deadline - d.deadline) < 86400000) ||
          (p.title.length > 32 &&
            direct.filter((x) => x.title === d.title).length === 1))
      );
    });
    if (matches.length !== 1) {
      out.push(d);
      continue;
    }
    const [p] = matches;
    remaining.delete(p);
    out.push({
      ...p,
      alternate: d.id,
      description: p.description || d.description,
      posted: p.posted || d.posted,
      deadline: p.deadline || d.deadline,
      apply: p.apply === p.url ? d.url : p.apply,
    });
  }
  return out.concat([...remaining]);
}
// All watches use one public, date-ordered search. Company names stay on this device.
async function scan(since = 0, read = collect, older = false) {
  const now = Date.now();
  const cutoff = now - WINDOW;
  const range = older
    ? "&q=" + encodeURIComponent(openQuery)
    : "&published-after=" + localDate(Math.max(cutoff, since - 7200000));
  const rows = new Map();
  let before = older ? "&published-before=" + localDate(cutoff + 1000) : "",
    offset = 0;
  for (let i = 0; i < 100; i++) {
    const b = source(
      "https://jobsearch.api.jobtechdev.se/search?occupation-field=apaJ_2ja_LuF&sort=pubdate-desc&limit=100&offset=" +
        offset +
        range +
        before,
    );
    const page = await read(b, { scanPage: true });
    for (const j of page)
      if (older ? openApplication(j) : !tooOld(j, now)) rows.set(j.id, j);
    if (
      page.length < 100 ||
      (!older &&
        page.at(-1)?.posted &&
        page.at(-1).posted < Math.max(cutoff, since - 7200000))
    )
      break;
    offset += 100;
    // JobSearch caps offsets. Overlap the last second to keep tied timestamps.
    if (offset === 2000) {
      const last = new Date(page.at(-1).posted);
      if (!last.getTime())
        throw Error("Missing publication date in Platsbanken search.");
      const next =
        "&published-before=" +
        new Date(last.getTime() - last.getTimezoneOffset() * 60000 + 1000)
          .toISOString()
          .slice(0, 19);
      if (next === before) throw Error("Platsbanken pagination stalled.");
      before = next;
      offset = 0;
    }
  }
  return Array.from(rows.values());
}
async function scanCurrent(since, read = collect) {
  const current = await scan(since, read);
  if (since) return current;
  const open = await scan(0, read, true);
  return [...new Map([...current, ...open].map((j) => [j.id, j])).values()];
}
module.exports = { watch, scan, scanCurrent, selectJobs, mergePublic };
