// The theater page: wires the markup in index.html to a film from films.ts.
// Playback goes through a Session (see playback.ts) and the other guests
// through a Room (see room.ts), so a watch party can replace both of the
// solo versions later. Everyone in the audience is a shape (shapes.ts), and
// all anyone can do is react with emoji.
import "@material/web/button/filled-button.js";
import "@material/web/button/filled-tonal-button.js";
import "@material/web/button/text-button.js";
import "@material/web/chips/chip-set.js";
import "@material/web/chips/filter-chip.js";
import "@material/web/icon/icon.js";
import "@material/web/iconbutton/filled-icon-button.js";
import "@material/web/iconbutton/icon-button.js";
import "@material/web/slider/slider.js";
import "@material/web/switch/switch.js";
import type { MdFilterChip } from "@material/web/chips/filter-chip.js";
import type { MdSlider } from "@material/web/slider/slider.js";
import type { MdSwitch } from "@material/web/switch/switch.js";

import "./page.css";
import "./theater.css";
import {
  freshEachVisit,
  nextYourShape,
  popShape,
  setFreshEachVisit,
} from "./audience";
import { FILMS, type Film } from "./films";
import type { Party } from "./party";
import { Recorder } from "./recorder";
import { PARTY_URL, newRoomId, validRoomId } from "./party-link";
import {
  LocalSession,
  attachVideo,
  type PlaybackState,
  type Session,
} from "./playback";
import {
  LocalRoom,
  REACTIONS,
  type Guest,
  type Reaction,
  type Room,
} from "./room";
import { ShapeView, shapeSvg, SHAPE_NAMES, type ShapeName } from "./shapes";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds)) return "–:––";
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Point an element's colour custom properties at a shape colour. */
const seatColours = (el: HTMLElement, colour: number) => {
  el.style.setProperty("--seat", `var(--seat-${colour})`);
  el.style.setProperty("--seat-strong", `var(--seat-${colour}-strong)`);
  el.style.setProperty("--on-seat", `var(--on-seat-${colour})`);
};

