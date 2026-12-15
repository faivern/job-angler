import React, {
  useState,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  Map,
  Globe2,
  Plus,
  Minus,
  Crosshair,
  ChevronRight,
  ChevronLeft,
  Info,
  Search,
  X,
  Bookmark,
  MapPin,
  CalendarDays,
  GraduationCap,
  BriefcaseBusiness,
  ChevronDown,
  Layers,
} from "lucide-react";
import { Modal, api, useApp, shortTitle, ago } from "./ui";
import { Details, filters, SourceBadges } from "./feed";
import { locate } from "./geo/lookup.mjs";
import { summarize } from "./geo/locations.mjs";
import {
  initialView,
  camera,
  move,
  zoomAt,
  drawBase,
  clustersFor,
  drawPoints,
  color,
  cap,
} from "./geo/atlas.mjs";
import "./map.css";

const day = 86400000;
const theme = window.matchMedia("(prefers-color-scheme: dark)");
function watchTheme(listener) {
  theme.addEventListener("change", listener);
  return () => theme.removeEventListener("change", listener);
}
const blank = { q: "", mode: "", level: "", days: "", category: "" };
const names = (list) => list.map((x) => x.name).join(", ");
const format = ([x, y]) =>
  Math.abs(y).toFixed(2) +
  "°" +
  (y < 0 ? "S" : "N") +
  "  " +
  Math.abs(x).toFixed(2) +
  "°" +
  (x < 0 ? "W" : "E");
const point = (e, el) => {
  const rect = el.getBoundingClientRect();
  return [e.clientX - rect.left, e.clientY - rect.top];
};
function hit(groups, [x, y]) {
  return groups.find(
    (g) =>
      Math.hypot(g.x - x, g.y - y) < 15 ||
      (g.label &&
        x >= g.label[0] &&
        x <= g.label[0] + g.label[2] &&
        y >= g.label[1] &&
        y <= g.label[1] + g.label[3]),
  );
}

