// Recording mode (?record): your reactions, with the film's time, become
// cues you can paste into a film's `moments` in films.ts, so the demo guests
// react where you did. Cues are kept in this browser, per film, until you
// clear them.
import type { Reaction } from "./room";

export type Cue = [number, Reaction];

/** Two of the same reaction this close together count as one cue. */
const MERGE_WITHIN = 2;

export class Recorder {
  private key: string;
  private cues: Cue[];
  private listeners = new Set<(cues: Cue[]) => void>();

  constructor(filmId: string) {
    this.key = `mystery:cues:${filmId}`;
    this.cues = this.load();
  }

  private load(): Cue[] {
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) ?? "[]");
      return Array.isArray(saved)
        ? saved.filter(
            (c): c is Cue =>
              Array.isArray(c) && Number.isFinite(c[0]) && typeof c[1] === "string",
          )
        : [];
    } catch {
      return [];
    }
  }

  private save() {
    localStorage.setItem(this.key, JSON.stringify(this.cues));
    for (const listener of this.listeners) listener(this.list());
  }

  list(): Cue[] {
    return [...this.cues];
  }

  add(t: number, reaction: Reaction) {
    const at = Math.round(t * 2) / 2;
    const dupe = this.cues.some(
      ([time, r]) => r === reaction && Math.abs(time - at) < MERGE_WITHIN,
    );
    if (dupe) return;
    this.cues.push([at, reaction]);
    this.cues.sort((a, b) => a[0] - b[0]);
    this.save();
  }

  clear() {
    this.cues = [];
    this.save();
  }

  subscribe(listener: (cues: Cue[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.list());
    return () => void this.listeners.delete(listener);
  }

  /** The cues as a `moments` entry for films.ts, six to a line. */
  toCode(): string {
    const items = this.cues.map(([t, r]) => `[${t}, ${JSON.stringify(r)}]`);
    const lines: string[] = [];
    for (let i = 0; i < items.length; i += 6) {
      lines.push(`      ${items.slice(i, i + 6).join(", ")},`);
    }
    return `    moments: [\n${lines.join("\n")}\n    ],\n`;
  }
}