function initTheater(
  root: HTMLElement,
  film: Film,
  party?: Party,
  recorder?: Recorder,
): () => void {
  const $ = <T extends Element>(selector: string) =>
    root.querySelector(selector) as T;
  const video = $<HTMLVideoElement>("video");
  const stage = $<HTMLElement>(".stage");
  const picture = $<HTMLElement>(".picture");
  const seek = $<HTMLInputElement>("[data-seek]");
  const seekBox = $<HTMLElement>("[data-seek-box]");
  const volume = $<MdSlider>("[data-volume]");
  const timeEl = $<HTMLElement>("[data-time]");
  const durationEl = $<HTMLElement>("[data-duration]");
  const status = $<HTMLElement>("[data-status]");
  const ticks = $<HTMLElement>("[data-ticks]");
  const grain = $<HTMLCanvasElement>(".fx-grain");
  const dust = $<HTMLElement>(".fx-dust");
  const timers: number[] = [];

  video.src = film.src;
  video.setAttribute("aria-label", `${film.title} (${film.year})`);
  $<HTMLElement>("[data-film-title]").textContent = film.title;
  $<HTMLElement>("[data-film-meta]").textContent =
    `${film.year} · ${film.director} · ${film.runtime}`;
  $<HTMLElement>("[data-film-blurb]").textContent = film.blurb;

  let showEffects = false;

  // Solo, the film follows a session of its own. In a party it follows the
  // party's, but only once you take your seat: browsers won't play sound
  // before a click, so joining a film already playing has to wait for one.
  const partySession = party ? new partyLib!.PartySession(party) : null;
  const session: Session = partySession ?? new LocalSession();
  let detach = () => {};
  const follow = () => {
    detach();
    detach = attachVideo(video, session, {
      onStall: party ? "catch-up" : "rebase",
      onBlocked: () => showStatus("Press play to start the film."),
    });
  };
  if (!party) follow();

  // ---------- loading indicator ----------
  // Material's expressive loading indicator: a shape that keeps morphing.
  const loadingView = new ShapeView(
    $<SVGPathElement>("[data-loading-shape]"),
    "softBurst",
  );
  const LOADING_SHAPES: ShapeName[] = [
    "softBurst",
    "cookie9",
    "pentagon",
    "pill",
    "sunny",
    "cookie4",
    "oval",
    "flower",
  ];
  let loadingStep = 0;
  let loadingTimer = 0;
  function showStatus(text: string | null) {
    status.hidden = !text;
    window.clearInterval(loadingTimer);
    if (!text) return;
    $<HTMLElement>("[data-status-text]").textContent = text;
    loadingTimer = window.setInterval(() => {
      loadingStep = (loadingStep + 1) % LOADING_SHAPES.length;
      loadingView.morphTo(LOADING_SHAPES[loadingStep], 550);
    }, 650);
  }

  // ---------- house lights ----------
  // The chrome around the picture fades while the film plays.
  const setHouse = (level: "up" | "half" | "dim") =>
    (document.documentElement.dataset.house = level);

  // ---------- lobby ----------
  const lobbyShapes = $<HTMLElement>("[data-lobby-shapes]");
  const lobbyViews = (["verySunny", "cookie9", "clover4"] as ShapeName[]).map(
    (name) => {
      const { svg, view } = shapeSvg(name);
      lobbyShapes.append(svg);
      return view;
    },
  );
  // Every few seconds the lobby's shapes become new ones.
  timers.push(
    window.setInterval(() => {
      if (root.dataset.state === "show" || reducedMotion()) return;
      const view = pick(lobbyViews);
      view.morphTo(pick(SHAPE_NAMES.filter((n) => n !== view.name)), 900);
    }, 2600),
  );

  // ---------- countdown ----------
  // Over the film's black opening, so the film starts at once, inside the
  // click, which browsers need before they'll play sound.
  const leader = $<HTMLElement>("[data-leader]");
  const leaderNum = $<HTMLElement>("[data-leader-num]");
  const leaderView = new ShapeView(
    $<SVGPathElement>("[data-leader-shape]"),
    "cookie9",
  );
  let leaderTimers: number[] = [];
  function stopLeader() {
    leaderTimers.forEach((timer) => window.clearTimeout(timer));
    leaderTimers = [];
    leader.hidden = true;
  }
  function runLeader() {
    if (reducedMotion()) return;
    const steps: [string, ShapeName][] = [
      ["3", "cookie9"],
      ["2", "clover4"],
      ["1", "sunny"],
    ];
    leaderTimers = steps.map(([n, shape], i) =>
      window.setTimeout(() => {
        leader.hidden = false;
        leaderNum.textContent = n;
        leaderView.morphTo(shape, 600);
      }, 300 + i * 1000),
    );
    leaderTimers.push(window.setTimeout(() => (leader.hidden = true), 3300));
  }

  const lobbyKicker = $<HTMLElement>("[data-lobby-kicker]");
  // Shorts say which series they're from: "Now showing · Superman".
  const seriesName = film.series?.name;
  const nowShowing = seriesName ? `Now showing · ${seriesName}` : "Now showing";
  lobbyKicker.textContent = nowShowing;
  const startLabel = $<HTMLElement>("[data-start-label]");
  if (party) {
    lobbyKicker.textContent = seriesName ? `Watch party · ${seriesName}` : "Watch party";
    startLabel.textContent = partySession?.started ? "Join in" : "Start the film";
  }
  function start() {
    if (partySession && root.dataset.state === "lobby") {
      // Joining: start following the party, and start the film if nobody
      // has yet.
      follow();
      root.dataset.state = "show";
      setHouse(session.getState().playing ? "dim" : "half");
      if (!partySession.started) {
        session.dispatch({ type: "play", position: 0 });
        runLeader();
      }
      return;
    }
    if (root.dataset.state === "ended") {
      session.dispatch({ type: "seek", position: 0 });
      lobbyKicker.textContent = nowShowing;
      startLabel.textContent = "Take your seat";
      nextButton.hidden = true;
    }
    root.dataset.state = "show";
    setHouse("dim");
    session.dispatch({ type: "play", position: video.currentTime });
    if (video.currentTime < 5) runLeader();
  }

  // ---------- paused ----------
  const pausedView = new ShapeView(
    $<SVGPathElement>("[data-paused-shape]"),
    "cookie9",
  );

  // ---------- transport ----------
  const toggle = () => {
    if (root.dataset.state !== "show") return start();
    const { playing } = session.getState();
    session.dispatch({
      type: playing ? "pause" : "play",
      position: video.currentTime,
    });
  };
  const seekTo = (position: number) => {
    stopLeader();
    const end = Number.isFinite(video.duration) ? video.duration : Infinity;
    session.dispatch({
      type: "seek",
      position: Math.min(end, Math.max(0, position)),
    });
  };
  const playButton = $<HTMLElement>('md-filled-icon-button[data-action="toggle"]');
  const onState = (state: PlaybackState) => {
    const wasPlaying = root.dataset.playing === "true";
    root.dataset.playing = String(state.playing);
    playButton.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    if (state.playing) showStatus(null);
    if (root.dataset.state === "show") {
      setHouse(state.playing ? "dim" : "half");
      if (wasPlaying && !state.playing) {
        pausedView.morphTo("circle", 0);
        pausedView.morphTo("cookie9", 700);
      }
    }
  };
  const unsubscribe = session.subscribe(onState);
  // A party may already be playing: show its state from the start.
  onState(session.getState());

  const onMeta = () => {
    seek.max = String(video.duration);
    durationEl.textContent = formatTime(video.duration);
    if (video.videoWidth && video.videoHeight) {
      root.style.setProperty(
        "--aspect",
        (video.videoWidth / video.videoHeight).toFixed(4),
      );
    }
  };
  const onWaiting = () => showStatus("Loading the film…");
  const onPlaying = () => showStatus(null);
  const onError = () =>
    showStatus("The film couldn't be loaded from the Internet Archive.");
  video.addEventListener("loadedmetadata", onMeta);
  video.addEventListener("waiting", onWaiting);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("error", onError);

  // ---------- the end ----------
  const onEnded = () => {
    stopLeader();
    root.dataset.state = "ended";
    setHouse("up");
    lobbyKicker.textContent = "Thanks for watching";
    startLabel.textContent = "Watch again";
    if (next) nextButton.hidden = false;
  };
  // In a series, the end of one short offers the next.
  const series = film.series ? FILMS.filter((f) => f.series === film.series) : [];
  const next = series[series.indexOf(film) + 1];
  const nextButton = $<HTMLElement>("[data-next]");
  if (next) {
    nextButton.setAttribute("href", filmLink(next.id));
    if (party) {
      nextButton.addEventListener("click", () => party.map.set("film", next.id));
    }
    $<HTMLElement>("[data-next-label]").textContent = `Next: ${next.title}`;
  }
  video.addEventListener("ended", onEnded);

  let scrubbing = false;
  seek.addEventListener("input", () => {
    scrubbing = true;
    timeEl.textContent = formatTime(Number(seek.value));
    const pct = video.duration ? (Number(seek.value) / video.duration) * 100 : 0;
    seekBox.style.setProperty("--progress", `${pct}%`);
  });
  seek.addEventListener("change", () => {
    scrubbing = false;
    seekTo(Number(seek.value));
  });

  // Hovering the seek bar shows the time there.
  const tip = $<HTMLElement>("[data-seek-tip]");
  seekBox.addEventListener("pointermove", (event) => {
    if (!Number.isFinite(video.duration)) return;
    const box = seekBox.getBoundingClientRect();
    const frac = Math.min(
      1,
      Math.max(0, (event.clientX - box.left) / box.width),
    );
    $<HTMLElement>("[data-tip-time]").textContent = formatTime(
      frac * video.duration,
    );
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    const x = Math.min(
      box.width - half,
      Math.max(half, event.clientX - box.left),
    );
    tip.style.setProperty("--tip-x", `${x}px`);
  });
  seekBox.addEventListener("pointerleave", () => (tip.hidden = true));

  const onProgress = () => {
    const { buffered } = video;
    if (!buffered.length || !video.duration) return;
    for (let i = 0; i < buffered.length; i++) {
      if (buffered.start(i) <= video.currentTime + 1) {
        const pct = (buffered.end(i) / video.duration) * 100;
        seekBox.style.setProperty("--buffered", `${pct}%`);
      }
    }
  };
  video.addEventListener("progress", onProgress);
  volume.addEventListener("input", () => {
    video.volume = volume.value ?? 1;
    video.muted = video.volume === 0;
    root.dataset.muted = String(video.muted);
  });

  // ---------- the audience: shapes, and nothing else ----------
  const room: Room = party
    ? new partyLib!.PartyRoom(party)
    : new LocalRoom(
        film,
        () => ({
          t: video.currentTime,
          playing: session.getState().playing && root.dataset.state === "show",
        }),
        { quiet: !!recorder },
      );
  type Seat = {
    guest: Guest;
    el: HTMLButtonElement;
    view: ShapeView;
    popTimer: number;
  };
  const seats = new Map<string, Seat>();
  const muted = new Set<string>();
  const audienceRow = $<HTMLElement>("[data-audience]");
  const floats = $<HTMLElement>("[data-floats]");

  function labelSeat(seat: Seat) {
    const { el, guest } = seat;
    if (guest.me) {
      el.setAttribute("aria-label", "You. Change your shape");
      el.title = "That's you. Click for a new shape";
      return;
    }
    const isMuted = muted.has(guest.id);
    el.setAttribute("aria-pressed", String(isMuted));
    el.setAttribute("aria-label", "Mute this guest's reactions");
    el.title = isMuted ? "Muted. Click to unmute" : "Click to mute";
    el.classList.toggle("muted", isMuted);
  }

  function renderSeats(guests: Guest[]) {
    const ids = new Set(guests.map((g) => g.id));
    for (const [id, seat] of seats) {
      if (ids.has(id)) continue;
      window.clearTimeout(seat.popTimer);
      seat.el.remove();
      seats.delete(id);
      muted.delete(id);
    }
    for (const guest of guests) {
      let seat = seats.get(guest.id);
      if (!seat) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = guest.me ? "seat seat--me" : "seat";
        const avatar = document.createElement("span");
        avatar.className = "seat-avatar";
        const { svg, view } = shapeSvg(guest.shape);
        avatar.append(svg);
        el.append(avatar);
        seat = { guest: { ...guest }, el, view, popTimer: 0 };
        const thisSeat = seat;
        el.addEventListener("click", () => onSeatClick(thisSeat));
        seats.set(guest.id, seat);
      } else if (seat.guest.shape !== guest.shape) {
        seat.view.morphTo(guest.shape, 600);
      }
      seat.guest = { ...guest };
      seatColours(seat.el, guest.colour);
      labelSeat(seat);
      audienceRow.append(seat.el); // keeps the room's order
    }
    renderYouCard();
  }

  function onSeatClick(seat: Seat) {
    if (seat.guest.me) {
      room.setShape(nextYourShape(seat.guest.shape));
    } else {
      if (muted.has(seat.guest.id)) muted.delete(seat.guest.id);
      else muted.add(seat.guest.id);
      labelSeat(seat);
    }
  }

  // A shape that reacts hops, and turns into its pop shape for a moment.
  function pop(seat: Seat) {
    seat.el.classList.remove("reacting");
    void seat.el.offsetWidth; // restart the hop
    seat.el.classList.add("reacting");
    window.clearTimeout(seat.popTimer);
    if (!reducedMotion()) seat.view.morphTo(popShape(seat.guest.shape), 260);
    seat.popTimer = window.setTimeout(() => {
      seat.el.classList.remove("reacting");
      seat.view.morphTo(seat.guest.shape, 420);
    }, 420);
  }

  // Emoji float up from the shape that sent them, like a live stream.
  function float(seat: Seat, reaction: Reaction) {
    const mine = seat.guest.me;
    if (!mine && floats.childElementCount > 48) return; // a crowd's enough
    const s = stage.getBoundingClientRect();
    const a = seat.el
      .querySelector(".seat-avatar")!
      .getBoundingClientRect();
    const el = document.createElement("span");
    el.className = mine ? "float float--mine" : "float";
    el.textContent = reaction;
    el.style.left = `${a.left + a.width / 2 - s.left}px`;
    el.style.top = `${a.top - s.top}px`;
    floats.append(el);
    const rise = picture.offsetHeight * (0.45 + Math.random() * 0.35);
    const sway = () => (Math.random() - 0.5) * 70;
    const frames: Keyframe[] = reducedMotion()
      ? [
          { opacity: 0, transform: "translate(-50%, -60%)" },
          { opacity: 1, transform: "translate(-50%, -100%)", offset: 0.2 },
          { opacity: 0, transform: "translate(-50%, -100%)" },
        ]
      : [
          { opacity: 0, transform: "translate(-50%, -40%) scale(0.3)" },
          {
            opacity: 1,
            transform: `translate(calc(-50% + ${sway() / 3}px), calc(-100% - ${rise * 0.15}px)) scale(1.2)`,
            offset: 0.12,
          },
          {
            opacity: 1,
            transform: `translate(calc(-50% + ${sway()}px), calc(-100% - ${rise * 0.55}px)) scale(1)`,
            offset: 0.55,
          },
          {
            opacity: 0,
            transform: `translate(calc(-50% + ${sway()}px), calc(-100% - ${rise}px)) scale(0.85)`,
          },
        ];
    el.animate(frames, {
      duration: 2300 + Math.random() * 900,
      easing: "cubic-bezier(0.2, 0.6, 0.4, 1)",
      fill: "forwards",
    }).finished.then(() => el.remove(), () => el.remove());
  }

  // When a crowd sends the same emoji at once, it piles up into one big
  // counter ("😂 ×7") over the film, which grows while the streak lasts.
  const combo = document.createElement("div");
  combo.className = "combo";
  combo.setAttribute("aria-hidden", "true");
  const comboEmoji = document.createElement("span");
  comboEmoji.className = "combo-emoji";
  const comboCount = document.createElement("span");
  comboCount.className = "combo-count";
  combo.append(comboEmoji, comboCount);
  floats.before(combo);
  type Streak = { emoji: Reaction; senders: Set<string>; total: number; last: number };
  let streak: Streak | null = null;
  let comboTimer = 0;
  function pileUp(id: string, reaction: Reaction) {
    const now = performance.now();
    if (!streak || streak.emoji !== reaction || now - streak.last > 1500) {
      streak = { emoji: reaction, senders: new Set(), total: 0, last: now };
    }
    streak.senders.add(id);
    streak.total += 1;
    streak.last = now;
    // A pile-up takes a crowd: at least four, from at least two guests.
    if (streak.total < 4 || streak.senders.size < 2) return;
    comboEmoji.textContent = reaction;
    comboCount.textContent = `×${streak.total}`;
    combo.classList.remove("bump");
    void combo.offsetWidth; // restart the bump
    combo.classList.add("show", "bump");
    window.clearTimeout(comboTimer);
    comboTimer = window.setTimeout(() => combo.classList.remove("show"), 1600);
  }

  const unsubscribeReactions = room.onReaction((id, reaction) => {
    const seat = seats.get(id);
    if (!seat || muted.has(id) || document.hidden) return;
    float(seat, reaction);
    pop(seat);
    pileUp(id, reaction);
  });

  // The reaction buttons. You get a handful at once, then one every
  // 400ms, so nobody can fill the screen.
  const reactBar = $<HTMLElement>("[data-reactions]");
  let tokens = 6;
  let lastRefill = performance.now();
  function react(reaction: Reaction) {
    const now = performance.now();
    tokens = Math.min(6, tokens + (now - lastRefill) / 400);
    lastRefill = now;
    if (tokens < 1) {
      reactBar.classList.remove("cooldown");
      void reactBar.offsetWidth;
      reactBar.classList.add("cooldown");
      return;
    }
    tokens -= 1;
    room.react(reaction);
    if (recorder && root.dataset.state === "show") {
      recorder.add(video.currentTime, reaction);
    }
  }
  REACTIONS.forEach((reaction, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "react";
    button.textContent = reaction;
    button.title = `React (${i + 1})`;
    button.setAttribute("aria-label", `React with ${reaction}`);
    button.addEventListener("click", () => react(reaction));
    reactBar.append(button);
  });

  // The "you" card under the theater: your shape, and whether it lasts.
  const youShape = document.querySelector<HTMLElement>("[data-you-shape]");
  const freshSwitch = document.querySelector<MdSwitch>("[data-fresh]");
  function renderYouCard() {
    if (!youShape) return;
    seatColours(youShape, room.me.colour);
    youShape.replaceChildren(shapeSvg(room.me.shape).svg);
  }
  if (freshSwitch) {
    freshSwitch.selected = freshEachVisit();
    freshSwitch.addEventListener("change", () =>
      setFreshEachVisit(freshSwitch.selected, room.me.shape),
    );
  }
  youShape?.addEventListener("click", () =>
    room.setShape(nextYourShape(room.me.shape)),
  );
  const unsubscribeGuests = room.onGuests(renderSeats);
  const stopPartyBar = party ? partyBar(party, room) : () => {};
  const stopRecorderBar = recorder ? recorderBar(recorder, video, ticks) : () => {};

  // ---------- old film effects ----------
  const grainCtx = grain.getContext("2d");
  const noise = grainCtx?.createImageData(grain.width, grain.height);
  let lastGrain = 0;
  function drawGrain(now: number) {
    if (!grainCtx || !noise || now - lastGrain < 42) return;
    lastGrain = now;
    const data = noise.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.random() * 255;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
    grainCtx.putImageData(noise, 0, 0);
  }
  function maybeScratch() {
    if (Math.random() > 0.012) return;
    const mark = document.createElement("span");
    const isDust = Math.random() < 0.6;
    mark.className = isDust ? "speck" : "scratch";
    mark.style.left = `${Math.random() * 100}%`;
    if (isDust) {
      mark.style.top = `${Math.random() * 100}%`;
      const size = 2 + Math.random() * 5;
      mark.style.width = mark.style.height = `${size}px`;
    }
    dust.append(mark);
    window.setTimeout(() => mark.remove(), 80 + Math.random() * 220);
  }

  // ---------- the frame loop ----------
  let frame = 0;
  function tick(now: number) {
    const t = video.currentTime;
    if (!scrubbing) {
      seek.value = String(t);
      timeEl.textContent = formatTime(t);
      const pct = video.duration ? (t / video.duration) * 100 : 0;
      seekBox.style.setProperty("--progress", `${pct}%`);
    }
    if (
      showEffects &&
      session.getState().playing &&
      !reducedMotion() &&
      !document.hidden
    ) {
      drawGrain(now);
      maybeScratch();
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);

  // Now and then, someone shifts in their seat.
  timers.push(
    window.setInterval(() => {
      if (reducedMotion() || !session.getState().playing) return;
      const idle = [...seats.values()].filter(
        (s) => !s.el.classList.contains("reacting"),
      );
      const seat = idle.length ? pick(idle) : null;
      if (!seat) return;
      seat.el.classList.add("fidget");
      window.setTimeout(() => seat.el.classList.remove("fidget"), 1400);
    }, 5000),
  );

  // ---------- full screen ----------
  function toggleFullscreen() {
    if (document.fullscreenEnabled) {
      if (document.fullscreenElement) document.exitFullscreen();
      else root.requestFullscreen().catch(() => {});
    } else {
      // iPhone Safari can only full-screen a bare <video>, which would
      // drop the audience, so fill the window instead.
      root.classList.toggle("theater--max");
    }
  }
  let idleTimer = 0;
  const wake = () => {
    root.classList.remove("idle");
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      if (session.getState().playing) root.classList.add("idle");
    }, 2500);
  };
  root.addEventListener("pointermove", wake);

  // ---------- buttons and keys ----------
  const effectsChip = $<MdFilterChip>('[data-action="effects"]');
  const actions: Record<string, () => void> = {
    start,
    toggle,
    mute: () => {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) video.volume = 1;
      volume.value = video.muted ? 0 : video.volume;
      root.dataset.muted = String(video.muted);
    },
    effects: () => {
      showEffects = !showEffects;
      effectsChip.selected = showEffects;
      root.dataset.effects = String(showEffects);
    },
    fullscreen: toggleFullscreen,
  };
  root.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-action]",
    );
    if (button) actions[button.dataset.action!]?.();
  });
  // Clicking the picture plays and pauses, like most players (but not
  // clicks on the controls inside it).
  picture.addEventListener("click", (event) => {
    if ((event.target as Element).closest("[data-action], .lobby"))
      return;
    toggle();
  });

  const onKey = (event: KeyboardEvent) => {
    const path = event.composedPath();
    const typing = path.some(
      (el) =>
        (el instanceof HTMLInputElement && el !== seek) ||
        el instanceof HTMLTextAreaElement ||
        (el instanceof HTMLElement && el.tagName === "MD-SLIDER"),
    );
    if (typing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // Let Space press a focused button.
    if (event.key === " " && path.some((el) => el instanceof HTMLButtonElement))
      return;
    const keys: Record<string, () => void> = {
      " ": toggle,
      k: toggle,
      ArrowLeft: () => seekTo(video.currentTime - 5),
      ArrowRight: () => seekTo(video.currentTime + 5),
      j: () => seekTo(video.currentTime - 10),
      l: () => seekTo(video.currentTime + 10),
      f: toggleFullscreen,
      m: actions.mute,
      e: actions.effects,
      Escape: () => root.classList.remove("theater--max"),
    };
    // 1–6 react.
    REACTIONS.forEach((reaction, i) => (keys[String(i + 1)] = () => react(reaction)));
    const run = keys[event.key];
    if (!run) return;
    event.preventDefault();
    run();
    wake();
  };
  document.addEventListener("keydown", onKey);

  if (video.readyState >= 1) onMeta();
  return () => {
    cancelAnimationFrame(frame);
    stopLeader();
    timers.forEach((timer) => window.clearInterval(timer));
    window.clearInterval(loadingTimer);
    for (const seat of seats.values()) window.clearTimeout(seat.popTimer);
    unsubscribeGuests();
    unsubscribeReactions();
    room.close();
    stopPartyBar();
    stopRecorderBar();
    window.clearTimeout(comboTimer);
    video.removeEventListener("progress", onProgress);
    video.removeEventListener("ended", onEnded);
    window.clearTimeout(idleTimer);
    document.removeEventListener("keydown", onKey);
    unsubscribe();
    detach();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
}

// ---------- the recorder bar ----------
// Recording mode: how many cues so far, a button to copy them as code for
// films.ts, and one to start over. Cues show as dots on the seek bar.
function recorderBar(
  recorder: Recorder,
  video: HTMLVideoElement,
  ticks: HTMLElement,
): () => void {
  const bar = document.querySelector<HTMLElement>("[data-recorder]");
  if (!bar) return () => {};
  bar.hidden = false;
  const count = bar.querySelector<HTMLElement>("[data-recorder-count]")!;
  const copy = bar.querySelector<HTMLElement>("[data-recorder-copy]")!;
  const clear = bar.querySelector<HTMLElement>("[data-recorder-clear]")!;
  const render = (cues: [number, string][]) => {
    count.textContent = cues.length === 1 ? "1 cue" : `${cues.length} cues`;
    const duration = video.duration;
    ticks.replaceChildren(
      ...(Number.isFinite(duration)
        ? cues.map(([t, reaction]) => {
            const dot = document.createElement("span");
            dot.className = "tick";
            dot.title = reaction;
            dot.style.left = `${(t / duration) * 100}%`;
            return dot;
          })
        : []),
    );
  };
  const stop = recorder.subscribe(render);
  const onMeta = () => render(recorder.list());
  video.addEventListener("loadedmetadata", onMeta);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(recorder.toCode());
      bar.dataset.copied = "true";
      copy.textContent = "Copied";
      window.setTimeout(() => {
        delete bar.dataset.copied;
        copy.textContent = "Copy cues";
      }, 2000);
    } catch {
      // The clipboard refused: show the cues so they can be copied by hand.
      window.prompt("Copy these cues:", recorder.toCode());
    }
  };
  const onClear = () => {
    if (recorder.list().length && confirm("Delete the cues for this film?")) {
      recorder.clear();
    }
  };
  copy.addEventListener("click", onCopy);
  clear.addEventListener("click", onClear);
  return () => {
    stop();
    video.removeEventListener("loadedmetadata", onMeta);
    copy.removeEventListener("click", onCopy);
    clear.removeEventListener("click", onClear);
  };
}

