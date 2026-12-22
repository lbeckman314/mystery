// Watch parties: a shared Session and a shared Room over Yjs.
//
// Everyone in a party connects to the same Yjs document through a
// y-websocket provider (any y-websocket-compatible server works, PartyKit's
// y-partykit included). The document holds only two small things:
//
//   room.film      which film the party is watching
//   room.playback  the playback reference point (see playback.ts)
//
// Guests and reactions never touch the document. They travel in Yjs
// awareness, which is ephemeral: each guest's awareness state is just
// { shape, colour, reaction }, it is never stored, and it vanishes when the
// guest leaves. So a party knows nothing about anyone but their shape.
import { Awareness } from "y-protocols/awareness";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";

import { COLOURS, colourFor, yourShape } from "./audience";
import type { Command, PlaybackState, Session } from "./playback";
import { REACTIONS, type Guest, type Reaction, type Room } from "./room";
import { SHAPE_NAMES, type ShapeName } from "./shapes";

export { PARTY_URL } from "./party-link";

export class Party {
  readonly doc = new Y.Doc();
  readonly provider: WebsocketProvider;
  readonly map: Y.Map<unknown>;

  constructor(url: string, room: string) {
    this.provider = new WebsocketProvider(url, `mystery-${room}`, this.doc);
    this.map = this.doc.getMap("room");
  }

  get awareness(): Awareness {
    return this.provider.awareness;
  }

  /** Resolves once the document has synced with the server. */
  synced(): Promise<void> {
    if (this.provider.synced) return Promise.resolve();
    return new Promise((resolve) => {
      const done = (synced: boolean) => {
        if (!synced) return;
        this.provider.off("sync", done);
        resolve();
      };
      this.provider.on("sync", done);
    });
  }

  close() {
    this.provider.destroy();
    this.doc.destroy();
  }
}

// ---------- shared playback ----------

const isState = (value: unknown): value is PlaybackState => {
  const s = value as PlaybackState;
  return (
    !!s &&
    typeof s.playing === "boolean" &&
    Number.isFinite(s.position) &&
    Number.isFinite(s.at) &&
    Number.isFinite(s.rate) &&
    s.rate > 0 &&
    s.rate <= 4
  );
};

/**
 * Playback shared by everyone in the party. The clock is wall-clock time
 * (Date.now), which phones and laptops keep within a fraction of a second of
 * each other; attachVideo's drift correction covers the rest.
 */
export class PartySession implements Session {
  private listeners = new Set<(state: PlaybackState) => void>();
  private state: PlaybackState;

  constructor(private party: Party) {
    const saved = party.map.get("playback");
    this.state = isState(saved)
      ? saved
      : { playing: false, position: 0, at: this.now(), rate: 1 };
    party.map.observe((event) => {
      if (!event.keysChanged.has("playback")) return;
      const next = party.map.get("playback");
      if (!isState(next)) return;
      this.state = next;
      for (const listener of this.listeners) listener(this.state);
    });
  }

  /** Has anyone in this party pressed play yet? */
  get started(): boolean {
    return isState(this.party.map.get("playback"));
  }

  now(): number {
    return Date.now();
  }

  getState(): PlaybackState {
    return this.state;
  }

  dispatch(command: Command): void {
    const playing =
      command.type === "play"
        ? true
        : command.type === "pause"
          ? false
          : this.state.playing;
    // Setting the map fires the observer above, for us and for everyone.
    this.party.map.set("playback", {
      playing,
      position: Math.max(0, command.position),
      at: this.now(),
      rate: this.state.rate,
    } satisfies PlaybackState);
  }

