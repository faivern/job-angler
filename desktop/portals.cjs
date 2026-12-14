// Public career pages. A connected source keeps its original URL and SQLite ID.
// A route can change its fetch destination without duplicating a user's board.
const { parseDocument, DomUtils: D } = require("htmlparser2");
const publishers = require("./publishers.cjs");
const { timestamp, tooOld, openApplication } = require("./freshness.cjs");
function skipDetail(row, url, old, ctx) {
  const listing = {
    title: row[0] || old?.title || url,
    url,
    posted: timestamp(row[4]) || old?.posted,
    description: row[5] || old?.description,
    type: row[7],
  };
  return (
    tooOld(listing) ||
    (!listing.posted && ctx.expiredUrl?.(url) && !openApplication(listing))
  );
}
const tags = (n, t) => D.getElementsByTagName(t, n?.children || [], true);
const text = (n) => (n ? D.textContent(n).replace(/\s+/g, " ").trim() : "");
const inner = (n) => (n ? D.getInnerHTML(n) : "");
const cls = (n, c) =>
  D.findOne(
    (x) => x.attribs?.class?.split(/\s+/).includes(c),
    n?.children || [],
  );
const first = (n, t) => tags(n, t)[0];
const endDay = (t) => (t ? t + "T23:59:59" : undefined);
const getLang = (obj, en) =>
  obj?.entries?.find((x) => x.iso6391Code === (en ? "en" : "sv"))?.text ||
  obj?.entries?.[0]?.text;
const nextData = (n) =>
  JSON.parse(
    D.textContent(
      tags(n, "script").find((x) => x.attribs.id === "__NEXT_DATA__"),
    ),
  ).props.pageProps;
