// Group at read time. SQLite keeps every original record, link and piece of user state.
const words = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\d+#]+/gu, " ")
    .trim();
const companyKey = (name) =>
  words(name)
    .replace(
      /(?:\s+(?:ab|aktiebolag|ltd|limited|inc|llc|gmbh|corp|oy|as|publ|plc))+$/,
      "",
    )
    .replace(/\s+(?:sweden|sverige)$/, "")
    .replaceAll(" ", "");
const locationKey = (value) =>
  words(value?.split(/[,|(]/)[0])
    .replace(/\s+(?:hybrid|remote|on site|kommun|stad)$/, "")
    .replace(/^gothenburg$/, "goteborg");
const titleKey = (value) =>
  words(value)
    .replace(/\b(full|front|back) (stack|end)\b/g, "$1$2")
    .replace(/\bjr\b/g, "junior")
    .replace(/\bsr\b/g, "senior")
    .replace(/\b(?:remote|hybrid|on site|m f d|f m d)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
const qualifiers =
  /\b(?:senior|junior|lead|principal|intern|trainee|manager|staff|i{1,3}|iv|\d+|frontend|backend|fullstack|python|java|javascript|golang|ios|android|azure|aws|linux|windows|react|angular)\b|c[+#]+/g;
const signature = (title) => (title.match(qualifiers) || []).sort().join(" ");
function overlap(a, b) {
  if (a.size > b.size) return overlap(b, a);
  let common = 0;
  for (const t of a) if (b.has(t)) common++;
  return {
    dice: (2 * common) / (a.size + b.size || 1),
    containment: common / (a.size || 1),
    common,
  };
}
function grams(s) {
  const result = new Set();
  for (let i = 2; i < s.length; i++) result.add(s.slice(i - 2, i + 1));
  return result;
}
function phrases(item) {
  if (item.phrases) return item.phrases;
  const tokens = words(item.text.slice(0, 12000)).split(" ");
  return (item.phrases = new Set(
    tokens.slice(1).map((w, i) => tokens[i] + " " + w),
  ));
}
function duplicate(a, b) {
  if (a.job.sources.some((id) => b.job.sources.includes(id))) return false;
  if (
    a.job.employerOrg &&
    b.job.employerOrg &&
    a.job.employerOrg !== b.job.employerOrg
  )
    return false;
  if (a.city && b.city && a.city !== b.city) return false;
  if (
    Math.abs((a.posted || a.job.found) - (b.posted || b.job.found)) >
    30 * 86400000
  )
    return false;
  if (a.level !== b.level) return false;
  const exact = a.title === b.title;
  const sim = exact
    ? 1
    : Math.max(
        overlap(a.tokens, b.tokens).dice,
        overlap(a.grams, b.grams).dice,
      );
  if (sim < 0.67) return false;
  // A link-only board needs a distinctive title plus the same known location.
  if (!a.text || !b.text)
    return !!(
      exact &&
      a.city &&
      b.city &&
      a.title.length >= 24 &&
      a.tokens.size >= 3
    );
  if (exact && a.text.length >= 30 && a.text === b.text) return true;
  const body = overlap(phrases(a), phrases(b));
  if (exact && body.common >= 5 && body.containment >= 0.8) return true;
  if (exact && body.common >= 25 && body.containment >= 0.52) return true;
  return (
    body.common >= 8 &&
    sim * 0.4 + Math.max(body.dice, body.containment * 0.95) * 0.6 >= 0.8
  );
}
function deduplicate(rows, cache) {
  const buckets = new Map(),
    output = [];
  for (const job of rows) {
    const key = companyKey(job.company);
    if (
      !key ||
      job.manual ||
      job.agedOut ||
      (!job.active && job.sources.length)
    ) {
      output.push(job);
      continue;
    }
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(job);
  }
  for (const jobs of buckets.values()) {
    if (
      jobs.length === 1 ||
      jobs.every(
        (j) => j.sources.length === 1 && j.sources[0] === jobs[0].sources[0],
      )
    ) {
      output.push(...jobs);
      continue;
    }
    const groups = [];
    for (const job of jobs) {
      const title = titleKey(job.title);
      const item = {
        job,
        title,
        level: signature(title),
        posted: job.posted,
        city: locationKey(job.location),
        text: cache.get(job.id).search,
        tokens: new Set(title.split(" ")),
        grams: grams(title),
      };
      // Complete linkage prevents a weak intermediate match joining two distinct positions.
      const group = groups.find(
        (g) =>
          !(
            job.changed !== undefined &&
            g.some((x) => x.job.changed !== undefined)
          ) && g.every((x) => duplicate(x, item)),
      );
      if (group) group.push(item);
      else groups.push([item]);
    }
    for (const group of groups) {
      if (group.length === 1) {
        output.push(group[0].job);
        continue;
      }
      const tracked = group.find((x) => x.job.changed !== undefined)?.job;
      const best = group
        .filter((x) => x.job.active)
        .sort(
          (a, b) => b.text.length - a.text.length || a.job.found - b.job.found,
        )[0]?.job;
      if (!best) {
        output.push(...group.map((x) => x.job));
        continue;
      }
      const primary = tracked || best;
      const members = group.map((x) => x.job);
      output.push({
        ...primary,
        ...best,
        id: primary.id,
        stage: primary.stage,
        contentId: best.id,
        hasDraft: primary.hasDraft,
        found: Math.min(...members.map((j) => j.found)),
        sources: members.flatMap((j) => j.sources),
        variants: members.map((j) => ({
          id: j.id,
          url: j.url,
          sources: j.sources,
          title: j.title,
          company: j.company,
        })),
      });
    }
  }
  const order = new Map(rows.map((j, i) => [j.id, i]));
  return output.sort((a, b) => order.get(a.id) - order.get(b.id));
}
module.exports = { deduplicate };
