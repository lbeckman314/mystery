# mystery

Public domain films with commentary from the cheap seats. A film plays with an
audience of shapes in the row below it (Ada, Mort, Pip and you), who riff on
it in speech bubbles. You can write riffs of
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

- `index.html`: the theater's markup: the picture, the seat row and
  the controls.
- `src/films.ts`: the films and their riff tracks. Every film must be in the
  public domain; video streams straight from the Internet Archive, so nothing
  large lives in this repo. `?film=<id>` picks a film.
- `src/main.ts`: the player: controls, keyboard shortcuts, riff bubbles,
  projector effects (grain, flicker, scratches), the seats and the riff
  writer.
- `src/playback.ts`: playback state, kept as a reference point ("at time T
  the film was at P, playing or not") behind a `Session` interface. The solo
  `LocalSession` can be swapped for a shared one (say Yjs over PartyKit) to
  run watch parties without changing the player.

## The look

Material 3, dark, from a lavender seed. Everyone in the audience is a
shape from the M3 expressive set: Ada is a sunny, Mort a rounded square,
Pip a scalloped cookie, and you get one at random (click your seat to
pick another). When someone talks, their shape morphs and pops up a
speech bubble. The countdown, pause button and loading indicator are
shape morphs too. Projector effects (grain, flicker, scratches) are
still there behind the "Film effects" chip, off by default.

- `src/shapes.ts` draws and morphs the shapes (no dependencies).
- `src/audience.ts` says who sits where and in which shapes.
- Controls are [Material Web](https://github.com/material-components/material-web)
  components; the type is Roboto Flex.
- `src/theme.css` is generated: `npm run theme` rebuilds it from the seed
  colour in `scripts/theme.mjs` with `@material/material-color-utilities`,
  including a colour per seat.
- `public/og.jpg` is the link preview.

## Writing riffs

Press <kbd>R</kbd> (or the "Riff" button) to write a riff at the current moment. Your
riffs are saved in your browser; "Export JSON" downloads them in the same
shape `src/films.ts` uses, ready to paste into a film's `riffs` list.

## Controls

<kbd>Space</kbd>/<kbd>K</kbd> play or pause · <kbd>←</kbd>/<kbd>→</kbd> 5
seconds back or ahead (<kbd>J</kbd>/<kbd>L</kbd> for 10) · <kbd>R</kbd> write
a riff · <kbd>C</kbd> riffs on or off · <kbd>E</kbd> projector effects on or
off · <kbd>F</kbd> full screen · <kbd>M</kbd> mute