function Atlas({
  sweden,
  cities,
  view,
  setView,
  selected,
  select,
  info,
  dark,
}) {
  const base = useRef(),
    dots = useRef(),
    drag = useRef(null);
  const [[w, h], resize] = useState([0, 0]);
  const [mouse, track] = useState(null),
    [density, heat] = useState(true);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      resize([
        Math.round(entry.contentRect.width),
        Math.round(entry.contentRect.height),
      ]),
    );
    observer.observe(base.current.parentElement);
    return () => observer.disconnect();
  }, []);
  const p = useMemo(() => camera(w, h, view, sweden), [w, h, view, sweden]);
  const groups = useMemo(
    () => (w && h ? clustersFor(cities, p, view, w, h) : []),
    [cities, p, view, w, h],
  );
  const hover = mouse && hit(groups, mouse);
  useLayoutEffect(() => {
    if (w && h) drawBase(base.current, w, h, view, sweden, dark);
  }, [w, h, view, sweden, dark]);
  useLayoutEffect(() => {
    if (w && h)
      drawPoints(dots.current, w, h, groups, density, selected, hover, dark);
  }, [w, h, groups, density, selected, hover, dark]);
  const zoom = (factor, at) => {
    track(null);
    setView(zoomAt(p, view, sweden, factor, at));
  };
  const pan = (start, dx, dy) =>
    setView({
      ...start,
      center: move(start.center, dx, dy, p.scale(), sweden),
    });
  const reset = () => {
    track(null);
    setView(initialView(sweden));
  };
  const coords =
    mouse && Math.hypot(mouse[0] - w / 2, mouse[1] - h / 2) < p.scale()
      ? p.invert(mouse)
      : view.center;
  function pointerMove(e) {
    const xy = point(e, dots.current),
      d = drag.current;
    if (!d) return track(xy);
    const dx = xy[0] - d.x,
      dy = xy[1] - d.y;
    if (!d.moving && Math.hypot(dx, dy) < 4) return;
    d.moving = true;
    pan(d.view, dx, dy);
  }
  function onKey(e) {
    const offsets = {
      ArrowDown: [0, -55],
      ArrowUp: [0, 55],
      ArrowLeft: [55, 0],
      ArrowRight: [-55, 0],
    };
    if (offsets[e.key]) pan(view, ...offsets[e.key]);
    else if (e.key === "+" || e.key === "=") zoom(1.5);
    else if (e.key === "-") zoom(1 / 1.5);
    else if (e.key === "Home") reset();
    else return;
    e.preventDefault();
  }
  return (
    <div className="atlas">
      <div className="geoSurface">
        <canvas ref={base} aria-hidden="true" />
        <canvas
          ref={dots}
          tabIndex={0}
          role="img"
          aria-label="Job locations. Drag or use arrow keys to pan, plus and minus to zoom. Locations are also available in the list."
          style={{ cursor: hover ? "pointer" : undefined }}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const [x, y] = point(e, dots.current);
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x, y, view };
            track(null);
          }}
          onPointerMove={pointerMove}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            if (!d || d.moving) return;
            const g = hit(groups, point(e, dots.current));
            if (g) select(g.cities);
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerLeave={() => track(null)}
          onWheel={(e) => {
            if (!drag.current)
              zoom(
                Math.exp(-cap(e.deltaY, -180, 180) * 0.0025),
                point(e, dots.current),
              );
          }}
          onDoubleClick={(e) => {
            const at = point(e, dots.current);
            if (!hit(groups, at)) zoom(2, at);
          }}
        />
        <div className="geoLayers geoSeg">
          <button aria-pressed={density} onClick={() => heat(true)}>
            <Layers />
            Density
          </button>
          <button aria-pressed={!density} onClick={() => heat(false)}>
            <MapPin />
            Pins
          </button>
        </div>
        <div className="geoTools">
          <button title="Zoom in" onClick={() => zoom(1.6)}>
            <Plus />
          </button>
          <button
            title="Zoom out"
            disabled={view.zoom === 1}
            onClick={() => zoom(0.625)}
          >
            <Minus />
          </button>
          <button title="Reset view" onClick={reset}>
            <Crosshair />
          </button>
        </div>
        {hover && (
          <div
            className="geoTip"
            style={{
              left: cap(mouse[0] - 113, 10, w - 236),
              top: mouse[1] > 116 ? mouse[1] - 104 : mouse[1] + 22,
            }}
          >
            <strong>
              {hover.cities[0].name} · {hover.ids.size}{" "}
              {hover.ids.size === 1 ? "job" : "jobs"}
            </strong>
            <span>
              {hover.cities.length > 1
                ? "Includes " + names(hover.cities.slice(1))
                : hover.cities[0].country +
                  " · " +
                  format(hover.cities[0].coords)}
            </span>
          </div>
        )}
        {!cities.length && (
          <div className="geoNone">No mapped matches in this view</div>
        )}
        <div className="geoLegend">
          <span>Jobs</span>
          {[
            [1, "1–5"],
            [6, "6–29"],
            [30, "30+"],
          ].map(([n, label]) => (
            <span key={n}>
              <i style={{ background: color(n, dark) }} />
              {label}
            </span>
          ))}
        </div>
        <div className="geoCoords">
          {format(coords)} · {view.zoom.toFixed(1)}×
        </div>
      </div>
      <div className="geoFoot">
        <span>Drag to pan · Scroll to zoom · Select a marker</span>
        <button onClick={info} title="How locations are mapped">
          GeoNames · Natural Earth <Info />
        </button>
      </div>
    </div>
  );
}
function Choice({ icon: Icon, label, options, value, change }) {
  const title = options.find(([key]) => key === value)?.[1] || label;
  return (
    <label className={"geoChoice " + (value ? "filtered" : "")} title={title}>
      <Icon />
      <span>{title}</span>
      <ChevronDown />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">{label}</option>
        {options.map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
const choices = [
  [
    "mode",
    BriefcaseBusiness,
    "Work mode",
    ["On-site", "Hybrid", "Remote"].map((x) => [x, x]),
  ],
  [
    "level",
    GraduationCap,
    "Experience",
    [
      ["entry", "Entry level"],
      ["preferred", "Preferred"],
      ["required", "Required"],
      ["unknown", "Unknown"],
    ],
  ],
  [
    "days",
    CalendarDays,
    "Date posted",
    [
      ["1", "Last 24 hours"],
      ["7", "Last 7 days"],
      ["30", "Last 30 days"],
    ],
  ],
];
const normalize = (s) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
export default function JobMap() {
  const { data } = useApp();
  const dark = useSyncExternalStore(watchTheme, () => theme.matches);
  const [sweden, scope] = useState(true),
    [view, setView] = useState(() => initialView(true));
  const [f, filter] = useState(blank),
    [selected, choose] = useState([]),
    [query, search] = useState("");
  const [detail, open] = useState(""),
    [help, info] = useState(false);
  const minute = Math.floor(Date.now() / 60000);
  const matches = useMemo(
    () => data.jobs.filter((j) => j.matched && !j.hidden),
    [data.jobs],
  );
  const fields = useMemo(
    () =>
      [...new Set(matches.map((j) => j.category).filter(Boolean))]
        .sort()
        .map((x) => [x, x]),
    [matches],
  );
  const { cities, mapped, unplaced, outside } = useMemo(
    () =>
      summarize(
        matches.filter((j) => filters(j, f)),
        locate,
        sweden,
      ),
    [matches, f, sweden, minute],
  );
  const noCity = selected[0] === "unplaced";
  const area = cities.filter((c) => selected.includes(c.id));
  const listings = (
    noCity ? [...unplaced] : [...new Set(area.flatMap((x) => x.jobs))]
  ).sort((a, b) => (b.posted || b.found) - (a.posted || a.found));
  const job = detail && data.jobs.find((j) => j.id === detail && !j.hidden);
  const q = normalize(query.trim());
  const found = q
    ? cities.filter(
        (c) =>
          normalize(c.name + " " + c.country).includes(q) ||
          c.code.toLowerCase() === q ||
          locate(query.trim()).some((loc) => loc.id === c.id),
      )
    : cities;
  const clear = () => {
    choose([]);
    search("");
  };
  function changeScope(flag) {
    scope(flag);
    setView(initialView(flag));
    clear();
  }
  function select(group, focus = false) {
    choose(group.map((c) => c.id));
    if (focus) setView({ center: group[0].coords, zoom: sweden ? 4 : 12 });
  }
  const refresh = (next) => {
    filter(next);
    clear();
  };
  const active = Object.values(f).some(Boolean);
  return (
    <>
      <div className="geoDashboard">
        <div className="geoBar">
          <div className="geoSeg">
            <button aria-pressed={sweden} onClick={() => changeScope(true)}>
              <Map />
              Sweden
            </button>
            <button aria-pressed={!sweden} onClick={() => changeScope(false)}>
              <Globe2 />
              Globe
            </button>
          </div>
          <div className="spacer" />
          {active && (
            <button
              className="geoClear"
              onClick={() => refresh(blank)}
              title="Reset filters"
            >
              <X />
            </button>
          )}
          {[["category", Layers, "All fields", fields], ...choices].map(
            ([key, icon, label, options]) => (
              <Choice
                key={key}
                icon={icon}
                label={label}
                options={options}
                value={f[key]}
                change={(value) => refresh({ ...f, [key]: value })}
              />
            ),
          )}
        </div>
        <div className="geoLayout">
          <div className="geoLeft">
            <div className="geoStats">
              <div title="Distinct matching jobs with a city in this view">
                <b>{mapped.length}</b>Mapped jobs
              </div>
              <div>
                <b>{cities.length}</b>Locations
              </div>
              <div>
                <b>
                  {
                    mapped.filter(
                      (j) => j.posted && Date.now() - j.posted < day,
                    ).length
                  }
                </b>
                Posted in 24h
              </div>
              <button
                onClick={() => choose(["unplaced"])}
                aria-pressed={noCity}
                title="All countries · Listings with no recognized city"
              >
                <b>{unplaced.length}</b>No city <ChevronRight />
              </button>
            </div>
            <Atlas
              {...{ sweden, cities, view, setView, selected, select, dark }}
              info={() => info(true)}
            />
          </div>
          <div className="geoPanel">
            {!selected.length ? (
              <>
                <div className="geoHead">
                  <h3>Top locations</h3>
                  <span>
                    {cities.length} {cities.length === 1 ? "city" : "cities"}
                  </span>
                </div>
                <div className="geoSearch">
                  <Search />
                  <input
                    placeholder={
                      sweden ? "Find a city" : "Find a city or country"
                    }
                    aria-label="Find a location"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  {query && (
                    <button title="Clear search" onClick={() => search("")}>
                      <X />
                    </button>
                  )}
                </div>
                <div className="geoList" key={query}>
                  {found.map((c) => (
                    <button
                      key={c.id}
                      className="geoCity"
                      onClick={() => select([c], true)}
                    >
                      <span>
                        <strong>{c.name}</strong>
                        {!sweden && <em>{c.code}</em>}
                        <b>{c.jobs.length}</b>
                      </span>
                      <i>
                        <i
                          style={{
                            width:
                              (100 * c.jobs.length) / cities[0].jobs.length +
                              "%",
                            background: color(c.jobs.length, dark),
                          }}
                        />
                      </i>
                    </button>
                  ))}
                  {!found.length && (
                    <div className="geoHint">
                      {query
                        ? "No location matches your search."
                        : "No cities match these filters."}
                    </div>
                  )}
                </div>
                {sweden && outside.length > 0 && (
                  <button
                    className="geoMore"
                    onClick={() => changeScope(false)}
                  >
                    <Globe2 />
                    {outside.length} more on globe
                    <ChevronRight />
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="geoTitle">
                  <button className="geoBack" onClick={() => choose([])}>
                    <ChevronLeft />
                    All locations
                  </button>
                  <h3 title={names(area)}>
                    {noCity ? "No city" : area[0]?.name || "Location"}
                    {area.length > 1 ? " +" + (area.length - 1) : ""}
                  </h3>
                  <div>
                    {listings.length} {listings.length === 1 ? "job" : "jobs"} ·{" "}
                    {noCity
                      ? "All countries"
                      : area.length > 1
                        ? area.length + " cities"
                        : area[0]?.country}{" "}
                    · Newest first
                  </div>
                  {noCity ? (
                    <p>
                      These listings have no recognized city. Check each
                      description for location or remote eligibility.
                    </p>
                  ) : (
                    area.length > 0 && (
                      <>
                        {area.length > 1 && (
                          <p title={names(area)}>{names(area.slice(1))}</p>
                        )}
                        <button
                          className="geoFocus"
                          onClick={() =>
                            setView({
                              center: area[0].coords,
                              zoom: cap(
                                view.zoom * 3,
                                sweden ? 3 : 8,
                                sweden ? 100 : 180,
                              ),
                            })
                          }
                        >
                          <Crosshair />
                          Zoom to {area[0].name}
                        </button>
                      </>
                    )
                  )}
                </div>
                <div className="geoList" key={selected.join()}>
                  {listings.map((j) => (
                    <button
                      className="geoRole"
                      key={j.id}
                      onClick={() => open(j.id)}
                    >
                      <span>
                        {j.company}
                        {j.saved && <Bookmark fill="currentColor" />}
                      </span>
                      <strong>{shortTitle(j)}</strong>
                      <SourceBadges j={j} />
                      <span>
                        {[
                          area.length > 1 || noCity ? j.location : "",
                          j.mode,
                          j.experience.label,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      <span>
                        {j.posted ? ago(j.posted) : "Found " + ago(j.found)}
                      </span>
                    </button>
                  ))}
                  {!listings.length && (
                    <div className="geoHint">No matching jobs here.</div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      {job && (
        <Modal wide title="Job details" close={() => open("")}>
          <div className="mapJob">
            <Details key={job.id} j={job} />
          </div>
        </Modal>
      )}
      {help && (
        <Modal title="Reading the map" close={() => info(false)}>
          <p>
            Job Angler uses your matching and experience settings and excludes
            hidden listings. The counts cover Sweden or the whole globe, even
            when you zoom in. Date filters use the advertised posting date.
          </p>
          <p>
            Markers show approximate city centers. Nearby cities share a marker,
            and + indicates how many other cities it includes. Zoom in to
            separate them. A job advertised in several cities appears in each
            city but counts once per marker and once in the mapped total.
          </p>
          <p>
            Location names are matched offline and can be ambiguous. No city
            includes listings from any country without a recognized city. The
            map never requests your device location.
          </p>
          <p>
            Locations adapted from{" "}
            <button
              className="text"
              onClick={() => api("open", { url: "https://www.geonames.org/" })}
            >
              GeoNames
            </button>{" "}
            under{" "}
            <button
              className="text"
              onClick={() =>
                api("open", {
                  url: "https://creativecommons.org/licenses/by/4.0/",
                })
              }
            >
              CC BY 4.0
            </button>
            . Boundaries from Natural Earth via world-atlas.
          </p>
        </Modal>
      )}
    </>
  );
}