const teams = {
  "jobs.wise.se": "jobs.wise.se",
  "wise.se": "jobs.wise.se",
  "xamera.se": "jobb.xamera.se",
  "senterprise.se": "jobb.senterprise.se",
  "tacting.com": "tacting.teamtailor.com",
  "careers.redpill-linpro.com": "careers.redpill-linpro.com",
  "jobb.advania.se": "jobb.advania.se",
};
const constants = {
  "infusetalent.se": [
    "Infuse Talent",
    "https://www.infusetalent.se/lediga-jobb",
  ],
  "avielu.com": ["Avielu", "https://avielu.com/jobs"],
  "friday.se": ["Friday", "https://friday.se/lediga-jobb/"],
  "framtiden.com": ["Framtiden", "https://jobb.framtiden.com/jobs/Careers"],
  "jobb.framtiden.com": [
    "Framtiden",
    "https://jobb.framtiden.com/jobs/Careers",
  ],
  "academicwork.se": [
    "Academic Work",
    "https://www.academicwork.se/lediga-jobb",
  ],
  "quadruped.se": ["Quadruped", "https://quadruped.se/aktuella-rekryteringar/"],
  "karriarforetagen.se": [
    "Karriärföretagen",
    "https://karriarforetagen.se/traineeprogram/",
  ],
  "forsvarsmakten.se": [
    "Försvarsmakten",
    "https://www.forsvarsmakten.se/api/jobsearchapi/search?query=IT&page=0",
  ],
};
function route(s) {
  if (s.kind !== "Web feed") return null;
  const u = new URL(s.url),
    host = u.hostname.replace(/^www\./, "");
  let type,
    url = u.href,
    full = false,
    dynamic = false,
    manual = false;
  const publisher = publishers.route(u, host);
  if (publisher) return publisher;
  if (host === "se.jooble.org") return { type: "Jooble", manual: true, url };
  const team =
    teams[host] ||
    (Object.values(teams).includes(host) ||
    host.endsWith(".teamtailor.com") ||
    u.pathname === "/jobs.rss"
      ? host
      : null);
  if (team) {
    type = "Teamtailor";
    url = u.pathname === "/jobs.rss" ? u.href : "https://" + team + "/jobs.rss";
    full = true;
  } else if (host === "needo.se") {
    type = "Needo";
    if (u.pathname === "/") url = u.origin + "/lediga-jobb/";
  } else if (host === "jobnet.se") {
    type = "Jobnet";
    if (!u.pathname.includes("/search"))
      url = u.origin + (u.pathname.startsWith("/en") ? "/en" : "") + "/search";
  } else if (host === "nordictechjobs.com") {
    type = "Nordic Tech Jobs";
    const country =
      u.searchParams.get("countries") ||
      { denmark: "Denmark", sweden: "Sweden", norway: "Norway" }[
        u.pathname.split("/")[1]
      ];
    const input = { page: 1, limit: 50 };
    if (country) input.countries = country.split(",").map((x) => x.trim());
    url =
      "https://api.nordictechjobs.com/trpc/job.search?" +
      new URLSearchParams({ batch: 1, input: JSON.stringify({ 0: input }) });
  } else if (
    host === "recruit.visma.com" &&
    /AssignmentList\.aspx/i.test(u.pathname)
  ) {
    type = "Visma";
    full = true;
  } else if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    type = "LinkedIn";
    if (
      !u.searchParams.get("keywords") &&
      /^\/jobs\/?$|^\/$/.test(u.pathname)
    ) {
      url =
        "https://www.linkedin.com/jobs/search/?keywords=Software%20Engineer&location=Sweden";
    }
  } else if (
    host === "indeed.com" ||
    host.endsWith(".indeed.com") ||
    host === "stackholm.dev"
  ) {
    type = host === "stackholm.dev" ? "Stackholm" : "Indeed";
    manual = true;
  } else if (Object.hasOwn(constants, host)) {
    if (host === "karriarforetagen.se" && !u.pathname.includes("trainee"))
      return null;
    [type, url] = constants[host];
    dynamic = ["Infuse Talent", "Avielu"].includes(type);
    full =
      dynamic || ["Framtiden", "Friday", "Karriärföretagen"].includes(type);
  } else return null;
  return { type, url, full, dynamic, manual };
}
function rowsFor(type, body, s, plain) {
  if (type === "Nordic Tech Jobs") {
    const data = JSON.parse(body)[0].result.data;
    return data.jobs.map((x) => [
      x.title,
      x.company,
      [x.location, x.country].filter(Boolean).join(", "),
      "https://nordictechjobs.com/jobs/" + x.id,
      x.postedAt,
      x.description,
      x.fullyRemote ? "Remote" : "",
      x.type,
      x.applicationUrl,
      x.applicationDeadline || x.expiresAt,
    ]);
  }
  if (type === "Försvarsmakten") {
    return JSON.parse(body)
      .results.filter((x) => !x.isInternalJob && !x.isAppointedJob)
      .map((x) => [
        x.title,
        type,
        x.city,
        x.url,
        x.startPublish,
        x.description,
        "",
        x.contractExtent,
        x.applyUrl,
        x.stopPublish,
      ]);
  }
  if (type === "Karriärföretagen") {
    const entries = JSON.parse(
      body.match(/var\s+trainees\s*=\s*(\[.*?\])\s*;/s)?.[1] || "null",
    );
    if (!entries) throw Error("The trainee catalogue could not be located.");
    return entries
      .filter((x) => /^öppen/i.test(x.u))
      .map((x) => [
        x.t,
        x.f,
        x.a,
        x.p,
        null,
        x.c + "\n" + x.u,
        "",
        "Trainee",
        null,
        x.u
          .replace(/^öppen till\s*/i, "")
          .replace(/Maj/i, "May")
          .replace(/Okt/i, "Oct") + " 23:59:59",
        x.c,
      ]);
  }
  const n = parseDocument(body);
  if (type === "Framtiden") {
    const input = tags(n, "input").find((x) => x.attribs.id === "jobs");
    return JSON.parse(input.attribs.value)
      .filter((x) => x.Publish !== false)
      .map((x) => [
        x.Posting_Title || x.Job_Opening_Name,
        "Framtiden",
        x.City,
        "https://jobb.framtiden.com/jobs/Careers/" + x.id,
        x.Date_Opened,
        x.Job_Description,
        "",
        x.Job_Type,
      ]);
  }
  if (type === "Friday") {
    return tags(n, "div")
      .filter((x) => x.attribs["data-job-url"])
      .map((d) => [
        text(cls(d, "job-title-text")),
        type,
        text(cls(d, "job-location")),
        d.attribs["data-job-url"],
        text(cls(d, "post-date")).replaceAll(".", "-"),
        text(cls(d, "uk-hidden")),
        "",
        text(cls(d, "job-scope")),
      ]);
  }
  if (type === "Visma") {
    const employer = text(first(n, "title")).split(" - ").pop().trim();
    return tags(n, "a")
      .filter((a) => /AssignmentView\.aspx/i.test(a.attribs.href))
      .map((a) => {
        const p = tags(a, "p").map(text),
          dates = tags(a, "b").map(text);
        return [
          text(first(a, "h2")) || p[0],
          /^[A-ZÅÄÖ]{2,9}$/.test(employer) ? employer : s.name,
          p[1],
          a.attribs.href,
          dates[0],
          "",
          "",
          "",
          null,
          endDay(dates[1]),
        ];
      });
  }
  if (type === "Needo") {
    return tags(n, "a")
      .filter(
        (a) =>
          /\/lediga-jobb\/\d+-/.test(a.attribs.href) &&
          text(a) &&
          !/^läs mer/i.test(text(a)),
      )
      .map((a) => {
        const location = plain(inner(a.parent?.parent?.parent)).split("\n")[0];
        return [
          text(a),
          type,
          location !== text(a) && location.length < 65 ? location : "",
          a.attribs.href,
        ];
      });
  }
  if (type === "Quadruped") {
    return tags(n, "div")
      .filter(
        (a) =>
          a.attribs["data-url"]?.includes("/rekryteringar/") &&
          !/avslutad|tillsatt/i.test(text(a)),
      )
      .map((a) => [
        text(a).replace(/\s*läs mer$/i, ""),
        type,
        "",
        a.attribs["data-url"],
      ]);
  }
  if (type === "Academic Work") {
    return tags(n, "a")
      .filter(
        (a) =>
          a.attribs.href?.includes("/lediga-jobb/j/") && first(a.parent, "h4"),
      )
      .map((a) => {
        const p = tags(a.parent, "p").map(text);
        return [
          text(first(a.parent, "h4")),
          p.length >= 5 ? p[0] : type,
          p.at(-4),
          a.attribs.href,
          null,
          "",
          "",
          p.at(-3),
        ];
      });
  }
  if (type === "Jobnet") {
    const en = s.url.includes("/en");
    return nextData(n).searchResult.splitResult.entries.map((x) => [
      getLang(x.titleV2, en),
      x.company.companyName,
      x.office?.title,
      (en ? "/en/" : "/") + x.urlSlug,
      x.activeRecruitmentPeriod?.startTimestamp,
      "",
      x.distanceDays?.min > 0 ? "Hybrid" : "",
      "",
      null,
      x.activeRecruitmentPeriod?.endTimestamp,
    ]);
  }
  if (type === "LinkedIn") {
    return tags(n, "a")
      .filter((a) => a.attribs.href?.includes("/jobs/view/"))
      .map((a) => {
        const card = a.parent;
        const id =
          card.attribs["data-entity-urn"]?.match(/jobPosting:(\d+)/)?.[1];
        return [
          text(first(card, "h3")) || text(a),
          text(first(card, "h4")),
          text(cls(card, "job-search-card__location")),
          id
            ? "https://www.linkedin.com/jobs/view/" + id
            : a.attribs.href.split("?")[0],
          first(card, "time")?.attribs.datetime,
        ];
      });
  }
  if (type === "Infuse Talent") {
    return tags(n, "a")
      .filter(
        (a) => a.attribs.href?.includes("/lediga-jobb/") && first(a, "h3"),
      )
      .map((a) => {
        const [city, date] = tags(a, "span").map(text);
        return [
          text(first(a, "h3")),
          type,
          city,
          a.attribs.href,
          date
            ?.replace(/maj/i, "May")
            .replace(/okt/i, "Oct")
            .replace(/juni/i, "June")
            .replace(/juli/i, "July")
            .replace(/mars/i, "March"),
        ];
      });
  }
  if (type === "Avielu") {
    return tags(n, "a")
      .filter((a) => /^\/jobs\/[\w-]+/.test(a.attribs.href))
      .map((a) => {
        let card = a.parent;
        while (card && !first(card, "h3")) card = card.parent;
        const info = tags(card, "div")
          .filter((d) => !first(d, "div") && !first(d, "h3"))
          .map(text)
          .filter(Boolean);
        return [
          text(first(card, "h3")),
          type,
          info[0],
          a.attribs.href,
          null,
          info.join("\n"),
          info[1],
          info[1]?.split("•")[0],
          null,
          endDay(text(card).match(/Deadline:\s*(\d{4}-\d\d-\d\d)/)?.[1]),
        ];
      });
  }
  throw Error("Unsupported board format.");
}
// Fetch a bounded set of public posting pages per cycle. Never execute embedded scripts.
async function enrich(plan, s, rows, ctx, download, plain) {
  const { type, url } = plan;
  const en = s.url.includes("/en");
  const site = new URL(url);
  const candidates = new Map();
  for (const row of rows) {
    const u = new URL(row[3], url);
    if (u.origin === site.origin) candidates.set(u.href, row);
  }
  if (
    type === "Academic Work" ||
    (type === "Jobnet" &&
      new URL(s.url).pathname.replace(/\/$/, "").match(/^(\/en)?$/))
  ) {
    try {
      const body = (
        await download(
          site.origin +
            (type === "Academic Work" ? "/sitemap.xml" : "/server-sitemap.xml"),
        )
      ).body;
      const entries = tags(parseDocument(body, { xmlMode: true }), "loc")
        .map((x) => [text(x), text(first(x.parent, "lastmod"))])
        .sort((a, b) => b[1].localeCompare(a[1]));
      for (const [link, modified] of entries) {
        const u = new URL(link);
        if (
          u.origin !== site.origin ||
          (type === "Academic Work" && !u.pathname.includes("/lediga-jobb/j/"))
        )
          continue;
        if (type === "Jobnet" && en) u.pathname = "/en" + u.pathname;
        if (candidates.has(u.href)) {
          candidates.get(u.href)[4] ||= modified;
          continue;
        }
        const hint = u.pathname
          .split("/")
          .filter(Boolean)
          .at(type === "Jobnet" ? -1 : -2)
          ?.replaceAll("-", " ");
        if (hint && ctx.relevant?.(hint))
          candidates.set(u.href, [null, type, "", u.href, modified]);
      }
    } catch {
      /* The board itself remains usable when its public sitemap is offline. */
    }
  }
  let budget = 8;
  const result = [];
  for (const [link, row] of candidates) {
    row[3] = link;
    const old = ctx.cache?.get(link);
    if (skipDetail(row, link, old, ctx)) {
      // Keep date metadata through normalization so an all-stale feed
      // remains distinguishable from a broken parser.
      if (row[0]) {
        row[4] ||= old?.posted;
        result.push(row);
      }
      continue;
    }
    if (old?.description && old.detailAt > Date.now() - 2 * 86400000) {
      result.push([
        old.title,
        old.company,
        old.location,
        link,
        old.posted,
        old.description,
        old.mode,
        old.type,
        old.apply,
        old.deadline ? new Date(old.deadline).toISOString() : null,
        "",
        old.detailAt,
      ]);
      continue;
    }
    const before = row[0];
    if (budget > 0 && (!before || ctx.relevant?.(before))) {
      budget--;
      try {
        const detail = parseDocument(
          type === "Infuse Talent"
            ? await ctx.render({ ...plan, url: link })
            : (await download(link)).body,
        );
        if (type === "Infuse Talent") row[5] = inner(cls(detail, "prose"));
        else if (type === "Academic Work") {
          const body = plain(inner(first(detail, "main")));
          row[0] = text(first(detail, "h1")) || before;
          row[2] =
            body.match(/(?:Plats|Location):\s*\n([^\n]+)/)?.[1] || row[2];
          row[7] = body.match(/Omfattning:\s*\n([^\n,]+)/)?.[1] || row[7];
          row[5] = body
            .split(/(?:Om tjänsten|About the role|About the assignment)\n/i)
            .pop()
            .split(/Liknande jobb|Andra lediga jobb|Similar jobs/)[0];
        } else if (type === "Jobnet") {
          const job = nextData(detail).jobListing;
          if (
            job.state !== "PUBLISHED" ||
            job.isDemoJobListing ||
            job.isUnlistedJobListing
          )
            continue;
          row[0] = getLang(job.titleV2, en);
          row[1] = job.company.companyName;
          row[2] = job.office?.title;
          row[4] = job.activeRecruitmentPeriod?.startTimestamp || row[4];
          row[5] = [
            "aboutRoleIngressText",
            "aboutRoleDescriptionText",
            "yourJobText",
            "competenciesText",
            "personalTraitsText",
          ]
            .map((key) => getLang(job[key], en))
            .filter(Boolean)
            .join("\n");
          row[9] = job.activeRecruitmentPeriod?.endTimestamp;
        } else if (type === "Visma") {
          row[5] = inner(cls(detail, "assignment-description"));
          row[8] = tags(detail, "a").find((a) =>
            a.attribs.href?.includes("/spa/public/apply"),
          )?.attribs.href;
        } else if (type === "Needo") {
          row[5] = inner(cls(detail, "pnty-single-job"));
          const meta = tags(detail, "div")
            .map(text)
            .find((t) => t.length < 150 && /^Arbetsgivare .+ Stad /.test(t));
          if (meta) {
            const [name, city] = meta.slice(13).split(" Stad ");
            row[1] = name || row[1];
            row[2] = city || row[2];
          }
        } else if (type === "Quadruped")
          row[5] = inner(
            cls(detail, "elementor-widget-theme-post-content") ||
              cls(detail, "elementor-widget-text-editor"),
          );
        if (row[5]) row[11] = Date.now();
      } catch (e) {
        if (/HTTP (403|429)/.test(e.message)) budget = 0;
      }
    }
    if (row[0]) result.push(row);
    else if (old?.title)
      result.push([
        old.title,
        old.company,
        old.location,
        link,
        old.posted,
        old.description,
        old.mode,
        old.type,
        old.apply,
        old.deadline ? new Date(old.deadline).toISOString() : null,
      ]);
  }
  return result;
}
async function load(plan, s, ctx, download, plain) {
  if (plan.manual)
    throw Error(
      "Automatic import unavailable. Use Import links from your browser.",
    );
  if (plan.dynamic && !ctx.render)
    throw Error("Refresh this source in the desktop app.");
  const body = plan.dynamic
    ? await ctx.render(plan)
    : (await download(plan.url)).body;
  if (plan.type === "Teamtailor") return body;
  if (plan.publisher) {
    const rows = publishers.rowsFor(plan.type, body);
    if (["Varbi", "ReachMee"].includes(plan.type)) {
      let budget = 12;
      for (const row of rows) {
        if (!ctx.relevant?.(row[0])) continue;
        const u = new URL(row[3], plan.url);
        if (u.origin !== new URL(plan.url).origin) continue;
        const old = ctx.cache?.get(u.href);
        if (skipDetail(row, u.href, old, ctx)) continue;
        if (old?.description) {
          row[5] = old.description;
          row[11] = old.detailAt;
        }
        if (old?.detailAt > Date.now() - 2 * 86400000 || budget <= 0) continue;
        budget--;
        try {
          const page = parseDocument((await download(u.href)).body);
          const desc = plain(
            inner(cls(page, plan.type === "Varbi" ? "job-desc" : "jobad-body")),
          );
          if (desc) {
            row[5] = desc;
            row[11] = Date.now();
          }
        } catch {
          /* Still show the verified vacancy when its detail page is offline. */
        }
      }
    }
    return rows;
  }
  let rows = rowsFor(plan.type, body, s, plain);
  if (plan.type === "LinkedIn" && plan.url !== s.url) {
    const security = await download(
      plan.url.replace("Software%20Engineer", "cybersecurity") + "&sortBy=DD",
    ).catch(() => null);
    if (security) rows.push(...rowsFor(plan.type, security.body, s, plain));
  }
  if (plan.type === "Försvarsmakten") {
    const count = JSON.parse(body).totalMatching;
    for (let p = 1; p < Math.min(Math.ceil(count / 15), 5); p++) {
      const next = await download(plan.url.replace("page=0", "page=" + p));
      rows.push(...rowsFor(plan.type, next.body, s, plain));
    }
  }
  if (
    [
      "Academic Work",
      "Jobnet",
      "Needo",
      "Quadruped",
      "Visma",
      "Infuse Talent",
    ].includes(plan.type)
  )
    rows = await enrich(plan, s, rows, ctx, download, plain);
  return rows;
}
function clipboardRows(s, html) {
  const u = new URL(s.url),
    root = u.hostname.replace(/^www\./, "");
  const rows = [];
  for (const a of tags(parseDocument(html), "a")) {
    try {
      const link = new URL(a.attribs.href, u);
      if (
        link.protocol !== "https:" ||
        !(
          link.hostname === root ||
          link.hostname.endsWith("." + root) ||
          (root.endsWith(".indeed.com") &&
            link.hostname.endsWith(".indeed.com"))
        )
      )
        continue;
      let title = text(a) || a.attribs.title;
      if (
        !title ||
        title.length < 4 ||
        /^(apply|view|visa|läs mer|read more|next|previous|jobs|log in|sign in|ansök)/i.test(
          title,
        )
      )
        continue;
      if (root.endsWith("indeed.com")) {
        const key = link.searchParams.get("jk") || link.searchParams.get("vjk");
        if (!key) continue;
        link.pathname = "/viewjob";
        link.search = "?jk=" + encodeURIComponent(key);
      } else if (root === "se.jooble.org") {
        if (!/^\/desc\/[^/]+/.test(link.pathname)) continue;
        link.search = "";
      } else if (
        !/\/(jobs?|roles?|position|vacancies|openings?|lediga-jobb|annonser)\//i.test(
          link.pathname,
        )
      )
        continue;
      rows.push([title, s.name, "", link.href]);
    } catch {}
  }
  return rows;
}
module.exports = { route, rowsFor, load, clipboardRows };
