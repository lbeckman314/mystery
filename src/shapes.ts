// Material 3 Expressive-style shapes, and morphing between them.
//
// Every shape is sampled the same way: the distance from its centre to its
// edge, at SAMPLES evenly spaced angles. Two shapes sampled alike can be
// morphed by moving each point toward its partner, which is all the M3
// shape morph needs here. A shape is defined either by that distance
// directly (`polar`) or by a test for whether a point is inside it
// (`inside`), which is searched along each ray.

const SAMPLES = 144;
const TAU = Math.PI * 2;

type Point = [number, number];
export type Outline = Point[];

type ShapeDef = {
  /** Distance from the centre to the edge at angle θ (y up). */
  polar?: (theta: number) => number;
  /** Whether (x, y), in roughly [-1, 1] with y up, is inside. */
  inside?: (x: number, y: number) => boolean;
  /** Round off corners by averaging this many neighbouring samples. */
  smooth?: number;
};

// A wave that's 1 at each of n peaks and 0 between them; `k` sharpens it.
const peaks = (theta: number, n: number, k = 1) =>
  ((1 + Math.cos(n * theta)) / 2) ** k;

// Distance to the edge of a regular n-gon with a vertex pointing up.
const polygon = (n: number) => (theta: number) => {
  const sector = TAU / n;
  const a = (((theta - Math.PI / 2) % sector) + sector) % sector;
  return Math.cos(Math.PI / n) / Math.cos(a - Math.PI / n);
};

const superellipse = (n: number, x: number, y: number) =>
  Math.abs(x) ** n + Math.abs(y) ** n;

const DEFS = {
  circle: { polar: () => 1 },
  square: {
    polar: (t) =>
      (Math.abs(Math.cos(t)) ** 5 + Math.abs(Math.sin(t)) ** 5) ** (-1 / 5),
  },
  slanted: {
    inside: (x, y) => superellipse(5, (x - 0.22 * y) / 0.85, y / 0.92) <= 1,
  },
  arch: {
    inside: (x, y) =>
      y > 0 ? x * x + y * y <= 0.85 : superellipse(6, x / 0.92, y / 0.95) <= 1,
    smooth: 3,
  },
  semicircle: {
    inside: (x, y) => y >= -0.4 && x * x + (y + 0.4) ** 2 <= 1.2,
    smooth: 1,
  },
  oval: {
    inside: (x, y) => {
      const u = (x + y) / Math.SQRT2;
      const v = (x - y) / Math.SQRT2;
      return u * u + (v / 0.62) ** 2 <= 1;
    },
  },
  pill: {
    inside: (x, y) =>
      Math.abs(y) <= 0.5 &&
      (Math.abs(x) <= 0.5 || (Math.abs(x) - 0.5) ** 2 + y * y <= 0.25),
  },
  triangle: { polar: polygon(3), smooth: 9 },
  pentagon: { polar: polygon(5), smooth: 7 },
  diamond: {
    inside: (x, y) => superellipse(1.25, x / 0.82, y) <= 1,
    smooth: 5,
  },
  fan: {
    inside: (x, y) => (x + 1) ** 2 + (y + 1) ** 2 <= 4 && x >= -1 && y >= -1,
    smooth: 6,
  },
  heart: {
    inside: (x, y) => {
      const u = x * 1.25;
      const v = y * 1.25 + 0.15;
      return (u * u + v * v - 1) ** 3 - u * u * v ** 3 <= 0;
    },
    smooth: 3,
  },
  ghost: {
    inside: (x, y) =>
      y > 0
        ? x * x + y * y <= 0.9
        : Math.abs(x) <= 0.95 && y >= -0.95 + 0.1 * Math.cos(3 * Math.PI * x),
    smooth: 3,
  },
  cookie4: { polar: (t) => 1 + 0.1 * Math.cos(4 * t) },
  cookie6: { polar: (t) => 1 + 0.07 * Math.cos(6 * t) },
  cookie9: { polar: (t) => 1 + 0.055 * Math.cos(9 * t) },
  cookie12: { polar: (t) => 1 + 0.045 * Math.cos(12 * t) },
  clover4: {
    polar: (t) => 0.7 + 0.3 * Math.abs(Math.cos(2 * t)) ** 0.7,
    smooth: 3,
  },
  clover8: {
    polar: (t) => 0.8 + 0.2 * Math.abs(Math.cos(4 * t)) ** 0.7,
    smooth: 2,
  },
  puffy: {
    polar: (t) => 1 + 0.08 * Math.cos(5 * t) + 0.03 * Math.cos(10 * t),
  },
  sunny: { polar: (t) => 0.84 + 0.16 * peaks(t, 8), smooth: 2 },
  verySunny: { polar: (t) => 0.72 + 0.28 * peaks(t, 8, 1.4), smooth: 3 },
  softBurst: { polar: (t) => 0.74 + 0.26 * peaks(t, 10, 1.6), smooth: 2 },
  burst: { polar: (t) => 0.62 + 0.38 * peaks(t, 12, 3) },
  boom: { polar: (t) => 0.5 + 0.5 * peaks(t, 16, 6) },
  flower: { polar: (t) => 0.6 + 0.4 * peaks(t, 16, 0.5), smooth: 1 },
  pixelCircle: {
    inside: (x, y) => {
      const q = (v: number) => (Math.floor(v * 5) + 0.5) / 5;
      return q(x) ** 2 + q(y) ** 2 <= 0.95;
    },
  },
} satisfies Record<string, ShapeDef>;