  subscribe(listener: (state: PlaybackState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

// ---------- shared room: shapes and reactions, via awareness ----------

type Presence = {
  shape: ShapeName;
  colour: number;
  /** The latest reaction, numbered so a repeat of the same emoji counts. */
  reaction?: { emoji: Reaction; n: number };
};

/** Other people's awareness is untrusted: keep only what we expect. */
function readPresence(value: unknown): Presence | null {
  const p = value as Presence;
  if (!p || !SHAPE_NAMES.includes(p.shape)) return null;
  const colour = Number.isInteger(p.colour) && p.colour >= 1 && p.colour <= COLOURS ? p.colour : 1;
  const reaction =
    p.reaction &&
    (REACTIONS as readonly string[]).includes(p.reaction.emoji) &&
    Number.isInteger(p.reaction.n)
      ? p.reaction
      : undefined;
  return { shape: p.shape, colour, reaction };
}

export class PartyRoom implements Room {
  readonly me: Guest;
  private guestListeners = new Set<(guests: Guest[]) => void>();
  private reactionListeners = new Set<(id: string, r: Reaction) => void>();
  private seen = new Map<number, number>(); // client id -> last reaction n
  private count = 0;
  private onChange: (changes: {
    added: number[];
    updated: number[];
    removed: number[];
  }) => void;

  constructor(private party: Party) {
    const shape = yourShape();
    const id = String(party.doc.clientID);
    this.me = { id, shape, colour: colourFor(shape), me: true };
    this.publish();

    this.onChange = ({ added, updated, removed }) => {
      const states = party.awareness.getStates();
      for (const client of [...added, ...updated]) {
        if (client === party.doc.clientID) continue;
        const presence = readPresence(states.get(client));
        const n = presence?.reaction?.n ?? 0;
        const last = this.seen.get(client);
        this.seen.set(client, n);
        // A newcomer's last reaction is old news; only count new ones.
        const reaction = presence?.reaction;
        if (reaction && last !== undefined && n > last) {
          for (const listener of this.reactionListeners) {
            listener(String(client), reaction.emoji);
          }
        }
      }
      for (const client of removed) this.seen.delete(client);
      if (added.length || removed.length || updated.length) this.emitGuests();
    };
    // Guests already here: note where their reactions are up to, so only
    // reactions from now on show.
    for (const [client, state] of party.awareness.getStates()) {
      if (client !== party.doc.clientID) {
        this.seen.set(client, readPresence(state)?.reaction?.n ?? 0);
      }
    }
    party.awareness.on("change", this.onChange);
  }

  private publish(reaction?: Presence["reaction"]) {
    const presence: Presence = {
      shape: this.me.shape,
      colour: this.me.colour,
      ...(reaction ? { reaction } : {}),
    };
    this.party.awareness.setLocalState(presence);
  }

  guests(): Guest[] {
    const guests: Guest[] = [];
    for (const [client, state] of this.party.awareness.getStates()) {
      if (client === this.party.doc.clientID) continue;
      const presence = readPresence(state);
      if (!presence) continue;
      guests.push({
        id: String(client),
        shape: presence.shape,
        colour: presence.colour,
        me: false,
      });
    }
    // Everyone sees the same order: by client id, you last.
    guests.sort((a, b) => Number(a.id) - Number(b.id));
    return [...guests, this.me];
  }

  private emitGuests() {
    const guests = this.guests();
    for (const listener of this.guestListeners) listener(guests);
  }

  onGuests(listener: (guests: Guest[]) => void) {
    this.guestListeners.add(listener);
    listener(this.guests());
    return () => void this.guestListeners.delete(listener);
  }

  setShape(shape: ShapeName) {
    this.me.shape = shape;
    this.me.colour = colourFor(shape);
    this.publish();
    this.emitGuests();
  }

  react(reaction: Reaction) {
    this.count += 1;
    this.publish({ emoji: reaction, n: this.count });
    for (const listener of this.reactionListeners) listener(this.me.id, reaction);
  }

  onReaction(listener: (id: string, reaction: Reaction) => void) {
    this.reactionListeners.add(listener);
    return () => void this.reactionListeners.delete(listener);
  }

  close() {
    this.party.awareness.off("change", this.onChange);
    this.party.awareness.setLocalState(null);
    this.guestListeners.clear();
    this.reactionListeners.clear();
  }
}
