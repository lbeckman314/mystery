// The theater page: wires the markup in index.html to a film from films.ts.
// Playback goes through a Session (see playback.ts) so a watch party can
// replace the solo session later. The audience are shapes (see audience.ts
// and shapes.ts) that morph while they talk.
import "@material/web/button/filled-button.js";
import "@material/web/button/filled-tonal-button.js";
import "@material/web/button/text-button.js";
import "@material/web/chips/chip-set.js";
import "@material/web/chips/filter-chip.js";
import "@material/web/icon/icon.js";
import "@material/web/iconbutton/filled-icon-button.js";
import "@material/web/iconbutton/icon-button.js";
import "@material/web/slider/slider.js";
import "@material/web/textfield/outlined-text-field.js";
import type { MdFilterChip } from "@material/web/chips/filter-chip.js";
import type { MdSlider } from "@material/web/slider/slider.js";
import type { MdOutlinedTextField } from "@material/web/textfield/outlined-text-field.js";

import "./page.css";
import "./theater.css";
import {
  audience,
  nextYourShape,
  talkShape,
  type Member,
  type SeatId,
} from "./audience";
import { FILMS, riffDuration, type Film, type Riff } from "./films";
import { LocalSession, attachVideo } from "./playback";
import { ShapeView, shapeSvg, SHAPE_NAMES, type ShapeName } from "./shapes";

type MyRiff = Omit<Riff, "who"> & { who: SeatId; mine?: boolean };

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

/** Point a member's colour custom properties at their seat colour. */
const seatColours = (el: HTMLElement, member: Member) => {
  el.style.setProperty("--seat", `var(--seat-${member.seat})`);
  el.style.setProperty("--seat-strong", `var(--seat-${member.seat}-strong)`);
  el.style.setProperty("--on-seat", `var(--on-seat-${member.seat})`);
};

