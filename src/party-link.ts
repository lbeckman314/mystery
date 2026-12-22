// The small part of watch parties every page needs: whether there's a
// server, and room ids. The rest (Yjs and friends) is in party.ts, loaded
// only when you're in a party.

/** The party server, set at build time. Parties are off without one. */
export const PARTY_URL: string | undefined = import.meta.env.VITE_PARTY_URL;


/** A room id: random, long enough not to be guessed. */
export function newRoomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/** Room ids are what newRoomId makes; anything else is refused. */
export const validRoomId = (id: string | null): id is string =>
  !!id && /^[a-z0-9]{8,32}$/.test(id);

