const https = require("node:https");
const dns = require("node:dns");
const ip = require("ipaddr.js");
const { parseDocument, DomUtils: D } = require("htmlparser2");
const { decodeHTML } = require("entities");
const { createHash } = require("node:crypto");
const { route, load, clipboardRows } = require("./portals.cjs");
const {
  timestamp,
  tooOld,
  openApplication,
  WINDOW,
  localDate,
} = require("./freshness.cjs");
const clean = (s, n = 250) =>
  String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, n);
const slug = (s) =>
  clean(s)
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (x) => x.toUpperCase());
const hash = (s) => createHash("sha256").update(s).digest("hex").slice(0, 24);
function listingId(url) {
  const canonical = new URL(url);
  for (const key of [...canonical.searchParams.keys()])
    if (/^(utm_|gh_src|ref$)/i.test(key)) canonical.searchParams.delete(key);
  return hash(canonical.href);
}
function safeUrl(value, base) {
  const u = new URL(String(value).trim(), base);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    ip.isValid(u.hostname.replace(/^\[|\]$/g, "")) ||
    u.hostname === "localhost" ||
    u.hostname.endsWith(".local") ||
    !u.hostname.includes(".")
  )
    throw Error("Use a public HTTPS page.");
  u.hash = "";
  return u.href;
}
// Resolve each request once. Only use vetted public addresses, including after redirects.
function lookup(host, options, cb) {
  dns.lookup(host, { all: true }, (err, addresses) => {
    if (err) return cb(err);
    const good = addresses.filter(
      (a) => ip.process(a.address).range() === "unicast",
    );
    if (!good.length)
      return cb(Error("Private network addresses are not supported."));
    options.all ? cb(null, good) : cb(null, good[0].address, good[0].family);
  });
}
function download(url, redirects = 0, signal) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(24000);
    const req = https.get(
      safeUrl(url),
      {
        lookup,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: {
          "User-Agent": "JobAngler/1.4",
          Accept: "application/json, application/rss+xml, text/html, */*",
        },
      },
      (res) => {
        const code = res.statusCode;
        if (
          [301, 302, 303, 307, 308].includes(code) &&
          res.headers.location &&
          redirects < 4
        ) {
          res.destroy();
          try {
            resolve(
              download(
                safeUrl(res.headers.location, url),
                redirects + 1,
                signal,
              ),
            );
          } catch (e) {
            reject(e);
          }
          return;
        }
        if (code !== 200) {
          res.destroy();
          return reject(
            Error("HTTP " + code + " · Check that this listing is public."),
          );
        }
        let size = 0,
          chunks = [];
        res.on("data", (c) => {
          size += c.length;
          if (size > 24e6)
            res.destroy(Error("Feed exceeds 24 MB. Try a narrower search."));
          else chunks.push(c);
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve({ body: Buffer.concat(chunks).toString("utf8"), url }),
        );
      },
    );
    req.on("error", reject);
  });
}
function source(url, name) {
  if (!url?.trim()) throw Error("Paste a source URL first.");
  const u = new URL(
    safeUrl(/^https?:/i.test(url.trim()) ? url : "https://" + url.trim()),
  );
  const host = u.hostname.replace(/^www\./, "");
  let [token, second, third, fourth] = u.pathname.split("/").filter(Boolean);
  let kind = "Web feed",
    endpoint = u.href,
    label = host;
  if (
    [
      "job-boards.greenhouse.io",
      "boards.greenhouse.io",
      "boards-api.greenhouse.io",
      "job-boards.eu.greenhouse.io",
    ].includes(host) ||
    host === "greenhouse.io"
  ) {
    token =
      host === "boards-api.greenhouse.io"
        ? third
        : u.searchParams.get("for") || token;
    kind = "Greenhouse";
    endpoint =
      "https://boards-api.greenhouse.io/v1/boards/" +
      token +
      "/jobs?content=true";
  } else if (
    [
      "jobs.lever.co",
      "jobs.eu.lever.co",
      "api.lever.co",
      "api.eu.lever.co",
    ].includes(host)
  ) {
    if (host.startsWith("api.")) token = third;
    kind = "Lever";
    endpoint =
      "https://api." +
      (host.includes(".eu.") ? "eu." : "") +
      "lever.co/v0/postings/" +
      token +
      "?mode=json";
    const limit = Number(u.searchParams.get("limit"));
    if (Number.isInteger(limit) && limit > 0 && limit <= 1000)
      endpoint += "&limit=" + limit;
  } else if (["jobs.ashbyhq.com", "api.ashbyhq.com"].includes(host)) {
    if (host.startsWith("api.")) token = third;
    kind = "Ashby";
    endpoint = "https://api.ashbyhq.com/posting-api/job-board/" + token;
  } else if (
    host === "arbetsformedlingen.se" ||
    host === "jobsearch.api.jobtechdev.se"
  ) {
    kind = "Platsbanken";
    label = "Platsbanken";
    let params = new URLSearchParams(
      host.startsWith("jobsearch") ? u.search : "",
    );
    const q = u.searchParams.get("q") || u.searchParams.get("searchString");
    if (q) params.set("q", q);
    else if (!params.size) params.set("occupation-field", "apaJ_2ja_LuF");
    params.set("limit", "100");
    endpoint = "https://jobsearch.api.jobtechdev.se/search?" + params;
  } else if (host === "arbeitnow.com") {
    kind = "Arbeitnow";
    label = kind;
    endpoint = "https://www.arbeitnow.com/api/job-board-api";
  }
  if (["Greenhouse", "Lever", "Ashby"].includes(kind)) {
    if (!token || !/^[\w.-]+$/.test(token) || token === "..")
      throw Error("Include a company board name in the URL.");
    label = slug(token);
  }
  return {
    id: hash(endpoint),
    name: clean(name, 70) || label,
    url: u.href,
    endpoint,
    kind,
  };
}
function plain(html) {
  if (!html) return "";
  if (/&lt;\/?(?:p|div|ul|h\d|br|strong)\b/i.test(html))
    html = decodeHTML(html);
  function read(n) {
    if (n.type === "text") return n.data.replace(/\s+/g, " ");
    if (["style", "script", "noscript"].includes(n.name)) return "";
    let v = (n.children || []).map(read).join("");
    if (n.name === "li") return "\n• " + v.trim() + "\n";
    if (
      [
        "p",
        "div",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "section",
        "br",
        "tr",
        "ul",
        "ol",
      ].includes(n.name)
    )
      return "\n" + v + "\n";
    return v;
  }
  return read(parseDocument(html))
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .join("\n");
}
function workplace(address) {
  if (!address) return "";
  const { country, municipality, city, region } = address;
  const town = municipality || city;
  if (country && !/^(?:Sweden|Sverige|SE)$/i.test(country))
    return [town, country].filter(Boolean).join(", ");
  return town || region || country || "";
}
function jsonRows(s, j) {
  if (s.kind === "Ashby")
    return j.jobs
      .filter((x) => x.isListed !== false)
      .map((x) => [
        x.title,
        s.name,
        x.location,
        x.jobUrl,
        x.publishedAt,
        x.descriptionHtml || x.descriptionPlain,
        x.workplaceType,
        x.employmentType,
        x.applyUrl,
      ]);
  if (s.kind === "Lever")
    return j.map((x) => [
      x.text,
      s.name,
      x.categories?.location,
      x.hostedUrl,
      x.createdAt,
      [
        x.description,
        ...(x.lists || []).map((l) => "<h3>" + l.text + "</h3>" + l.content),
        x.additional,
      ].join("\n"),
      x.workplaceType,
      x.categories?.commitment,
      x.applyUrl,
    ]);
  if (s.kind === "Greenhouse")
    return j.jobs.map((x) => [
      x.title,
      x.company_name || s.name,
      x.location?.name,
      x.absolute_url,
      x.first_published || x.updated_at,
      x.content,
      "",
      x.metadata?.find((m) => /employment type/i.test(m.name))?.value,
    ]);
  if (s.kind === "Platsbanken")
    return j.hits
      .filter((x) => !x.removed)
      .map((x) => [
        x.headline,
        x.employer?.name,
        workplace(x.workplace_address),
        x.webpage_url,
        x.publication_date,
        x.description?.text,
        x.workplace_model?.label,
        x.working_hours_type?.label,
        x.application_details?.url,
        x.application_deadline,
        undefined,
        undefined,
        x.employer?.organization_number,
      ]);
  let rows = Array.isArray(j) ? j : j.jobs || j.data || j.results || [j];
  if (!Array.isArray(rows)) return [];
  return rows.map((x) => {
    const loc = [x.jobLocation].flat()[0]?.address;
    return [
      x.title || x.name,
      x.hiringOrganization?.name ||
        x.company_name ||
        x.company?.name ||
        x.company,
      [loc?.addressLocality, loc?.addressCountry?.name || loc?.addressCountry]
        .filter(Boolean)
        .join(", ") ||
        x.location?.name ||
        x.location ||
        x.candidate_required_location,
      x.url || x.jobUrl || x.absolute_url || x.link,
      x.datePosted ||
        x.date_posted ||
        x.publishedAt ||
        x.published_at ||
        x.publication_date ||
        x.created_at ||
        x.createdAt ||
        x.posted,
      x.description || x.content,
      x.remote || x.jobLocationType === "TELECOMMUTE"
        ? "Remote"
        : x.workplaceType,
      x.employmentType || x.job_type || x.job_types?.[0],
      x.applyUrl,
      x.validThrough,
    ];
  });
}
function webRows(s, body) {
  if (/^\s*[\[{]/.test(body)) return jsonRows(s, JSON.parse(body));
  const xml = /<(rss|feed|rdf:RDF)[\s>]/i.test(body);
  const doc = parseDocument(body, { xmlMode: xml });
  const tags = (node, name) =>
    D.getElementsByTagName(name, node.children || [], true);
  if (xml)
    return [...tags(doc, "item"), ...tags(doc, "entry")].map((n) => {
      const get = (name) => D.textContent(tags(n, name)[0] || { children: [] });
      return [
        get("title"),
        get("author") ||
          get("dc:creator") ||
          (get("tt:location") && D.textContent(tags(doc, "title")[0])) ||
          s.name,
        get("location") ||
          [...new Set(tags(n, "tt:city").map((x) => D.textContent(x)))].join(
            ", ",
          ),
        tags(n, "link")[0]?.attribs?.href || get("link"),
        get("pubDate") || get("published") || get("updated"),
        get("content:encoded") || get("content") || get("description"),
        get("remoteStatus"),
      ];
    });
  let rows = [];
  function visit(o) {
    if (!o || typeof o !== "object") return;
    if ([o["@type"]].flat().includes("JobPosting"))
      rows.push(
        ...jsonRows(s, {
          ...o,
          url: o.url || o.mainEntityOfPage?.["@id"] || s.url,
        }),
      );
    else for (const child of Object.values(o)) visit(child);
  }
  for (const node of tags(doc, "script").filter(
    (n) => n.attribs.type === "application/ld+json",
  )) {
    try {
      visit(JSON.parse(D.textContent(node)));
    } catch {}
  }
  if (rows.length) return rows;
  // A static board may expose only links. Never synthesize a description.
  return tags(doc, "a")
    .filter((n) =>
      /\/(jobs?|careers?|positions?|openings?|vacancies|annonser|lediga-jobb|lediga-tjanster|rekryteringar|pnty_job)\/[^/?#]+/i.test(
        n.attribs.href || "",
      ),
    )
    .map((n) => [clean(D.textContent(n)), s.name, "", n.attribs.href])
    .filter(
      ([t]) =>
        t.length >= 4 &&
        t.length < 170 &&
        !/^(apply|view|learn more|read more|see all|details|jobs|open positions|läs mer|ansök|visa alla|lediga jobb|se alla|sök jobb)/i.test(
          t,
        ),
    );
}
function parse(s, body, base = s.url, accept) {
  if (
    /^\s*(?:<\?xml[^>]*>\s*)?<rss\b[^>]*>\s*<channel\b[\s\S]*<\/channel>\s*<\/rss>\s*$/i.test(
      body,
    ) &&
    !/<item\b/i.test(body)
  )
    return [];
  const rows =
    s.kind === "Web feed" ? webRows(s, body) : jsonRows(s, JSON.parse(body));
  return normalize(s, rows, base, accept);
}
function normalize(s, rows, base = s.url, accept) {
  const unique = new Map();
  let valid = false;
  for (let [
    title,
    company,
    location,
    url,
    date,
    description,
    model,
    type,
    apply,
    deadline,
    categoryHint,
    detailAt,
    employerOrg,
  ] of rows) {
    if (!title || !url) continue;
    try {
      url = safeUrl(url, base);
    } catch {
      continue;
    }
    try {
      apply = apply ? safeUrl(apply, base) : url;
    } catch {
      apply = url;
    }
    title = clean(title);
    company = clean(company || s.name, 110);
    location = clean(location, 160);
    const label = [model, location, title].join(" ");
    const mode = /hybrid/i.test(label)
      ? "Hybrid"
      : /remote|distans|distributed/i.test(label)
        ? "Remote"
        : /on.?site|office|på plats/i.test(label)
          ? "On-site"
          : "";
    location = location
      .replace(
        /^(hybrid|remote|on.?site)[ ,\-–]+|\s*\((remote|hybrid|on.?site)\)$/gi,
        "",
      )
      .trim();
    if (/^(remote|hybrid|distributed|on.?site)$/i.test(location)) location = "";
    type = clean(type, 60).replace(/[_-]/g, " ");
    if (/full\s*time|heltid/i.test(type)) type = "Full-time";
    if (/part\s*time|deltid/i.test(type)) type = "Part-time";
    const posted = timestamp(date);
    const id = listingId(url);
    valid = true;
    const raw = String(description || "").slice(0, 130000);
    const text = /<[a-z][^>]*>|&lt;/i.test(raw) ? plain(raw) : raw.trim();
    const listing = {
      id,
      title,
      company,
      location,
      mode,
      type,
      url,
      apply,
      posted: posted || 0,
      deadline: timestamp(deadline),
      categoryHint,
      detailAt,
      employerOrg,
      description: text.slice(0, 50000),
    };
    if (!accept || accept(listing)) unique.set(id, listing);
  }
  if (!valid && s.kind === "Web feed")
    throw Error(
      "No readable postings. Try a public RSS, JSON, or company job board URL. Sign-in and JavaScript-only pages are unsupported.",
    );
  return [...unique.values()].slice(0, 2000);
}
async function collect(s, ctx = {}) {
  const read = (url) => download(url, 0, ctx.signal);
  const now = Date.now();
  const accept = (j) => {
    if (tooOld(j, now)) {
      ctx.stale?.add(j.id);
      return false;
    }
    return j.posted || !ctx.expired?.(j.id) || openApplication(j);
  };
  const plan = route(s);
  if (plan) {
    const data = await load(
      plan,
      s,
      { ...ctx, expiredUrl: (url) => ctx.expired?.(listingId(url)) },
      read,
      plain,
    );
    if (typeof data === "string") return parse(s, data, plan.url, accept);
    if (!data.length && (plan.type === "Varbi" || plan.type === "ReachMee"))
      return [];
    if (
      !data.length &&
      ["Amazon Jobs", "SmartRecruiters", "Recruitee"].includes(plan.type)
    )
      return [];
    return normalize(s, data, plan.url, accept);
  }
  if (s.kind === "Platsbanken" && !ctx.scanPage) {
    const recent = new URL(s.endpoint);
    // Keep a user's narrower date range or explicit search terms intact.
    if (
      !recent.searchParams.has("published-after") &&
      !recent.searchParams.has("q") &&
      !recent.searchParams.has("published-before")
    ) {
      recent.searchParams.set("published-after", localDate(now - WINDOW));
      const current = await read(recent.href);
      const rows = parse(s, current.body, current.url, accept);
      const older = new URL(s.endpoint);
      older.searchParams.set(
        "published-before",
        localDate(now - WINDOW + 1000),
      );
      older.searchParams.set("q", openQuery);
      const extra = await read(older.href).catch(() => null);
      if (extra) rows.push(...parse(s, extra.body, extra.url, openApplication));
      return [...new Map(rows.map((j) => [j.id, j])).values()];
    }
  }
  const { body, url } = await read(s.endpoint);
  return parse(s, body, url, ctx.scanPage ? undefined : accept);
}
const openQuery =
  'spontanansökan | intresseanmälan | "öppen ansökan" | "öppen annons" | "open application" | "open apply" | "general application" | "unsolicited application" | "speculative application" | "talent pool" | "expression of interest" | "framtida möjligheter" | "kommande uppdrag" | "future opportunities" | "talent pipeline"';
function fromClipboard(s, html) {
  const rows = clipboardRows(s, html);
  if (!rows.length)
    throw Error(
      "No matching listing links in the clipboard. Copy a selection of job cards from this site or use Add source → Save a single job.",
    );
  return normalize(s, rows);
}
module.exports = {
  openQuery,
  source,
  parse,
  collect,
  safeUrl,
  lookupPublic: lookup,
  plain,
  download,
  route,
  normalize,
  fromClipboard,
};
