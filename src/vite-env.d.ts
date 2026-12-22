/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The watch-party server (a y-websocket URL). Parties are off without it. */
  readonly VITE_PARTY_URL?: string;
}
