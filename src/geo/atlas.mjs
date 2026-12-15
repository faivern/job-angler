import {
  geoOrthographic,
  geoPath,
  geoGraticule,
  geoDistance,
  geoBounds,
} from "d3-geo";
import { feature } from "topojson-client";
import low from "world-atlas/countries-110m.json";
import high from "world-atlas/countries-50m.json";
import regionText from "./regions.geo?raw";
const regions = JSON.parse(regionText);
const coarse = feature(low, low.objects.countries).features;
const fine = feature(high, high.objects.countries).features;
// Cull individual islands and countries outside the visible spherical cap when zoomed.
const polygons = fine.flatMap(({ id, geometry }) => {
  const shapes =
    geometry.type === "MultiPolygon"
      ? geometry.coordinates.map((coordinates) => ({
          type: "Polygon",
          coordinates,
        }))
      : [geometry];
  return shapes.map((shape) => {
    const [[west, south], [east, north]] = geoBounds(shape);
    const span = (east - west + 360) % 360;
    return {
      shape,
      id,
      center: [west + span / 2, (north + south) / 2],
      radius: ((span + (north - south)) * Math.PI) / 360,
    };
  });
});
const sweep = geoGraticule().step([15, 15])(),
  grid = geoGraticule().step([2, 2])();
