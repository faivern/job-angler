const { parseDocument, DomUtils: D } = require("htmlparser2");
const tags = (el, t) => D.getElementsByTagName(t, el?.children || [], true);
const text = (n) => (n ? D.textContent(n).replace(/\s+/g, " ").trim() : "");
const attr = (n, k, v) =>
  D.findOne((x) => x.attribs?.[k]?.split(/\s+/).includes(v), n?.children || []);
const pages = {
  "quest.se": ["Quest Consulting", "/lediga-jobb/"],
  "sweco.se": ["Sweco", "/karriar/lediga-tjanster/"],
  "jobs.gjensidige.com": ["Gjensidige", "/search/"],
  "jobs.ch": ["jobs.ch", "/en/vacancies/"],
  "jobbsafari.se": ["Jobbsafari", "/lediga-jobb"],
  "meetastudent.com": ["Meet a Student", "/ledigajobb/"],
  "jobbify.se": ["Jobbify", "/job/"],
  "safemind.se": ["Safemind", "/lediga-jobb-tjanster/"],
  "ledigajobb.se": ["Ledigajobb.se", "/lediga-jobb"],
  "thehub.io": ["The Hub", "/jobs"],
  "saab.com": ["Saab", "/career/job-opportunities"],
  "jobs.jobshark.eu": ["Jobshark", "/"],
  "studentconsulting.com": ["StudentConsulting", "/sv/lediga-jobb/"],
  "happygroup.se": ["Happy Group", "/lediga-tjanster"],
  "unikresurs.se": ["Unik Resurs", "/lediga-tjanster/"],
  "konsultia.se": ["Konsultia", "/jobb/"],
  "oio.se": ["OIO", "/lediga-tjanster"],
  "tng.se": ["TNG", "/karriar/"],
};
function route(u, host) {
  let type,
    url = u.href,
    full = false;
  if (host === "csn.se" && u.pathname.endsWith("/lediga-tjanster.html")) {
    type = "ReachMee";
    url =
      "https://web103.reachmee.com/ext/I021/1616/main?site=6&validator=a6d4fb650bf3a5de97269603efc2899c&lang=SE";
  } else if (host === "amazon.jobs" && u.pathname === "/en/search.json")
    type = "Amazon Jobs";
  else if (host.endsWith(".varbi.com") && !/jobID:/i.test(u.pathname))
    type = "Varbi";
  else if (
    host === "api.smartrecruiters.com" &&
    /^\/v1\/companies\/[^/]+\/postings\/?$/.test(u.pathname)
  )
    type = "SmartRecruiters";
  else if (
    host.endsWith(".recruitee.com") &&
    /^\/(api\/offers\/?)?$/.test(u.pathname)
  ) {
    type = "Recruitee";
    url = u.origin + "/api/offers/";
    full = true;
  } else if (Object.hasOwn(pages, host)) {
    const [name, path] = pages[host];
    type = name;
    if (u.pathname === "/") url = u.origin + path + u.search;
  } else return null;
  return { type, url, full, publisher: true };
}
function rowsFor(type, body) {
  if (type === "Amazon Jobs")
    return JSON.parse(body).jobs.map((x) => [
      x.title,
      x.company_name,
      x.location,
      x.job_path,
      x.posted_date,
      [x.description, x.basic_qualifications, x.preferred_qualifications]
        .filter(Boolean)
        .join("\n"),
      "",
      x.job_schedule_type,
    ]);
  if (type === "SmartRecruiters")
    return JSON.parse(body).content.map((x) => [
      x.name,
      x.company.name,
      x.location?.fullLocation,
      "https://jobs.smartrecruiters.com/" +
        encodeURIComponent(x.company.identifier) +
        "/" +
        encodeURIComponent(x.id),
      x.releasedDate,
      "",
      x.location?.hybrid ? "Hybrid" : x.location?.remote ? "Remote" : "",
      x.typeOfEmployment?.label,
      null,
      x.unpublishOn,
    ]);
  if (type === "Recruitee")
    return JSON.parse(body).offers.map((x) => [
      x.title,
      x.company_name,
      [x.city, x.country].filter(Boolean).join(", ") || x.location,
      x.careers_url,
      x.published_at,
      [x.description, x.requirements].filter(Boolean).join("\n"),
      x.hybrid ? "Hybrid" : x.remote ? "Remote" : "",
      x.employment_type_code,
      x.careers_apply_url,
      x.close_at,
    ]);
  const rows = [],
    seen = new Set();
  const doc = parseDocument(body);
  for (const a of tags(doc, "a")) {
    const href = a.attribs.href;
    if (!href || seen.has(href)) continue;
    let t, c, l, date, desc, kind, end;
    const field = (name) => text(tags(a, name)[0]);
    const group = a.parent?.parent;
    if (type === "ReachMee" && /\/job\?.*job_id=\d+/.test(href)) {
      const cells = tags(group, "td").map(text);
      t = text(a);
      l = cells[2];
      const deadline = cells[1]?.match(/\d{4}-\d\d-\d\d/)?.[0];
      if (deadline) end = deadline + "T23:59:59";
    } else if (type === "Quest Consulting" && /\/lediga-jobb\/\d+/.test(href)) {
      [t, l] = tags(a, "h5").map(text);
    } else if (type === "Sweco" && a.attribs.class?.includes("js-vacancy-link"))
      t = text(a).replace(/^View vacancy:\s*/i, "");
    else if (type === "Varbi" && /\/what:spontaneous\/jobID:\d+/i.test(href)) {
      const label = text(a);
      if (label)
        t = /spontanans|open application/i.test(label)
          ? label
          : "Spontanansökan – " + label;
    } else if (type === "Varbi" && /\/what:job\/jobID:\d+/i.test(href)) {
      const cells = tags(group, "td").map(text);
      if (!cells.length || tags(group, "a")[0] !== a) continue;
      t = text(a);
      l = cells[1];
      c = cells[2];
      const deadline = cells.find((x) => /^\d{4}-\d\d-\d\d$/.test(x));
      if (deadline) end = deadline + "T23:59:59";
    } else if (type === "The Hub" && /\/jobs\/[a-f0-9]{24}/i.test(href)) {
      t = text(attr(a.parent, "class", "card-job-find-list__position"));
      [c, l, kind] = tags(
        attr(a.parent, "class", "bullet-inline-list"),
        "span",
      ).map(text);
    } else if (type === "jobs.ch" && /\/vacancies\/detail\//.test(href)) {
      t = a.attribs.title;
      const parts = tags(a, "p").map(text);
      l = parts[1];
      c = parts.at(-1);
      kind = parts[3];
    } else if (type === "Jobbsafari" && /\/jobb\/.+/.test(href)) {
      t = field("h3");
      const parts = tags(a, "span")
        .map(text)
        .filter((x) => x && x.length < 115 && !/css-|Rekommenderat/.test(x));
      [c, l] = parts;
    } else if (
      type === "Ledigajobb.se" &&
      /\/jobb\/[^/]+\//.test(href) &&
      a.attribs.class?.includes("job-link")
    ) {
      t = text(a);
      [c, l] = [
        ...new Set(
          D.findAll(
            (x) => x.attribs?.class?.includes("text-truncate-1"),
            group.children,
          ).map(text),
        ),
      ];
    } else if (type === "Gjensidige" && /\/job\//.test(href)) {
      t = text(a);
      l = text(attr(group, "class", "jobLocation"));
    } else if (
      (type === "Jobbify" || type === "Meet a Student") &&
      a.attribs.class?.includes("j-job-box-link")
    ) {
      [t, c, l, kind] = tags(a, "span").map(text);
    } else if (type === "Safemind" && /\/lediga-jobb\/\d+/.test(href)) {
      t = text(a);
      const parts = tags(group, "span").map(text).filter(Boolean);
      c = parts[0];
      l = parts.at(-1);
    } else if (
      type === "Saab" &&
      /\/career\/job-opportunities\/[^/?#]+/.test(href)
    )
      t = text(a);
    else if (type === "Jobshark" && /\/jobs\/.+-\d+/.test(href)) {
      [t, c, l] = tags(a, "span").map(text);
    } else if (
      type === "StudentConsulting" &&
      a.attribs.class?.includes("o-job-card")
    ) {
      t = field("h2");
      desc = text(attr(a, "class", "o-job-card__description"));
      l = href.split("/").at(-3);
    } else if (type === "Happy Group" && /\/annonser\/.+/.test(href)) {
      t = field("h3");
      date = tags(a, "time")[0]?.attribs.datetime;
    } else if (type === "Unik Resurs" && /\/lediga-tjanster\/\d+/.test(href)) {
      t = field("h3");
      [c, l] = tags(a, "p").map(text);
    } else if (type === "OIO" && /\/lediga-tjanster\/.+/.test(href)) {
      [t, c, l, kind] = ["title", "company", "location", "extent"].map((v) =>
        text(attr(a, "ponty-element", v)),
      );
    } else if (type === "Konsultia" && /\/lediga-jobb\/jobb\/\d+/.test(href)) {
      t = field("span");
      l = a.attribs["data-location"];
    } else if (
      type === "TNG" &&
      a.attribs.class?.includes("module-jobwidget__item__title")
    )
      t = text(a);
    if (t) {
      rows.push([t, c, l, href, date, desc, "", kind, null, end]);
      seen.add(href);
    }
  }
  if (
    !rows.length &&
    ["Varbi", "ReachMee"].includes(type) &&
    !/inga (?:lediga |aktuella )?(?:jobb|tjänster|anställningar|annonser)|no (?:open |available )?(?:positions|vacancies)/i.test(
      text(doc),
    )
  )
    throw Error("Could not verify the public vacancy list.");
  return rows;
}
module.exports = { route, rowsFor };
