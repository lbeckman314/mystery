# mystery

Public domain films with commentary from the cheap seats. A film plays on a
screen between red curtains, and three silhouettes in the row in front (Ada,
Mort and Pip, the cat) riff on it in speech bubbles. You can write riffs of
your own, too.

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

- `index.html`: the theater's markup: curtains, screen, the seat row (an
  inline SVG) and the controls.
- `src/films.ts`: the films and their riff tracks. Every film must be in the
  public domain; video streams straight from the Internet Archive, so nothing
  large lives in this repo. `?film=<id>` picks a film.
- `src/main.ts`: the player: controls, keyboard shortcuts, riff bubbles,
  projector effects (grain, flicker, scratches) and the riff writer.
- `src/playback.ts`: playback state, kept as a reference point ("at time T
  the film was at P, playing or not") behind a `Session` interface. The solo
  `LocalSession` can be swapped for a shared one (say Yjs over PartyKit) to
  run watch parties without changing the player.

## The look

A movie palace: the page is the auditorium. Taking a seat dims the house
lights, parts the curtains and runs a 3-2-1 countdown leader; pausing
brings the lights up halfway for an intermission, and at the end the
curtains close and the lights come up. The film gets projector effects
(grain, flicker, scratches, a slight gate weave and a beam through the
dark), which <kbd>E</kbd> turns off, and which stop for anyone whose
system asks for reduced motion.

`src/theater.css` holds the auditorium, `src/page.css` the page below it,
and the marquee face is [Limelight](https://fonts.google.com/specimen/Limelight),
bundled from `@fontsource/limelight`. `public/og.jpg` is the link preview.

## Writing riffs

Press <kbd>R</kbd> (or "+ Riff") to write a riff at the current moment. Your
riffs are saved in your browser; "Export JSON" downloads them in the same
shape `src/films.ts` uses, ready to paste into a film's `riffs` list.

## Controls

<kbd>Space</kbd>/<kbd>K</kbd> play or pause · <kbd>←</kbd>/<kbd>→</kbd> 5
seconds back or ahead (<kbd>J</kbd>/<kbd>L</kbd> for 10) · <kbd>R</kbd> write
a riff · <kbd>C</kbd> riffs on or off · <kbd>E</kbd> projector effects on or
off · <kbd>F</kbd> full screen · <kbd>M</kbd> mute