const rad = Math.PI / 180;
const sphere = { type: "Sphere" };
export const cap = (n, min, max) => Math.min(max, Math.max(min, n));
export const initialView = (sweden) => ({
  center: sweden ? [16.7, 62.2] : [13, 38],
  zoom: 1,
});
export function camera(width, height, view, sweden) {
  const scale =
    (sweden
      ? Math.min(height * 3.48, width * 5.2)
      : Math.min(width, height) * 0.417) * view.zoom;
  return geoOrthographic()
    .rotate([-view.center[0], -view.center[1]])
    .scale(scale)
    .translate([width / 2, height / 2])
    .precision(0.4)
    .clipExtent([
      [0, 0],
      [width, height],
    ]);
}
export function move(center, dx, dy, scale, sweden) {
  const y = cap(
    center[1] + dy / rad / scale,
    sweden ? 51 : -88,
    sweden ? 73 : 88,
  );
  let x =
    center[0] - dx / rad / scale / Math.max(0.15, Math.cos(center[1] * rad));
  x = sweden ? cap(x, 4, 32) : ((((x + 540) % 360) + 360) % 360) - 180;
  return [x, y];
}
export function zoomAt(proj, view, sweden, factor, point) {
  const zoom = cap(view.zoom * factor, 1, sweden ? 100 : 180);
  if (zoom === view.zoom) return view;
  const target =
    point &&
    Math.hypot(...point.map((v, i) => v - proj.translate()[i])) <
      proj.scale() &&
    proj.invert(point);
  const newView = { zoom, center: view.center };
  if (target) {
    const [w, h] = proj.translate().map((x) => 2 * x);
    for (let i = 0; i < 3; i++) {
      const p = camera(w, h, newView, sweden);
      const [x, y] = p(target);
      newView.center = move(
        newView.center,
        point[0] - x,
        point[1] - y,
        p.scale(),
        sweden,
      );
    }
  }
  return newView;
}
function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function ring(ctx, x, y, r, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
function visible(p, view, coords, w, h, pad = 0) {
  if (geoDistance(view.center, coords) > Math.PI / 2) return;
  const [x, y] = p(coords);
  if (x >= -pad && x <= w + pad && y >= -pad && y <= h + pad) return [x, y];
}
const labels = [
  ["N O R W A Y", 8.25, 61.05],
  ["F I N L A N D", 26.3, 63.4],
  ["S W E D E N", 15.0, 62.85],
  ["BALTIC SEA", 20.5, 56.6],
  ["GULF OF BOTHNIA", 20.65, 62.15],
  ["ESTONIA", 25.6, 58.7],
  ["DENMARK", 9.3, 55.8],
  ["LATVIA", 25.2, 56.85],
  ["POLAND", 18.7, 52.7],
];
export function setup(canvas, w, h) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const ctx = canvas.getContext("2d");
  if (
    canvas.width !== Math.round(w * dpr) ||
    canvas.height !== Math.round(h * dpr)
  ) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return ctx;
}
export function drawBase(canvas, w, h, view, sweden, dark) {
  const ctx = setup(canvas, w, h);
  const p = camera(w, h, view, sweden),
    path = geoPath(p, ctx);
  const draw = (shape, fill, stroke, size = 1) => {
    ctx.beginPath();
    path(shape);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = size;
      ctx.stroke();
    }
  };
  const background = ctx.createRadialGradient(
    w * 0.49,
    h * 0.46,
    0,
    w * 0.5,
    h * 0.5,
    Math.max(w, h) * 0.79,
  );
  background.addColorStop(0, dark ? "#24262a" : "#ffffff");
  background.addColorStop(1, dark ? "#030405" : "#dae6fa");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, w, h);
  if (!sweden) {
    ctx.fillStyle = dark ? "#d8dce268" : "#5777a844";
    for (let i = 1; i < 510; i++)
      ctx.fillRect(
        ((Math.sin(i * 1999) * 0.5 + 0.5) * w * 2.7) % w,
        ((Math.cos(i * 25) * 0.5 + 0.5) * h * 3.3) % h,
        i % 12 === 0 ? 1.5 : 0.8,
        0.8,
      );
    ctx.shadowBlur = 22;
    ctx.shadowColor = dark ? "#afc8e057" : "#4379b64d";
  }
  draw(sphere, dark ? "#0d0e10" : "#cfe4f8", dark ? "#8c9697" : "#86abc9", 1.3);
  ctx.shadowBlur = 0;
  const angle = Math.asin(Math.min(1, Math.hypot(w / 2, h / 2) / p.scale()));
  const countries = sweden || view.zoom >= 2.8 ? polygons : coarse;
  for (const c of countries) {
    if (
      c.shape &&
      geoDistance(view.center, c.center) > angle + c.radius + 0.002
    )
      continue;
    const home = c.id === "752" && sweden;
    draw(
      c.shape || c,
      home ? (dark ? "#34383a" : "#ffffff") : dark ? "#212326" : "#edf3fa",
      home ? (dark ? "#a1acac" : "#7995b5") : dark ? "#505357" : "#9db4cc",
      home ? 1.25 : 0.75,
    );
  }
  if (sweden || view.zoom > 4) {
    draw(regions.lines, null, dark ? "#7a8485a8" : "#88a4c7a8", 0.72);
    draw(
      regions.lakes,
      dark ? "#0d0e10" : "#cfe4f8",
      dark ? "#596063" : "#8baed0",
      0.7,
    );
  }
  draw(
    sweden || view.zoom > 6 ? grid : sweep,
    null,
    dark ? "#b3b8c023" : "#5777a824",
    0.7,
  );
  if (sweden) {
    ctx.font = "600 10px 'Inter Variable',sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [text, x, y] of labels) {
      const pt = visible(p, view, [x, y], w, h);
      if (!pt) continue;
      ctx.fillStyle = text.includes("S W")
        ? dark
          ? "#e8f2f993"
          : "#526a8f"
        : dark
          ? "#bec3ca70"
          : "#587499";
      ctx.fillText(text, ...pt);
    }
  }
  ctx.strokeStyle = dark ? "#b1bbc55a" : "#5777a85a";
  ctx.lineWidth = 0.85;
  for (let x = 14; x < w - 8; x += 25) {
    line(ctx, x, 0, x, 4);
    line(ctx, x, h, x, h - 4);
  }
  for (let y = 14; y < h - 8; y += 25) {
    line(ctx, 0, y, 4, y);
    line(ctx, w, y, w - 4, y);
  }
  return p;
}
export function clustersFor(cities, p, view, w, h) {
  const groups = [];
  for (const c of cities) {
    const point = visible(p, view, c.coords, w, h);
    if (!point) continue;
    const [x, y] = point;
    const existing = groups.find((g) => Math.hypot(g.x - x, g.y - y) < 24);
    if (existing) {
      existing.cities.push(c);
      for (const j of c.jobs) existing.ids.add(j.id);
    } else
      groups.push({ cities: [c], x, y, ids: new Set(c.jobs.map((j) => j.id)) });
  }
  return groups.sort((a, b) => b.ids.size - a.ids.size);
}
export function color(n, dark) {
  if (!dark) return n >= 30 ? "#bd530c" : n >= 6 ? "#753cd9" : "#175ad8";
  return n >= 30 ? "#ffb75a" : n >= 6 ? "#b8a0ff" : "#73caff";
}
export function drawPoints(
  canvas,
  w,
  h,
  groups,
  density,
  selected,
  hover,
  dark,
) {
  for (const g of groups) delete g.label;
  const ctx = setup(canvas, w, h);
  const active = (g) =>
    g.cities.some((c) => selected.includes(c.id)) || g === hover;
  ctx.save();
  if (dark) ctx.globalCompositeOperation = "lighter";
  for (const g of groups) {
    const n = g.ids.size;
    const r = density ? 12 + Math.log2(1 + n) * 7 : 10;
    const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, r);
    const ink = color(n, dark);
    grad.addColorStop(0, ink + (density ? "bd" : "70"));
    grad.addColorStop(0.4, ink + (density ? "41" : "28"));
    grad.addColorStop(1, ink + "00");
    ring(ctx, g.x, g.y, r, grad);
  }
  ctx.restore();
  ctx.lineWidth = 1.1;
  for (const g of groups.slice().reverse()) {
    const n = g.ids.size,
      ink = color(n, dark),
      r = density ? Math.min(14, 3 + Math.sqrt(n)) : 4.4;
    if (n >= 6 && density) ring(ctx, g.x, g.y, r + 6, null, ink + "88");
    if (active(g)) ring(ctx, g.x, g.y, r + 9, null, dark ? "#fff" : "#142f57");
    ring(ctx, g.x, g.y, r, dark ? "#0d0e10" : "#ffffff", ink);
    ring(ctx, g.x, g.y, r * 0.68, ink);
  }
  const blocks = [
    [0, 0, 180, 51],
    [w - 56, 0, 56, 128],
    ...groups.map((g) => [g.x - 10, g.y - 10, 20, 20]),
  ];
  ctx.textBaseline = "middle";
  ctx.font = "600 11px 'Inter Variable',sans-serif";
  let count = 0;
  for (const g of [...groups].sort(
    (a, b) => Number(active(b)) - Number(active(a)),
  )) {
    if (count >= 12 && !active(g)) break;
    const n = g.ids.size;
    const name =
      g.cities[0].name +
      (g.cities.length > 1 ? " +" + (g.cities.length - 1) : "");
    const len = Math.ceil(
      ctx.measureText(name).width + ctx.measureText(String(n)).width + 25,
    );
    const pad = n >= 30 ? 26 : 18;
    const pos = [
      [g.x + pad, g.y - 11],
      [g.x - len - pad, g.y - 11],
      [g.x + pad, g.y - 37],
      [g.x - len - pad, g.y - 37],
      [g.x + pad, g.y + 14],
      [g.x - len - pad, g.y + 14],
    ].find(
      ([x, y]) =>
        x >= 7 &&
        x + len < w - 7 &&
        y > 46 &&
        y < h - 63 &&
        !blocks.some(
          ([a, b, c, d]) =>
            x < a + c + 2 && x + len > a - 2 && y < b + d + 2 && y + 22 > b - 2,
        ),
    );
    if (!pos) continue;
    const [x, y] = pos;
    blocks.push([x, y, len, 22]);
    g.label = [x, y, len, 22];
    const ink = color(n, dark);
    ctx.strokeStyle = ink + "9f";
    line(ctx, g.x, g.y, x < g.x ? x + len : x, y + 11);
    ctx.beginPath();
    ctx.roundRect(x, y, len, 22, 5);
    ctx.fillStyle = active(g)
      ? dark
        ? "#32363a"
        : "#e5f0ff"
      : dark
        ? "#101113f0"
        : "#fffffff5";
    ctx.fill();
    ctx.strokeStyle = active(g)
      ? dark
        ? "#f4f6f7"
        : "#2356ac"
      : dark
        ? "#494e53"
        : "#aec2db";
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = dark ? "#f5f6f7" : "#142c4c";
    ctx.fillText(name, x + 7, y + 11.5);
    ctx.textAlign = "right";
    ctx.fillStyle = ink;
    ctx.fillText(String(n), x + len - 7, y + 11.5);
    count++;
  }
}
