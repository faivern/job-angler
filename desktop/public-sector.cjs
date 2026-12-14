const { municipalities, agencies } = require("./sweden.json");
const { watch } = require("./watch.cjs");
const { source } = require("./sources.cjs");
const key = (s) =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}0-9]/gu, "");
const names = {
  "Centrala studiestödsnämnden": "CSN",
  Polismyndigheten: "Polisen",
  "Myndigheten för civilt försvar": "MCF",
  "Totalförsvarets plikt- och prövningsverk": "Pliktverket",
  "Försvarets radioanstalt": "FRA",
  "Sveriges meteorologiska och hydrologiska institut": "SMHI",
};
const portals = {
  Kungsbacka: "kungsbacka",
  Göteborg: "goteborgsstad",
  Uddevalla: "uddevalla",
  Lund: "lund",
  Sundsvall: "sundsvall",
  Umeå: "umea",
  Västerås: "vasteras",
  Jönköping: "jonkoping",
  Helsingborg: "helsingborg",
  Solna: "solna",
  Trollhättan: "trollhattan",
  Haninge: "haninge",
  Hässleholm: "hassleholm",
  Södertälje: "sodertalje",
  Gotland: "regiongotland",
  Karlstad: "karlstad",
  Halmstad: "halmstad",
  Sollentuna: "sollentuna",
  Arbetsförmedlingen: "arbetsformedlingen",
  Skatteverket: "skatteverket",
  Konsumentverket: "konsumentverket",
  MCF: "mcf",
  Kriminalvården: "kriminalvarden",
  "E-hälsomyndigheten": "e-halsomyndigheten",
  Pensionsmyndigheten: "pensionsmyndigheten",
  Pliktverket: "pliktverket",
  Transportstyrelsen: "transportstyrelsen",
  "Kungliga tekniska högskolan": "kth",
  "Karolinska institutet": "ki",
  "Uppsala universitet": "uu",
  "Lunds universitet": "lu",
  "Stockholms universitet": "su",
  "Umeå universitet": "umu",
  "Karlstads universitet": "kau",
  Mittuniversitetet: "miun",
  "Högskolan väst": "hv",
  "Högskolan kristianstad": "hkr",
};
const hosts = new Map(
  Object.entries(portals).map(([name, h]) => [key(name), h]),
);
function directory() {
  const rows = municipalities.map(([code, place]) => {
    const gen = place === "Falun" ? "Falu" : place + "s";
    const aliases = [place, gen].flatMap((stem) => [
      stem + " kommun",
      stem + " stad",
    ]);
    if (place === "Gotland") aliases.push("Region Gotland");
    return {
      sector: "municipality",
      code,
      place,
      name: place + " · Kommun",
      aliases,
    };
  });
  for (const [org, agency] of agencies) {
    const name = names[agency] || agency;
    rows.push({
      sector: "agency",
      code: org,
      org,
      place: name,
      name,
      aliases: [agency, name],
    });
  }
  return rows;
}
// Merge by official identifier, known public endpoint or employer alias.
// Keep IDs, paused state and historical job links on upgrades.
function plan(existing) {
  const byCode = new Map(),
    byName = new Map(),
    byHost = new Map();
  for (const b of existing) {
    if (b.sector) byCode.set(b.code, b);
    for (const name of [b.name, ...(b.aliases || [])]) byName.set(key(name), b);
    if (b.kind === "Web feed") byHost.set(new URL(b.url).hostname, b);
  }
  const output = [];
  for (const info of directory()) {
    const host = hosts.get(key(info.place));
    const url = host
      ? "https://" + host + ".varbi.com/"
      : info.name === "CSN"
        ? "https://www.csn.se/om-csn/jobba-hos-oss/lediga-tjanster.html"
        : "";
    const old =
      byCode.get(info.code) ||
      (url && byHost.get(new URL(url).hostname)) ||
      info.aliases.map((x) => byName.get(key(x))).find(Boolean) ||
      (info.name === "Försvarsmakten" && byHost.get("www.forsvarsmakten.se"));
    if (old?.sector) continue;
    const label = old?.name || info.name;
    const aliases = [...new Set([...info.aliases, ...(old?.aliases || [])])];
    const board =
      (!old || old.kind === "Employer watch") && url
        ? source(url, label)
        : old ||
          watch(
            "https://arbetsformedlingen.se/platsbanken/annonser?q=" +
              encodeURIComponent(
                info.sector === "municipality" ? info.place + " kommun" : label,
              ),
            label,
            aliases,
          );
    output.push({
      ...board,
      id: old?.id || board.id,
      sector: info.sector,
      code: info.code,
      org: info.org,
      aliases,
      place: info.place,
    });
  }
  return output;
}
module.exports = { plan, directory };
