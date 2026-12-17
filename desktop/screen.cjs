// Only unresolved postings pass through this gate. A cue triggers a closer
// reading, it is never sufficient to establish a minimum by itself.
const cue =
  /erfarenhe|erfar(?:en|na)\b|yrkesvana|arbetsvana|branschvana|vana (?:av|vid|från)|\bvan att|arbetat|jobbat|tidigare (?:arbete|roll|tjänst)|\b(?:du har|du är|du som har|vi söker).{0,55}(?:bakgrund|verksam|längre tid|arbetar|jobb)|flerårig|mångårig|längre tid|första (?:jobb|arbete|tjänst|roll)|nyex|början av (?:din )?(?:karriär|yrkesbana)|junior|trainee|praktik(?:ant|plats)|\b(?:månader|months|years?|yrs|yoe|graduate\w*|senior)\b|experience[ds]?|first (?:role|job|position)|early (?:in your )?career|entry.level|(?:you|having|have|has|previously|already) (?:worked|spent|built|held)|track record|professional background|proven (?:ability|record|background|expertise)|previous (?:role|employment)|work history/iu;
const header =
  /^(?:krav|kvalifikationer|meriterande|önskvärt|vi söker|din profil|du har|det är meriterande|requirements|qualifications|preferred|nice to have|bonus|must have|your profile)/i;
// A CV instruction can follow a "Meriterande" heading, even when the
// original page lost all of its section formatting during import.
const documentRequest =
  /^(?:[·*-]\s*)?(?:(?:bifoga|skicka|attach|include|upload|submit)\s+(?:ditt |your )?)?(?:cv|résumé|resume|personligt brev|cover letter)\b/i;
function excerpts(text) {
  const lines = [];
  let context = "";
  for (const part of text.split(/[\n•;]+|(?<=[.!?])\s+/)) {
    const raw = part.trim().replace(/\s+/g, " ");
    if (!raw) continue;
    if (
      documentRequest.test(raw) ||
      /^(?:så ansöker du|din ansökan|ansökningshandlingar|how to apply|application documents)\b/i.test(
        raw,
      )
    ) {
      context = "";
      continue;
    }
    if (header.test(raw) || (raw.endsWith(":") && raw.length < 80))
      context = raw.length < 100 ? raw : "";
    if (!cue.test(raw)) continue;
    const chunks = [];
    for (const hit of raw.matchAll(new RegExp(cue.source, "giu"))) {
      if (chunks.length && hit.index + hit[0].length <= chunks.at(-1)) continue;
      const start = Math.min(
        Math.max(0, raw.length - 240),
        Math.max(0, hit.index - 95),
      );
      const evidence = raw.slice(start, start + 240).trim();
      chunks.push(start + 240);
      if (evidence.length >= 8)
        lines.push({ evidence, context: context === raw ? "" : context });
    }
  }
  return lines;
}
// Apply the same checks to both new answers and cached local decisions.
function unsupported({ kind, years, evidence }) {
  if (documentRequest.test(evidence)) return true;
  if (
    kind === "senior" &&
    !/senior|principal|staff engineer|lead engineer|ledande (?:roll|befattning)/i.test(
      evidence,
    )
  )
    return true;
  return (
    years > 0 &&
    /(?:up to|at most|maximum(?: of)?|högst|upp till|max(?:imalt)?)\s*\d+\s*(?:år|years?|yrs?)/i.test(
      evidence,
    )
  );
}
module.exports = { cue, excerpts, unsupported };