function initTheater(root: HTMLElement, film: Film): () => void {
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
  const ticks = $<HTMLElement>("[data-ticks]");
  const status = $<HTMLElement>("[data-status]");
  const grain = $<HTMLCanvasElement>(".fx-grain");
  const dust = $<HTMLElement>(".fx-dust");
  const writer = $<HTMLFormElement>("[data-writer]");
  const timers: number[] = [];

  video.src = film.src;
  video.setAttribute("aria-label", `${film.title} (${film.year})`);
  $<HTMLElement>("[data-film-title]").textContent = film.title;
  $<HTMLElement>("[data-film-meta]").textContent =
    `${film.year} · ${film.director} · ${film.runtime}`;
  $<HTMLElement>("[data-film-blurb]").textContent = film.blurb;

  const storageKey = `theater:riffs:${film.id}`;
  const loadMine = (): MyRiff[] => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return Array.isArray(saved)
        ? saved.map((r: MyRiff) => ({ ...r, mine: true }))
        : [];
    } catch {
      return [];
    }
  };
  let mine = loadMine();
  let showRiffs = true;
  let showEffects = false;

  const session = new LocalSession();
  const detach = attachVideo(video, session, {
    onBlocked: () => showStatus("Press play to start the film."),
  });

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
  const startLabel = $<HTMLElement>("[data-start-label]");
  function start() {
    if (root.dataset.state === "ended") {
      session.dispatch({ type: "seek", position: 0 });
      lobbyKicker.textContent = "Now showing";
      startLabel.textContent = "Take your seat";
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
  const unsubscribe = session.subscribe((state) => {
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
  });

  const onMeta = () => {
    seek.max = String(video.duration);
    durationEl.textContent = formatTime(video.duration);
    if (video.videoWidth && video.videoHeight) {
      root.style.setProperty(
        "--aspect",
        (video.videoWidth / video.videoHeight).toFixed(4),
      );
    }
    renderTicks();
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
  };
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

  // Hovering the seek bar shows the time there, and any riff close by.
  const tip = $<HTMLElement>("[data-seek-tip]");
  seekBox.addEventListener("pointermove", (event) => {
    if (!Number.isFinite(video.duration)) return;
    const box = seekBox.getBoundingClientRect();
    const frac = Math.min(
      1,
      Math.max(0, (event.clientX - box.left) / box.width),
    );
    const t = frac * video.duration;
    const near = (8 / box.width) * video.duration; // within 8px
    const riff = allRiffs().find((r) => Math.abs(r.t - t) <= near);
    $<HTMLElement>("[data-tip-time]").textContent = formatTime(riff?.t ?? t);
    $<HTMLElement>("[data-tip-riff]").textContent = riff
      ? `${memberById.get(riff.who)?.name ?? riff.who}: ${riff.text}`
      : "";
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

  // ---------- the audience ----------
  type Seat = {
    member: Member;
    el: HTMLElement;
    view: ShapeView;
    bubble: HTMLElement;
    talkTimer: number;
  };
  const members = audience();
  const memberById = new Map(members.map((m) => [m.id, m]));
  const seats = new Map<SeatId, Seat>();
  const audienceRow = $<HTMLElement>("[data-audience]");
  const bubbleLayer = $<HTMLElement>("[data-bubbles]");

  for (const member of members) {
    const isYou = member.id === "you";
    const el = document.createElement(isYou ? "button" : "div");
    el.className = "seat";
    el.dataset.seat = member.id;
    if (isYou) {
      (el as HTMLButtonElement).type = "button";
      el.title = "Change your shape";
      el.setAttribute("aria-label", "You: change your shape");
    }
    seatColours(el, member);
    const avatar = document.createElement("span");
    avatar.className = "seat-avatar";
    const { svg, view } = shapeSvg(member.shape);
    const initial = document.createElement("span");
    initial.className = "seat-initial";
    initial.textContent = member.name[0];
    avatar.append(svg, initial);
    const name = document.createElement("span");
    name.className = "seat-name";
    name.textContent = member.name;
    el.append(avatar, name);
    audienceRow.append(el);

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    seatColours(bubble, member);
    bubble.innerHTML =
      '<span class="bubble-name"></span><span class="bubble-text"></span>';
    bubble.querySelector(".bubble-name")!.textContent = member.name;
    bubbleLayer.append(bubble);

    seats.set(member.id, { member, el, view, bubble, talkTimer: 0 });
  }

  // Clicking your own shape gives you the next one.
  const you = seats.get("you")!;
  you.el.addEventListener("click", () => {
    you.member.shape = nextYourShape(you.member.shape);
    you.member.talk = talkShape(you.member.shape);
    you.view.morphTo(you.member.shape, 600);
    renderShapeEverywhere("you");
  });

  // While a member talks, their shape morphs back and forth.
  function startTalking(seat: Seat) {
    seat.el.classList.add("talking");
    window.clearInterval(seat.talkTimer);
    if (reducedMotion()) return;
    let alt = true;
    seat.view.morphTo(seat.member.talk, 380);
    seat.talkTimer = window.setInterval(() => {
      alt = !alt;
      seat.view.morphTo(alt ? seat.member.talk : seat.member.shape, 380);
    }, 420);
  }
  function stopTalking(seat: Seat) {
    seat.el.classList.remove("talking");
    window.clearInterval(seat.talkTimer);
    seat.view.morphTo(seat.member.shape, 500);
  }

  // Bubbles sit above their member's shape, kept inside the stage, with the
  // tail still pointing at the shape.
  function placeBubble(seat: Seat) {
    const s = stage.getBoundingClientRect();
    const a = seat.el.querySelector(".seat-avatar")!.getBoundingClientRect();
    const x = a.left + a.width / 2 - s.left;
    const half = seat.bubble.offsetWidth / 2;
    const cx = Math.min(s.width - half - 4, Math.max(half + 4, x));
    seat.bubble.style.setProperty("--x", `${cx}px`);
    seat.bubble.style.setProperty("--y", `${s.bottom - a.top + 14}px`);
    seat.bubble.style.setProperty("--tail-x", `calc(50% + ${x - cx}px)`);
  }
  const resize = new ResizeObserver(() => {
    for (const seat of seats.values()) {
      if (seat.bubble.classList.contains("show")) placeBubble(seat);
    }
  });
  resize.observe(stage);

  // ---------- riffs ----------
  const allRiffs = (): MyRiff[] =>
    [...(showRiffs ? film.riffs : []), ...mine].sort((a, b) => a.t - b.t);

  let tickEls: { el: HTMLElement; t: number }[] = [];
  function renderTicks() {
    if (!Number.isFinite(video.duration)) return;
    tickEls = allRiffs().map((riff) => {
      const el = document.createElement("span");
      el.className = riff.mine ? "tick tick--mine" : "tick";
      el.style.left = `${(riff.t / video.duration) * 100}%`;
      return { el, t: riff.t };
    });
    ticks.replaceChildren(...tickEls.map((tick) => tick.el));
  }

  const showing = new Map<SeatId, MyRiff | null>();
  function updateRiffs(t: number) {
    const current = new Map<SeatId, MyRiff>();
    for (const riff of allRiffs()) {
      if (t >= riff.t && t < riff.t + riffDuration(riff as Riff)) {
        current.set(riff.who, riff);
      }
    }
    for (const [who, seat] of seats) {
      const riff = current.get(who) ?? null;
      if (showing.get(who) === riff) continue;
      showing.set(who, riff);
      if (riff) {
        seat.bubble.querySelector(".bubble-text")!.textContent = riff.text;
        seat.bubble.classList.toggle("bubble--mine", !!riff.mine);
        placeBubble(seat);
        seat.bubble.classList.add("show");
        startTalking(seat);
      } else {
        const wasTalking = seat.el.classList.contains("talking");
        seat.bubble.classList.remove("show");
        stopTalking(seat);
        if (wasTalking && t >= 0) chuckle(who);
      }
    }
  }

  // After a riff lands, sometimes someone else laughs.
  function chuckle(speaker: SeatId) {
    if (reducedMotion() || Math.random() > 0.45) return;
    const others = [...seats.values()].filter(
      (s) =>
        s.member.id !== speaker &&
        s.member.id !== "you" &&
        !s.el.classList.contains("talking"),
    );
    const seat = others.length ? pick(others) : null;
    if (!seat) return;
    seat.el.classList.add("chuckle");
    window.setTimeout(() => seat.el.classList.remove("chuckle"), 900);
  }

  // ---------- riff writer ----------
  let writeAt = 0;
  let resumeAfterWrite = false;
  let writeAs: SeatId = "you";
  const writerText = $<MdOutlinedTextField>("[data-writer-text]");
  const whoGroup = $<HTMLElement>("[data-writer-who]");
  const whoButtons = new Map<SeatId, HTMLButtonElement>();
  for (const member of members) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("role", "radio");
    button.setAttribute("aria-label", member.name);
    button.title = member.name;
    seatColours(button, member);
    button.append(shapeSvg(member.shape).svg);
    button.addEventListener("click", () => chooseWriter(member.id));
    whoGroup.append(button);
    whoButtons.set(member.id, button);
  }
  function chooseWriter(id: SeatId) {
    writeAs = id;
    for (const [who, button] of whoButtons) {
      button.setAttribute("aria-checked", String(who === id));
      button.tabIndex = who === id ? 0 : -1;
    }
  }
  chooseWriter("you");
  // Arrow keys move between the shapes, as in any radio group.
  whoGroup.addEventListener("keydown", (event) => {
    const ids = [...whoButtons.keys()];
    const step =
      event.key === "ArrowRight" || event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowLeft" || event.key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = ids[(ids.indexOf(writeAs) + step + ids.length) % ids.length];
    chooseWriter(next);
    whoButtons.get(next)!.focus();
  });

  // Your shape appears in a few places; keep them all in step.
  const infoList = document.querySelector<HTMLElement>("[data-members]");
  function renderShapeEverywhere(id: SeatId) {
    const member = memberById.get(id)!;
    whoButtons.get(id)?.replaceChildren(shapeSvg(member.shape).svg);
    infoList
      ?.querySelector(`[data-member="${id}"] svg`)
      ?.replaceWith(shapeSvg(member.shape).svg);
  }
  if (infoList) {
    infoList.replaceChildren(
      ...members.map((member) => {
        const li = document.createElement("li");
        li.dataset.member = member.id;
        seatColours(li, member);
        const name = document.createElement("strong");
        name.textContent = member.name;
        const blurb = document.createElement("span");
        blurb.textContent = member.blurb;
        li.append(shapeSvg(member.shape).svg, name, blurb);
        return li;
      }),
    );
  }

  function updateMineCount() {
    $<HTMLElement>("[data-mine-count]").textContent =
      `${mine.length} ${mine.length === 1 ? "riff" : "riffs"}`;
  }
  function saveMine() {
    localStorage.setItem(
      storageKey,
      JSON.stringify(mine.map(({ mine: _, ...riff }) => riff)),
    );
    updateMineCount();
    renderTicks();
    showing.clear();
  }
  function openWriter() {
    writeAt = Math.round(video.currentTime * 10) / 10;
    resumeAfterWrite = session.getState().playing;
    if (resumeAfterWrite) {
      session.dispatch({ type: "pause", position: video.currentTime });
    }
    $<HTMLElement>("[data-writer-time]").textContent = formatTime(writeAt);
    writer.hidden = false;
    root.dataset.writing = "true";
    requestAnimationFrame(() => writerText.focus());
  }
  function closeWriter() {
    if (writer.hidden) return;
    // Hand focus back, or keys would go to the hidden text field.
    if (writer.contains(document.activeElement)) {
      $<HTMLElement>('[data-action="write"]').focus();
    }
    writer.hidden = true;
    delete root.dataset.writing;
    writerText.value = "";
    if (resumeAfterWrite) {
      session.dispatch({ type: "play", position: video.currentTime });
    }
  }
  writer.addEventListener("submit", (event) => {
    event.preventDefault();
    if (writer.hidden) return;
    const text = writerText.value.trim();
    if (!text) return;
    mine.push({ t: writeAt, who: writeAs, text, mine: true });
    mine.sort((a, b) => a.t - b.t);
    saveMine();
    closeWriter();
  });
  writerText.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      writer.requestSubmit();
    }
  });
  function exportMine() {
    const lines = mine.map(
      ({ t, who, text }) => `  ${JSON.stringify({ t, who, text })},`,
    );
    const blob = new Blob([`[\n${lines.join("\n")}\n]\n`], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${film.id}-riffs.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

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
    for (const tickEl of tickEls) {
      const past = tickEl.t <= t;
      if (tickEl.el.classList.contains("past") !== past) {
        tickEl.el.classList.toggle("past", past);
      }
    }
    updateRiffs(root.dataset.state === "show" ? t : -1);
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
        (s) => !s.el.classList.contains("talking"),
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
  const riffsChip = $<MdFilterChip>('[data-action="riffs"]');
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
    riffs: () => {
      showRiffs = !showRiffs;
      riffsChip.selected = showRiffs;
      renderTicks();
    },
    effects: () => {
      showEffects = !showEffects;
      effectsChip.selected = showEffects;
      root.dataset.effects = String(showEffects);
    },
    write: () => (writer.hidden ? openWriter() : closeWriter()),
    "write-cancel": closeWriter,
    export: exportMine,
    "clear-mine": () => {
      if (!mine.length || !confirm("Delete all of your riffs for this film?"))
        return;
      mine = [];
      saveMine();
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
    if ((event.target as Element).closest("[data-action], .writer, .lobby"))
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
    if (typing) {
      if (event.key === "Escape") closeWriter();
      return;
    }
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
      c: actions.riffs,
      e: actions.effects,
      r: actions.write,
      Escape: () => {
        closeWriter();
        root.classList.remove("theater--max");
      },
    };
    const run = keys[event.key];
    if (!run) return;
    event.preventDefault();
    run();
    wake();
  };
  document.addEventListener("keydown", onKey);

  updateMineCount();
  if (video.readyState >= 1) onMeta();
  return () => {
    cancelAnimationFrame(frame);
    stopLeader();
    timers.forEach((timer) => window.clearInterval(timer));
    window.clearInterval(loadingTimer);
    for (const seat of seats.values()) window.clearInterval(seat.talkTimer);
    resize.disconnect();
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

// The brand mark: a shape that blooms on hover.
const brand = document.querySelector<HTMLElement>("[data-brand]");
if (brand) {
  const { svg, view } = shapeSvg("cookie9");
  brand.append(svg);
  const link = brand.closest("a")!;
  link.addEventListener("mouseenter", () => view.morphTo("sunny", 500));
  link.addEventListener("mouseleave", () => view.morphTo("cookie9", 500));
}

// Pick the film from ?film=<id>, falling back to the first one.
const filmId = new URLSearchParams(location.search).get("film");
const film = FILMS.find((f) => f.id === filmId) ?? FILMS[0];
document.title = `${film.title} · mystery`;
for (const el of document.querySelectorAll<HTMLElement>("[data-about]")) {
  const key = el.dataset.about as keyof Film;
  if (el instanceof HTMLAnchorElement) el.href = String(film[key]);
  else el.textContent = String(film[key]);
}
initTheater(document.querySelector<HTMLElement>("[data-theater]")!, film);
