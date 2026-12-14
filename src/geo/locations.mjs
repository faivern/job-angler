const clean = (value) => value.toLowerCase().trim().replace(/\s+/g, " ");
const ascii = (s) =>
  clean(s)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ø", "o")
    .replaceAll("ł", "l");
const aliases = {
  gothenburg: "göteborg",
  goteborg: "göteborg",
  "ö-vik": "örnsköldsvik",
  "o-vik": "örnsköldsvik",
  kiev: "kyiv",
  "new york": "new york city",
  nyc: "new york city",
  münchen: "munich",
  wien: "vienna",
  bucharest: "bucharest",
  bucurești: "bucharest",
  lisboa: "lisbon",
  praha: "prague",
  bangalore: "bengaluru",
  cologne: "köln",
  frankfurt: "frankfurt am main",
  copenhagen: "copenhagen",
  "san francisco bay area": "san francisco",
  "greater london": "london",
  "stockholms stad": "stockholm",
  "göteborgs stad": "göteborg",
};
const countryAliases = {
  sverige: "SE",
  "hela sverige": "SE",
  "sweden only": "SE",
  "us only": "US",
  uk: "GB",
  usa: "US",
  england: "GB",
  scotland: "GB",
  "united states of america": "US",
  deutschland: "DE",
  norge: "NO",
  danmark: "DK",
  suomi: "FI",
};
const ignored =
  /^(?:hybrid|office|onsite|on-site|remote|remote first|fully remote|home office|distans|distansarbete|global|worldwide|anywhere|emea|europa?|europe|nordics?|latam|apac|north america|us only|multiple locations|various locations|sweden|sverige|flera orter|med viss möjlighet till distansarbete)$/i;
function countryLookup(countries) {
  const codes = new Map(Object.entries(countryAliases));
  const sv = new Intl.DisplayNames("sv", { type: "region" });
  for (const [code, name] of Object.entries(countries)) {
    codes.set(ascii(name), code);
    codes.set(ascii(sv.of(code)), code);
  }
  return (t) =>
    codes.get(ascii(t)) || (/^[A-Z]{2}$/.test(t) && countries[t] ? t : "");
}
export function makeLocator({ countries, places }) {
  const names = new Map(),
    countryCode = countryLookup(countries);
  for (const [name, code, lon, lat, population, region] of places) {
    const city = {
      id: code + "-" + lon + "-" + lat,
      name,
      country: countries[code] || code,
      code,
      region,
      coords: [lon, lat],
      population,
    };
    for (const k of new Set([clean(name), ascii(name)])) {
      if (!names.has(k)) names.set(k, []);
      names.get(k).push(city);
    }
  }
  const cache = new Map();
  return function locate(value) {
    if (!value) return [];
    if (cache.has(value)) return cache.get(value);
    const result = new Map();
    for (const part of value.split(/[•;|/\n]|\s+(?:and|or|och|eller|&)\s+/i)) {
      const tokens = part
        .replace(/\((?:remote|hybrid|on.?site|distans)\)/gi, "")
        .split(/,|\s+[–—-]\s+|[()]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const country = tokens.map(countryCode).find(Boolean);
      for (const [index, token] of tokens.entries()) {
        if (ignored.test(token) || countryCode(token)) continue;
        let word = clean(
          token
            .replace(
              /^(?:remote|hybrid|onsite|on-site|distans)\s*[:–-]?\s+/i,
              "",
            )
            .replace(
              /\s+(?:kommun|stad|municipality|on-site|hybrid|remote|området)$/i,
              "",
            ),
        );
        if (
          /s\s+(kommun|stad)$/i.test(token) &&
          !names.get(word)?.some((c) => c.code === "SE")
        )
          word = word.slice(0, -1);
        if (
          /(?:\slän| county| region| province| area)$/.test(word) ||
          word.length < 2
        )
          continue;
        const key = Object.hasOwn(aliases, word) ? aliases[word] : word;
        const options = names.get(key) || names.get(ascii(key)) || [];
        const state = tokens[index + 1];
        const us =
          /^[A-Z]{2}$/.test(state || "") &&
          options.find((x) => x.code === "US" && x.region === state);
        let city = us || options.find((x) => x.code === country);
        if (!city && !country) {
          city =
            options.find((x) => x.code === "SE" && clean(x.name) === key) ||
            options[0];
          if (
            city &&
            options[1] &&
            city.code !== "SE" &&
            options[1].country !== city.country &&
            options[1].population > city.population * 0.65
          )
            city = null;
        }
        if (city) result.set(city.id, city);
      }
    }
    const rows = [...result.values()];
    if (cache.size > 24000) cache.clear();
    cache.set(value, rows);
    return rows;
  };
}
// A country can be known even when there is no city to pin on the map.
// Each listing belongs to at most one group. Sweden wins for mixed roles.
export function makeAreaLookup(countries, locate, municipalities) {
  const countryCode = countryLookup(countries);
  const local = new Set(municipalities.map(([, name]) => ascii(name)));
  const areas = new Map();
  function classify(value) {
    const direct = countryCode(value);
    if (direct) return direct === "SE" ? "sweden" : "abroad";
    const cities = locate(value);
    if (cities.some((c) => c.code === "SE")) return "sweden";
    let foreign = cities.length > 0;
    for (const part of value.split(/[•;|/\n]/)) {
      const tokens = part
        .split(/,|\s+[–—-]\s+|[()]/)
        .map((s) =>
          s
            .trim()
            .replace(/^(?:remote|hybrid|distans|on-site)\s*[:–-]?\s+/i, "")
            .replace(/\s+(?:remote|hybrid|distans|on-site)$/i, ""),
        )
        .filter(Boolean);
      const codes = tokens.flatMap((t) =>
        countryCode(t)
          ? [countryCode(t)]
          : t
              .split(/\s+(?:and|or|och|eller|&)\s+/i)
              .map(countryCode)
              .filter(Boolean),
      );
      if (codes.includes("SE")) return "sweden";
      if (codes.length) foreign = true;
      else if (
        tokens.some(
          (t) =>
            local.has(
              ascii(t.replace(/\s+(?:kommun|stad|municipality)$/i, "")),
            ) || /\slän$/i.test(t),
        )
      )
        return "sweden";
    }
    return foreign ? "abroad" : "";
  }
  return function area(job) {
    const label =
      job.location?.trim() ||
      job.locationHint ||
      job.title?.match(/\(([^()]{3,})\)\s*$/)?.[1] ||
      job.title?.match(/(\p{L}+)\s+Enligt överenskommelse/iu)?.[1] ||
      "";
    if (!label) return "";
    if (!areas.has(label)) {
      if (areas.size > 24000) areas.clear();
      areas.set(label, classify(label));
    }
    return areas.get(label);
  };
}
export function summarize(jobs, locate, sweden) {
  const cities = new Map(),
    unplaced = [],
    mapped = [],
    outside = [];
  for (const j of jobs) {
    const found = locate(j.location);
    if (!found.length) {
      unplaced.push(j);
      continue;
    }
    const inView = found.filter((c) => !sweden || c.code === "SE");
    if (!inView.length) {
      outside.push(j);
      continue;
    }
    mapped.push(j);
    for (const city of inView) {
      if (!cities.has(city.id)) cities.set(city.id, { ...city, jobs: [] });
      cities.get(city.id).jobs.push(j);
    }
  }
  return {
    mapped,
    unplaced,
    outside,
    cities: [...cities.values()].sort(
      (a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name),
    ),
  };
}
