# mystery

Public domain films, watched together as shapes. Everyone in the audience is
a shape in the row under the film: no names, no chat. All anyone can do is
react with emoji, which float up from their shape like on a live stream.

Live at <https://liambeckman.com/mystery/>.

## Running it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check, then build into dist/
```

Pushing to `main` deploys the site with GitHub Pages (see
`.github/workflows/deploy.yml`). Pages has to be set to deploy from GitHub
Actions once: Settings → Pages → Source → GitHub Actions.

## How it's put together

- `index.html`: the theater's markup: the picture, the seat row and
  the controls.
- `src/films.ts`: the programme: seven features and the nine Fleischer
  Superman shorts. Every film must be in the public domain; video streams
  straight from the Internet Archive, so nothing large lives in this repo.
  `?film=<id>` picks a film, and the "Programme" shelf under the theater
  links to them all.
- `src/main.ts`: the player: controls, keyboard shortcuts, the seats,
  floating reactions and projector effects (grain, flicker, scratches).
- `src/playback.ts`: playback state, kept as a reference point ("at time T
  the film was at P, playing or not") behind a `Session` interface. The solo
  `LocalSession` can be swapped for a shared one (say Yjs over PartyKit) to
  run watch parties without changing the player.
- `src/room.ts`: the other guests, behind a `Room` interface: who's here
  (a random id, a shape and a colour each) and their reactions. That is all
  a Room carries, so other guests can only ever see shapes. The solo
  `LocalRoom` has three demo guests who react on cue; a watch party swaps in
  one backed by the server.
- `src/audience.ts`: your shape, which is kept in this browser unless you
  ask for a new one every visit.

## Watch parties

"Start a watch party" in the lobby makes a room with an unguessable link
(`?film=…&room=…`); anyone with the link joins. The party shares one film,
one play/pause/seek state, and everyone's shape and reactions.

- `src/party.ts` holds `PartySession` and `PartyRoom`, the shared versions
  of the solo `LocalSession` and `LocalRoom`, over a Yjs document and a
  y-websocket provider. The document holds only the film and the playback
  reference point. Shapes and reactions travel in Yjs awareness, which is
  never stored and vanishes when a guest leaves.
- Any y-websocket-compatible server works, PartyKit's `y-partykit`
  included. Point the site at it with `VITE_PARTY_URL` (a `PARTY_URL`
  repository variable for the deploy). Without one, parties are hidden.
- `server/` is the party server: a y-websocket server with limits (room
  names, allowed origins, rate limits, caps) that stores nothing. Locally,
  `npm run party` runs it on `ws://localhost:1234`, which
  `.env.development` points `npm run dev` at; open the same party link in
  two windows to try it. `server/README.md` has the steps for hosting it.
- Joining a film already playing waits for a click ("Join in"), since
  browsers won't play sound without one. Picking another film in a party
  takes everyone with you.

Whatever server you use, keep the shapes-only promise: don't log addresses
or store awareness, and rate-limit updates per connection.

## Adding a film

Add an entry to `FILMS` in `src/films.ts`. For `src`, pick an Internet
Archive copy that is an H.264 MP4 (browsers won't play the older MPEG-4
derivatives some items have); `ffprobe <url>` will tell you. Give it a
`mood` (the emoji the demo guests reach for) and, optionally, `moments`:
scripted `[seconds, emoji]` cues. Shorts with the same `series` play one
after another.

To write a film's cues, open it with `?record` (say
`?film=robot-monster&record`) and react as you watch. The demo guests stay
quiet, each reaction becomes a cue (marked on the seek bar, and kept in
this browser), and "Copy cues" copies them as a `moments` entry to paste
into the film in `src/films.ts`.

## Being a shape

You get a random shape the first time you come; click your seat (or your
shape in "The audience" card) for the next one. Your colour follows your
shape. Click anyone else's shape to mute their reactions. Reactions are
rate-limited: a handful at once, then a few a second.

For a watch party, keep it that way on the server too: only `{ shape,
colour }` in presence, reactions as broadcast messages that aren't stored,
no logging of addresses, and unguessable room links.

## The look

Material 3, dark, with the shape colours from the M3 Expressive poster
(coral, pink, purple, periwinkle, violet, lilac). The countdown, pause
button and loading indicator are shape morphs, and a shape hops and morphs
for a moment when it reacts. Projector effects (grain, flicker, scratches)
are behind the "Film effects" chip, off by default.

- `src/shapes.ts` draws and morphs the shapes (no dependencies).
- Controls are [Material Web](https://github.com/material-components/material-web)
  components; the type is Roboto Flex.
- `src/theme.css` is generated: `npm run theme` rebuilds it from
  `scripts/theme.mjs`, which holds the seed colour and the poster colours,
  using `@material/material-color-utilities`.
- `public/og.jpg` is the link preview.

## Controls

<kbd>Space</kbd>/<kbd>K</kbd> play or pause · <kbd>←</kbd>/<kbd>→</kbd> 5
seconds back or ahead (<kbd>J</kbd>/<kbd>L</kbd> for 10) · <kbd>1</kbd>–<kbd>6</kbd>
react · <kbd>E</kbd> projector effects on or off · <kbd>F</kbd> full screen ·
<kbd>M</kbd> mute