// ---------- the party bar ----------
// In the app bar: who's here (as shapes, and a count), the link to share,
// and a way out. Returns a function that stops it.
function partyBar(party: Party, room: Room): () => void {
  const bar = document.querySelector<HTMLElement>("[data-party]");
  if (!bar) return () => {};
  bar.hidden = false;
  const count = bar.querySelector<HTMLElement>("[data-party-count]")!;
  const status = bar.querySelector<HTMLElement>("[data-party-status]")!;
  const share = bar.querySelector<HTMLElement>("[data-party-share]")!;
  const stopGuests = room.onGuests((guests) => {
    count.textContent = guests.length === 1 ? "Just you" : `${guests.length} here`;
  });
  const onStatus = ({ status: s }: { status: string }) => {
    status.textContent = s === "connected" ? "" : "Reconnecting…";
    bar.dataset.status = s;
  };
  party.provider.on("status", onStatus);
  onStatus({ status: party.provider.wsconnected ? "connected" : "connecting" });
  const onShare = async () => {
    const url = location.href;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: document.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      share.setAttribute("aria-label", "Link copied");
      share.title = "Link copied";
      bar.dataset.copied = "true";
      window.setTimeout(() => {
        share.setAttribute("aria-label", "Copy the party link");
        share.title = "Copy the party link";
        delete bar.dataset.copied;
      }, 2000);
    } catch {
      // Sharing was cancelled, or the clipboard refused: nothing to do.
    }
  };
  share.addEventListener("click", onShare);
  return () => {
    stopGuests();
    party.provider.off("status", onStatus);
    share.removeEventListener("click", onShare);
  };
}

