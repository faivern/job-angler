const WINDOW = 30 * 24 * 60 * 60 * 1000;

function timestamp(value) {
  if (typeof value === "number" || /^\d{10}(?:\d{3})?$/.test(value || "")) {
    const n = Number(value);
    return n > 0 && Number.isFinite(n) ? (n < 1e12 ? n * 1000 : n) : 0;
  }
  return Date.parse(value) || 0;
}
const fold = (value) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// Match the advertised opportunity. Standard footers inviting readers to apply
// for other roles must not turn a dated vacancy into an open application.
const invitation =
  /\b(?:spontan\s*(?:ansok(?:an|ningar|ning)?|soknad)|oppen\s*ansok(?:an|ning)|oppna\s*ansokningar|intresse\s*anmal(?:an|ningar)|intresse\s*registrering|(?:open|general|unsolicited|speculative|spontaneous|proactive)\s*(?:applications?|apply|submissions?|cvs?|resumes?)|expressions? of interest|register (?:your )?interest|talent (?:pool|community|network|pipeline|bank)|future (?:\w+ )?(?:openings|opportunities|roles|positions|vacancies)|(?:framtida|kommande) (?:mojligheter|tjanster|(?:konsult)?uppdrag)|oppen annons)\b/;
function openApplication(j) {
  if (invitation.test(fold(j.title)) || invitation.test(fold(j.type)))
    return true;
  if (/\/what:spontaneous\/jobID:\d+/i.test(j.url || "")) return true;
  if (j.url) {
    try {
      const slug = decodeURIComponent(new URL(j.url).pathname)
        .split("/")
        .filter(Boolean)
        .at(-1);
      if (invitation.test(fold(slug))) return true;
    } catch {}
  }
  const intro = fold(j.description?.slice(0, 1200));
  if (
    /^(?:open application|general application|unsolicited application|spontan\s*ansokan|oppen ansokan|intresseanmalan)\b/.test(
      intro,
    )
  )
    return true;
  if (
    /\b(?:detta ar|det har ar|genom|gor|i din|skicka(?: in)?|lamna|fyll i|vi valkomnar|vi ser fram emot) (?:en |din |er )?(?:oppen annons|oppen ansokan|spontanansok(?:an|ningar)|intresseanmalan)\b/.test(
      intro,
    )
  )
    return true;
  return /(?:\bthis (?:is|posting is|position is)|^(?:we (?:welcome|accept|invite)|send us|submit)) (?:your |an? )?(?:open|general|speculative|spontaneous|unsolicited) applications?\b/.test(
    intro,
  );
}
function tooOld(j, now = Date.now()) {
  const origin = j.posted || j.found;
  return !!origin && origin < now - WINDOW && !openApplication(j);
}
// Platsbanken accepts a local ISO timestamp without a time zone.
function localDate(ms) {
  const date = new Date(ms);
  return new Date(ms - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19);
}
module.exports = { WINDOW, openApplication, tooOld, timestamp, localDate };
