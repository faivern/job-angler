const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
let locate, summarize, area, countries;
const { municipalities } = require("../desktop/sweden.json");
test.before(async () => {
  const mod = await import("../src/geo/locations.mjs");
  const geo = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "../src/geo/places.geo"), "utf8"),
  );
  countries = geo.countries;
  locate = mod.makeLocator(geo);
  area = mod.makeAreaLookup(countries, locate, municipalities);
  summarize = mod.summarize;
});

test("Feed recognizes all Swedish municipalities and every country in the atlas", () => {
  for (const [, location] of municipalities)
    assert.equal(area({ location }), "sweden", location);
  for (const [code, location] of Object.entries(countries))
    assert.equal(
      area({ location }),
      code === "SE" ? "sweden" : "abroad",
      location,
    );
});
test("Country filtering separates Swedish, foreign and unplaced roles", () => {
  for (const location of [
    "Gothenburg",
    "Sweden",
    "Sverige",
    "SE",
    "Umeå kommun",
    "Västra Götalands län",
    "Remote - Sweden",
    "Sverige, Baltikum",
    "Stockholm / London",
    "Oslo, Norway • Malmö, Sweden",
  ])
    assert.equal(area({ location }), "sweden", location);
  for (const location of [
    "Oslo",
    "Remote (Germany)",
    "GB",
    "Storbritannien",
    "Norge",
    "Boston, United States",
    "Zürich, Switzerland",
    "London / Berlin",
    "Stockholm, France",
  ])
    assert.equal(area({ location }), "abroad", location);
  for (const location of [
    "",
    "Remote",
    "Distans",
    "EMEA",
    "Europe",
    "Worldwide",
    "Unknown City",
  ])
    assert.equal(area({ location }), "", location);
  assert.equal(area({ title: "Developer (Stockholm, Sweden)" }), "sweden");
  assert.equal(area({ locationHint: "Göteborg" }), "sweden");
});
test("Platsbanken respects the workplace country and leaves missing data unplaced", () => {
  const { parse, source } = require("../desktop/sources.cjs");
  const hits = [
    { country: "Norge", city: "Oslo" },
    { country: "Sverige", municipality: "Umeå" },
    null,
  ].map((workplace_address, i) => ({
    workplace_address,
    headline: "Developer",
    webpage_url: "https://example.org/" + i,
  }));
  const jobs = parse(
    source("arbetsformedlingen.se/platsbanken"),
    JSON.stringify({ hits }),
  );
  assert.deepEqual(jobs.map(area), ["abroad", "sweden", ""]);
});

test("Swedish municipality forms, accents and alternate spellings map once", () => {
  for (const [text, expected] of [
    ["Gothenburg / Göteborg / Goteborg", "Göteborg"],
    ["Göteborgs stad", "Göteborg"],
    ["Stockholms kommun", "Stockholm"],
    ["Västerås kommun", "Västerås"],
    ["Borås kommun", "Borås"],
    ["Malmö stad", "Malmö"],
    ["Umeå (Hybrid)", "Umeå"],
    ["Remote - Lund, Sweden", "Lund"],
  ])
    assert.deepEqual(
      locate(text).map((c) => c.name),
      [expected],
      text,
    );
});

test("Country and US state qualifiers disambiguate locations", () => {
  for (const [label, country] of [
    ["London, United Kingdom", "GB"],
    ["Riga, Latvia", "LV"],
    ["Draper, UT", "US"],
    ["Paris, France", "FR"],
  ]) {
    assert.deepEqual(
      locate(label).map((x) => x.code),
      [country],
      label,
    );
  }
  assert.deepEqual(
    locate("San Francisco, CA • New York, NY").map((x) => x.name),
    ["San Francisco", "New York City"],
  );
  assert.deepEqual(locate("Stockholm, France"), []);
});

test("Multi-city roles count once in each applicable scope and remain distinct from unplaced roles", () => {
  const jobs = [
    "Stockholm, Gothenburg / London",
    "Stockholm",
    "United Kingdom",
    "Tokyo",
    "EMEA",
    "",
    "Remote",
    "Sverige",
    "Stockholms län",
  ].map((location, id) => ({ location, id }));
  const se = summarize(jobs, locate, true);
  assert.deepEqual(
    se.mapped.map((j) => j.id),
    [0, 1],
  );
  assert.deepEqual(
    se.outside.map((j) => j.id),
    [3],
  );
  assert.deepEqual(
    se.cities.map((c) => [c.name, c.jobs.length]),
    [
      ["Stockholm", 2],
      ["Göteborg", 1],
    ],
  );
  const world = summarize(jobs, locate, false);
  assert.equal(world.cities.length, 4);
  assert.equal(world.outside.length, 0);
  assert.equal(world.mapped.length, 3);
  assert.deepEqual(world.unplaced, se.unplaced);
  assert.equal(world.unplaced.length, 6);
});