// The brand mark: a shape that blooms on hover.
const brand = document.querySelector<HTMLElement>("[data-brand]");
if (brand) {
  const { svg, view } = shapeSvg("cookie9");
  brand.append(svg);
  const link = brand.closest("a")!;
  link.addEventListener("mouseenter", () => view.morphTo("sunny", 500));
  link.addEventListener("mouseleave", () => view.morphTo("cookie9", 500));
}

// Pick the film from ?film=<id>, falling back to the first one, and the
// party from ?room=<id>, if there's a party server to hold one.
const params = new URLSearchParams(location.search);
const filmId = params.get("film");
const film = FILMS.find((f) => f.id === filmId) ?? FILMS[0];
const roomId = params.get("room");
// Yjs and the rest of the party code load only for a party.
const partyLib =
  PARTY_URL && validRoomId(roomId) ? await import("./party") : undefined;
const party =
  partyLib && PARTY_URL && roomId ? new partyLib.Party(PARTY_URL, roomId) : undefined;

/** A link to a film, in this party if we're in one. */
const filmLink = (id: string) =>
  party && roomId ? `?film=${id}&room=${roomId}` : `?film=${id}`;

if (party) {
  // The party decides the film. Wait (briefly) to hear which it is; if it
  // hasn't picked one, this one it is.
  await Promise.race([party.synced(), new Promise((r) => setTimeout(r, 4000))]);
  const partyFilm = FILMS.find((f) => f.id === party.map.get("film"));
  if (partyFilm && partyFilm !== film) {
    location.replace(filmLink(partyFilm.id));
    await new Promise(() => {}); // stop here while the page changes
  }
  if (!partyFilm) party.map.set("film", film.id);
  // When anyone picks another film, everyone goes with them.
  party.map.observe((event) => {
    if (!event.keysChanged.has("film")) return;
    const id = party.map.get("film");
    if (typeof id === "string" && id !== film.id && FILMS.some((f) => f.id === id)) {
      location.assign(filmLink(id));
    }
  });
}

