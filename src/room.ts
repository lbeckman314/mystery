// Who's in the room, and their reactions.
//
// A Room is everything the page knows about the other guests, and all it
// tells them about you: a shape, a colour, and emoji reactions. Nothing else
// (no names, no text, no cursor) goes in or out, so the other guests can
// only ever see shapes.
//
// LocalRoom is the solo version: three demo guests who react at the film's
// scripted moments (if it has any), now and then in the film's mood, and
// sometimes join in when you react. A watch party
// swaps in a Room backed by the server, for example with each guest's
// { shape, colour } in Yjs awareness and reactions as broadcast messages.
import { colourFor, yourShape } from "./audience";
import type { Film } from "./films";
import type { ShapeName } from "./shapes";

export const REACTIONS = ["😂", "😱", "🧟", "❤️", "👏", "🍿"] as const;
export type Reaction = (typeof REACTIONS)[number];

export type Guest = {
  /** Random per visit; never shown, and never tied to a person. */
  id: string;
  shape: ShapeName;
  /** Which shape colour (1–6) from theme.css. */
  colour: number;
  me: boolean;
};

export interface Room {
  readonly me: Guest;
  /** Everyone in the room, you included. */
  guests(): Guest[];
  /** Called now, and whenever someone arrives, leaves or changes shape. */
  onGuests(listener: (guests: Guest[]) => void): () => void;
  setShape(shape: ShapeName): void;
  react(reaction: Reaction): void;
  /** Every reaction, yours included, as it should be shown. */
  onReaction(listener: (guestId: string, reaction: Reaction) => void): () => void;
  close(): void;
}

const newId = () => Math.random().toString(36).slice(2, 10);

const DEMO: Pick<Guest, "shape" | "colour">[] = [
  { shape: "sunny", colour: 1 },
  { shape: "square", colour: 4 },
  { shape: "cookie12", colour: 2 },
];

export class LocalRoom implements Room {
  readonly me: Guest;
  private others: Guest[];
  private guestListeners = new Set<(guests: Guest[]) => void>();
  private reactionListeners = new Set<(id: string, r: Reaction) => void>();
  private timers = new Set<number>();
  private interval: number;
  private last = -1;
  private quiet: boolean;

  constructor(
    film: Film,
    /** Where the film is, so the demo guests react on cue. */
    clock: () => { t: number; playing: boolean },
    /** Quiet guests never react (recording mode: only your cues count). */
    { quiet = false }: { quiet?: boolean } = {},
  ) {
    this.quiet = quiet;
    const shape = yourShape();
    this.me = { id: newId(), shape, colour: colourFor(shape), me: true };
    this.others = DEMO.map((g) => ({ ...g, id: newId(), me: false }));
    this.interval = window.setInterval(() => {
      const { t, playing } = clock();
      // Only moments passed in ordinary playback, not ones skipped by a seek.
      if (!quiet && playing && t > this.last && t - this.last < 1.5) {
        for (const [at, reaction] of film.moments ?? []) {
          if (at > this.last && at <= t) this.burst(reaction);
        }
        // Between cues, someone reacts every so often: about every 20
        // seconds with no script, every minute or so with one.
        const every = film.moments ? 60 : 20;
        if (Math.random() < 0.2 / every) {
          const reaction = film.mood[Math.floor(Math.random() * film.mood.length)];
          if (film.moments) this.single(reaction);
          else this.burst(reaction);
        }
      }
      this.last = t;
    }, 200);
  }

  guests() {
    return [...this.others, this.me];
  }

  onGuests(listener: (guests: Guest[]) => void) {
    this.guestListeners.add(listener);
    listener(this.guests());
    return () => void this.guestListeners.delete(listener);
  }

  setShape(shape: ShapeName) {
    this.me.shape = shape;
    this.me.colour = colourFor(shape);
    for (const listener of this.guestListeners) listener(this.guests());
  }

  react(reaction: Reaction) {
    this.emit(this.me.id, reaction);
    // Laughter is catching.
    if (this.quiet) return;
    for (const guest of this.others) {
      if (Math.random() < 0.3) {
        this.later(300 + Math.random() * 900, () => this.emit(guest.id, reaction));
      }
    }
  }

  onReaction(listener: (id: string, reaction: Reaction) => void) {
    this.reactionListeners.add(listener);
    return () => void this.reactionListeners.delete(listener);
  }

  close() {
    window.clearInterval(this.interval);
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.guestListeners.clear();
    this.reactionListeners.clear();
  }

  /** Most of the demo guests react, a few times each, not quite together. */
  private burst(reaction: Reaction) {
    for (const guest of this.others) {
      if (Math.random() > 0.75) continue;
      const times = 1 + Math.floor(Math.random() * 3);
      const start = Math.random() * 900;
      for (let k = 0; k < times; k++) {
        this.later(start + k * (180 + Math.random() * 200), () =>
          this.emit(guest.id, reaction),
        );
      }
    }
  }

  private single(reaction: Reaction) {
    const guest = this.others[Math.floor(Math.random() * this.others.length)];
    this.emit(guest.id, reaction);
  }

  private emit(id: string, reaction: Reaction) {
    for (const listener of this.reactionListeners) listener(id, reaction);
  }

  private later(ms: number, run: () => void) {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }
}