export type ShapeName = keyof typeof DEFS;
export const SHAPE_NAMES = Object.keys(DEFS) as ShapeName[];

// Find where a ray leaves the shape, by bisection (shapes are star-shaped
// about the origin, so each ray crosses the edge once).
function edgeAlong(inside: (x: number, y: number) => boolean, theta: number) {
  const dx = Math.cos(theta);
  const dy = Math.sin(theta);
  let lo = 0;
  let hi = 2;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inside(mid * dx, mid * dy)) lo = mid;
    else hi = mid;
  }
  return lo;
}

const cache = new Map<ShapeName, Outline>();

/** The shape's outline: SAMPLES points, centred and fitted to [-1, 1]. */
export function outline(name: ShapeName): Outline {
  const hit = cache.get(name);
  if (hit) return hit;
  const def: ShapeDef = DEFS[name];
  let radii = Array.from({ length: SAMPLES }, (_, i) => {
    const theta = (i / SAMPLES) * TAU;
    return def.polar ? def.polar(theta) : edgeAlong(def.inside!, theta);
  });
  if (def.smooth) {
    const w = def.smooth;
    radii = radii.map((_, i) => {
      let sum = 0;
      for (let j = -w; j <= w; j++) sum += radii[(i + j + SAMPLES) % SAMPLES];
      return sum / (2 * w + 1);
    });
  }
  // Points with y down (SVG), then centred on their bounding box and
  // scaled so the larger side spans [-1, 1].
  const points: Outline = radii.map((r, i) => {
    const theta = (i / SAMPLES) * TAU;
    return [r * Math.cos(theta), -r * Math.sin(theta)];
  });
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = 2 / Math.max(maxX - minX, maxY - minY);
  const fitted: Outline = points.map(([x, y]) => [
    (x - cx) * scale,
    (y - cy) * scale,
  ]);
  cache.set(name, fitted);
  return fitted;
}

/** Blend two outlines: t = 0 is `a`, 1 is `b`. */
export function mix(a: Outline, b: Outline, t: number): Outline {
  return a.map(([x, y], i) => [x + (b[i][0] - x) * t, y + (b[i][1] - y) * t]);
}

/**
 * An SVG path for an outline, in a 0–100 box. The curve runs through the
 * midpoints between samples, with each sample as a control point, so it's
 * smooth wherever the shape is.
 */
export function toPath(points: Outline): string {
  const p = (v: number) => (50 + v * 50).toFixed(2);
  const mid = (i: number): Point => {
    const a = points[i % points.length];
    const b = points[(i + 1) % points.length];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const start = mid(0);
  let d = `M${p(start[0])} ${p(start[1])}`;
  for (let i = 1; i <= points.length; i++) {
    const [cx, cy] = points[i % points.length];
    const [mx, my] = mid(i);
    d += `Q${p(cx)} ${p(cy)} ${p(mx)} ${p(my)}`;
  }
  return d + "Z";
}

const easeOutBack = (t: number) => {
  const c = 1.4;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

/**
 * A shape drawn into an SVG <path> that can morph to another shape.
 * Morphs overshoot a little and settle, like M3's spring motion.
 */
export class ShapeView {
  readonly path: SVGPathElement;
  private current: Outline;
  private from: Outline;
  private to: Outline;
  private started = 0;
  private duration = 0;
  private frame = 0;
  name: ShapeName;

  constructor(path: SVGPathElement, name: ShapeName) {
    this.path = path;
    this.name = name;
    this.current = this.from = this.to = outline(name);
    path.setAttribute("d", toPath(this.current));
  }

  morphTo(name: ShapeName, duration = 450) {
    this.name = name;
    this.from = this.current;
    this.to = outline(name);
    this.started = performance.now();
    this.duration = duration;
    if (
      duration <= 0 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      this.set(this.to);
      return;
    }
    cancelAnimationFrame(this.frame);
    const step = (now: number) => {
      const t = Math.min(1, (now - this.started) / this.duration);
      this.set(mix(this.from, this.to, easeOutBack(t)));
      if (t < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  private set(points: Outline) {
    this.current = points;
    this.path.setAttribute("d", toPath(points));
  }

  stop() {
    cancelAnimationFrame(this.frame);
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** A new <svg> holding one shape, for use as an avatar or icon. */
export function shapeSvg(name: ShapeName, className = ""): {
  svg: SVGSVGElement;
  view: ShapeView;
} {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  const path = document.createElementNS(SVG_NS, "path");
  svg.append(path);
  return { svg, view: new ShapeView(path, name) };
}