// "Start a watch party" makes a new room for this film; "Leave" drops it.
const startParty = document.querySelector<HTMLElement>("[data-start-party]");
if (startParty) {
  startParty.hidden = !PARTY_URL || !!party;
  startParty.addEventListener("click", () => {
    location.assign(`?film=${film.id}&room=${newRoomId()}`);
  });
}
document
  .querySelector<HTMLElement>("[data-party-leave]")
  ?.setAttribute("href", `?film=${film.id}`);

document.title = film.series
  ? `${film.series.name}: ${film.title} · mystery`
  : `${film.title} · mystery`;
for (const el of document.querySelectorAll<HTMLElement>("[data-about]")) {
  const key = el.dataset.about as keyof Film;
  if (el instanceof HTMLAnchorElement) el.href = String(film[key]);
  else el.textContent = String(film[key]);
}

// The programme: every film, as a shelf of shapes.
const TICKET_SHAPES: ShapeName[] = [
  "cookie9",
  "sunny",
  "clover4",
  "pentagon",
  "puffy",
  "arch",
  "flower",
  "heart",
  "cookie6",
  "slanted",
  "burst",
  "ghost",
  "clover8",
  "fan",
  "softBurst",
  "diamond",
];
FILMS.forEach((f, i) => {
  const shelf = document.querySelector<HTMLElement>(`[data-shelf="${f.kind}"]`);
  if (!shelf) return;
  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "ticket";
  link.href = filmLink(f.id);
  // In a party, picking a film picks it for everyone.
  if (party) {
    link.addEventListener("click", () => party.map.set("film", f.id));
  }
  if (f === film) link.setAttribute("aria-current", "page");
  seatColours(link, (i % 6) + 1);
  const shape = TICKET_SHAPES[i % TICKET_SHAPES.length];
  const { svg, view } = shapeSvg(shape, "ticket-shape");
  const title = document.createElement("strong");
  title.textContent = f.title;
  const meta = document.createElement("span");
  meta.textContent = f === film ? "Now showing" : `${f.year} · ${f.runtime}`;
  link.append(svg, title, meta);
  link.addEventListener("mouseenter", () => view.morphTo(popShape(shape), 450));
  link.addEventListener("mouseleave", () => view.morphTo(shape, 450));
  li.append(link);
  shelf.append(li);
});
const series = FILMS.find((f) => f.kind === "short")?.series;
const shortsTitle = document.querySelector<HTMLElement>('[data-shelf-title="short"]');
if (series && shortsTitle) {
  shortsTitle.textContent = `Shorts: ${series.name}, by ${series.by}`;
}

// Recording mode, for writing a film's cues: solo only.
const recorder =
  params.has("record") && !party ? new Recorder(film.id) : undefined;

initTheater(
  document.querySelector<HTMLElement>("[data-theater]")!,
  film,
  party,
  recorder,
);
