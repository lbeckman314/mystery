// Who's in the audience. Everyone is a shape: the three regulars who riff
// on the film, and you. (In a watch party, each guest gets a shape too.)
// A member's shape morphs to its `talk` shape and back while it speaks.
import { SPEAKERS, type Speaker } from "./films";
import type { ShapeName } from "./shapes";

export type SeatId = Speaker | "you";

export type Member = {
  id: SeatId;
  name: string;
  blurb: string;
  shape: ShapeName;
  talk: ShapeName;
  /** Which seat colour (1–4) from theme.css. */
  seat: 1 | 2 | 3 | 4;
};

/** Shapes you can pick for yourself, in the order clicking cycles them. */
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

const TALK: Partial<Record<ShapeName, ShapeName>> = {
  heart: "puffy",
  clover4: "clover8",
  clover8: "flower",
  cookie6: "cookie12",
  puffy: "cookie9",
  pixelCircle: "circle",
  boom: "burst",
  triangle: "pentagon",
  pentagon: "cookie6",
};

const YOUR_SHAPE_KEY = "mystery:shape";

export function yourShape(): ShapeName {
  const saved = localStorage.getItem(YOUR_SHAPE_KEY) as ShapeName | null;
  if (saved && YOUR_SHAPES.includes(saved)) return saved;
  const pick = YOUR_SHAPES[Math.floor(Math.random() * YOUR_SHAPES.length)];
  localStorage.setItem(YOUR_SHAPE_KEY, pick);
  return pick;
}

/** Move you on to the next shape, and remember it. */
export function nextYourShape(current: ShapeName): ShapeName {
  const i = YOUR_SHAPES.indexOf(current);
  const next = YOUR_SHAPES[(i + 1) % YOUR_SHAPES.length];
  localStorage.setItem(YOUR_SHAPE_KEY, next);
  return next;
}

export const talkShape = (shape: ShapeName): ShapeName =>
  TALK[shape] ?? "softBurst";

export function audience(): Member[] {
  const you = yourShape();
  return [
    { id: "ada", ...SPEAKERS.ada, shape: "sunny", talk: "verySunny", seat: 2 },
    { id: "mort", ...SPEAKERS.mort, shape: "square", talk: "cookie4", seat: 3 },
    { id: "pip", ...SPEAKERS.pip, shape: "cookie12", talk: "flower", seat: 4 },
    {
      id: "you",
      name: "You",
      blurb: "That's you. Click your shape to change it.",
      shape: you,
      talk: talkShape(you),
      seat: 1,
    },
  ];
}
