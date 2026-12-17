const numbers = [
  "zero noll",
  "one en ett",
  "two två",
  "three tre",
  "four fyra",
  "five fem",
  "six sex",
  "seven sju",
  "eight åtta",
  "nine nio",
  "ten tio",
];
const words = new Map(
  numbers.flatMap((v, n) => v.split(" ").map((w) => [w, n])),
);
const num = "(?:\\d{1,2}|" + [...words.keys()].join("|") + ")";
const years = new RegExp(
  "(?<![\\p{L}\\d])(" +
    num +
    ")(?:\\s*(?:[-–—−/]|to|till|och|and)\\s*" +
    num +
    ")?\\s*(?:\\+|plus|or more|eller fler)?\\s*(?:years?|yrs?|yoe|års?|årig)\\+?(?!\\p{L})",
  "giu",
);
const senior =
  /\b(?:senior\w*|sr|staff|principal|lead|director|head of|chief|vp|manager|teamledare|techlead|chefs\w+|expert|ledande|erfaren)\b|(?:enhets|avdelnings|team|projekt|grupp|sektions|it-)chef\b/i;
const entry =
  /\b(?:junior\w*|jr|entry[- ]?level|early career|trainee\w*|intern(?:ship)?|graduate(?:s)?|new grad|nyexaminerad\w*|nyutexaminerad\w*|nyexad\w*|praktik(?:ant|plats)?|examensarbete)\b/i;
const graduate =
  /\b(?:nyutexaminerad\w*|nyexaminerad\w*|nyexad\w*|recent graduates?|new grad(?:uate)?s?|entry[- ]level)\b/i;
const none =
  /\b(?:no (?:previous |prior |professional |work |commercial |industry )*experience (?:is )?(?:needed|required|necessary)|(?:experience|erfarenhet) (?:is not required|not required|krävs inte|är inget krav)|(?:ingen|utan) (?:tidigare |relevant |praktisk )*(?:arbets|yrkes)?erfarenhet(?: krävs)?|inget krav på (?:tidigare )?(?:arbets|yrkes)?erfarenhet|du behöver inte ha (?:någon )?(?:tidigare )?(?:arbets|yrkes)?erfarenhet)\b/i;
const preferred =
  /meriterande|önskvärt|plus i kanten|ett plus|en fördel|gärna|preferred|nice[- ]to[- ]have|a plus|bonus|ideally|desirable|advantage|not (?:a )?require|not mandatory|ej krav/i;
const required =
  /\b(?:requires?|required|must|mandatory|krav|krävs|ska ha|skall ha|minimum|minst)\b/i;
const experience =
  /experience|erfarenhet|\byoe\b|yrkesverksam|working (?:with|as|in)|arbetat|jobbat|praktiskt arbete/i;
const training =
  /university|degree|education|college|studies|bachelor|master's|contract|warranty|history|utbildning|universitet|studier|anställningstid|uppdragstid|vikariat|gymnasie|högskola|garanti/i;
