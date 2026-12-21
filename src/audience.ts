// Your shape. Everyone in the audience is just a shape and a colour: no
// names, no initials. Yours is picked at random the first time you come, and
// kept in this browser unless you ask for a new one every visit.
import type { ShapeName } from "./shapes";

/** Shapes you can be, in the order clicking your seat cycles them. */
export const YOUR_SHAPES: ShapeName[] = [
  "heart",
  "clover4",
  "ghost",
  "pentagon",
  "arch",
  "slanted",
  "diamond",
  "cookie6",
  "puffy",
  "triangle",
  "clover8",
  "oval",
  "pill",
  "fan",
  "pixelCircle",
  "boom",
];

/** What a shape morphs into for a moment when it reacts. */
const POP: Partial<Record<ShapeName, ShapeName>> = {
  heart: "puffy",
  clover4: "clover8",
  clover8: "flower",
  cookie6: "cookie12",
  cookie12: "flower",
  puffy: "cookie9",
  pixelCircle: "circle",
  boom: "burst",
  triangle: "pentagon",
  pentagon: "cookie6",
  sunny: "verySunny",
  square: "cookie4",
};
export const popShape = (shape: ShapeName): ShapeName =>
  POP[shape] ?? "softBurst";

/** How many shape colours theme.css defines (--seat-1 … --seat-6). */
export const COLOURS = 6;
/** Your colour follows your shape, so the two change together. */
export const colourFor = (shape: ShapeName) =>
  (Math.max(0, YOUR_SHAPES.indexOf(shape)) % COLOURS) + 1;

const SHAPE_KEY = "mystery:shape";
const FRESH_KEY = "mystery:fresh-shape";

export const freshEachVisit = () => localStorage.getItem(FRESH_KEY) === "true";

/** Choose between a new shape every visit and keeping the one you have. */
export function setFreshEachVisit(on: boolean, current: ShapeName) {
  if (on) {
    localStorage.setItem(FRESH_KEY, "true");
    localStorage.removeItem(SHAPE_KEY);
  } else {
    localStorage.removeItem(FRESH_KEY);
    localStorage.setItem(SHAPE_KEY, current);
  }
}

const random = () =>
  YOUR_SHAPES[Math.floor(Math.random() * YOUR_SHAPES.length)];

export function yourShape(): ShapeName {
  if (freshEachVisit()) return random();
  const saved = localStorage.getItem(SHAPE_KEY) as ShapeName | null;
  if (saved && YOUR_SHAPES.includes(saved)) return saved;
  const shape = random();
  localStorage.setItem(SHAPE_KEY, shape);
  return shape;
}

/** The shape after `current`, remembered unless you're fresh every visit. */
export function nextYourShape(current: ShapeName): ShapeName {
  const i = YOUR_SHAPES.indexOf(current);
  const next = YOUR_SHAPES[(i + 1) % YOUR_SHAPES.length];
  if (!freshEachVisit()) localStorage.setItem(SHAPE_KEY, next);
  return next;
}