const technical =
  /^\s*(?:in|of|with|som|inom|med|av)\s+(?:a |an |en )?(?:software|development|developing|building|backend|frontend|programming|coding|industry|technical|engineering|it\b|cyber|security|system|utveckl|drift|support|java|python|react|data|cloud|devops|aws|azure|\.net|c#|sql)/i;
const seniorRole =
  /(?:we(?:'re| are) (?:looking for|seeking|hiring)|vi söker|vi letar efter|rollen som|this is|you are)\s+(?:(?:a|an|en|our|nästa|vår)\s+){0,3}(?:senior\b|principal\b|staff engineer)|\b(?:senior (?:role|position)|senior (?:utvecklare|ingenjör) sökes)\b/i;
function result(kind, years, label, evidence = "", rank = 4) {
  return { kind, years, label, evidence: evidence.trim().slice(0, 240), rank };
}
// Look for a minimum in the same clause as experience. A range uses its
// lower bound. Keep the matching text so the reader can check the inference.
function requirement(line, m, optional) {
  const begin = m.index,
    end = begin + m[0].length;
  const before = line.slice(Math.max(0, begin - 88), begin),
    after = line.slice(end, end + 88);
  const local = before + m[0] + after;
  if (
    /^\s*(?:old\b|gammal|sedan|ago\b|of age|[- ]?long contract|(?:of )?(?:university|school|study|studies|college|education|higher education|a degree|utbildning|studier|högskoleutbildning|gymnasieutbildning|universitetsutbildning|garanti|anställningstid|vikariat)|in business)/i.test(
      after,
    )
  )
    return;
  if (
    /(?:last|past|senaste|founded|grundades|established|we have|vi har|företaget har|team has|our team has)\s*(?:over |över )?$/i.test(
      before,
    )
  )
    return;
  const direct =
    /^\s*(?:['’]s?)?\s*(?:of\s+|av\s+)?(?:(?:relevant|hands[- ]on|practical|professional|work|commercial|industry|prior|previous|proven|documented|dokumenterad|praktisk|tidigare|yrkesmässig|aktuell)\s+)*(?:experience|(?:arbets|yrkes)?erfarenhet)/i.test(
      after,
    );
  if (
    !direct &&
    training.test(local) &&
    !/(?:experience|erfarenhet).{0,26}$/i.test(before)
  )
    return;
  if (
    !direct &&
    !experience.test(local) &&
    !technical.test(after) &&
    !/^ (?:som (?!omedelbart|föregår|gått|passerat)|as a |as an )\S+/i.test(
      after,
    ) &&
    !/(?:minimum|minst|required|krav)\s*:?\s*$/i.test(before)
  )
    return;
  let n = words.get(m[1].toLowerCase()) ?? Number(m[1]);
  if (/(?:more than|\bover|över|mer än|fler än)\s*$/i.test(before)) n++;
  if (/(?:up to|högst|max(?:imalt)?|upp till|at most)\s*$/i.test(before)) {
    if (n > 3) return;
    n = 0;
  }
  const hint =
    before.split(/,|\bbut\b|\bmen\b/i).at(-1) +
    m[0] +
    after.split(/,|\bbut\b|\bmen\b/i)[0];
  const soft =
    preferred.test(hint) ||
    (!required.test(hint) &&
      (optional || /^(?:meriterande|preferred|nice to have)/i.test(line)));
  return { n, soft, line: line.slice(Math.max(0, begin - 75), end + 130) };
}
function assess({ title = "", description = "" }) {
  if (senior.test(title))
    return result("senior", null, "Senior role", title, 5);
  let hard,
    soft,
    zero = "",
    grad = "",
    optional = false;
  for (const raw of (title + "\n" + description).split(
    /[\n•;]+|(?<=[.!?])\s+/,
  )) {
    const line = raw.trim();
    if (!line) continue;
    if (seniorRole.test(line))
      return result("senior", null, "Senior role", line, 5);
    if (line.length < 65 && !/\d/.test(line)) {
      if (
        /^(?:meriterande|nice[- ]to[- ]have|preferred|bonus|önskvärt|det är meriterande)/i.test(
          line,
        )
      )
        optional = true;
      else if (
        /^(?:requirements|minimum|required|must|krav|kvalifikation|vi söker|du har|your profile)/i.test(
          line,
        ) ||
        line.endsWith(":")
      )
        optional = false;
    }
    const clear = none.exec(line);
    if (
      clear &&
      !/^\s+(?:av|inom|med|with|in|of)\b/i.test(
        line.slice(clear.index + clear[0].length),
      )
    )
      zero ||= line;
    if (
      graduate.test(line) &&
      !/(?:mentor|manage|coach|support|handled[ae]|erfarna konsulter och).{0,30}(?:new grads?|entry.level|ny\w*examinerad|recent graduates?)/i.test(
        line,
      )
    )
      grad ||= line;
    if (!/year|års?\b|årig|yrs?\b|yoe/i.test(line)) continue;
    for (const m of line.matchAll(years)) {
      const r = requirement(line, m, optional);
      if (!r) continue;
      if (r.soft) {
        if (!soft || soft.n < r.n) soft = r;
      } else if (!hard || hard.n < r.n) hard = r;
    }
  }
  if (hard?.n === 0 || (!hard && zero))
    return result("entry", 0, "0 yrs required", hard?.line || zero, 0);
  const best = hard || soft;
  if (best)
    return result(
      best.soft ? "preferred" : "required",
      best.n,
      best.n +
        (best.n === 1 ? " yr" : " yrs") +
        (best.soft ? " preferred" : " required"),
      best.line,
      best.soft ? 2 : 3,
    );
  if (grad || entry.test(title))
    return result("entry", 0, "Entry level", grad || title, 1);
  return result("unknown", null, "Experience unknown");
}
function allowed(e, p) {
  if (p.maxYears === -1) return true;
  if (e.kind === "preferred" && e.years === null && e.reviewed)
    return (p.minYears ?? 0) === 0;
  return (
    e.kind !== "senior" &&
    e.years !== null &&
    e.years >= (p.minYears ?? 0) &&
    e.years <= (p.maxYears ?? 3)
  );
}
module.exports = { assess, allowed };
