// The theater page: wires the markup in index.html to a film from films.ts.
// Playback goes through a Session (see playback.ts) so a watch party can
// replace the solo session later.
import "./theater.css";
import "./page.css";
import {
  FILMS,
  riffDuration,
  type Film,
  type Riff,
  type Speaker,
} from "./films";
import { LocalSession, attachVideo } from "./playback";

type MyRiff = Riff & { mine?: boolean };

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

function initTheater(root: HTMLElement, film: Film): () => void {
  const $ = <T extends Element>(selector: string) =>
    root.querySelector(selector) as T;
  const video = $<HTMLVideoElement>("video");
  const seek = $<HTMLInputElement>("[data-seek]");
  const volume = $<HTMLInputElement>("[data-volume]");
  const timeEl = $<HTMLElement>("[data-time]");
  const durationEl = $<HTMLElement>("[data-duration]");
  const ticks = $<HTMLElement>("[data-ticks]");
  const status = $<HTMLElement>("[data-status]");
  const grain = $<HTMLCanvasElement>(".fx-grain");
  const dust = $<HTMLElement>(".fx-dust");
  const writer = $<HTMLFormElement>("[data-writer]");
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
        ? saved.map((r: Riff) => ({ ...r, mine: true }))
        : [];
    } catch {
      return [];
    }
  };
  let mine = loadMine();
  let showRiffs = true;
  let showEffects = true;

  const session = new LocalSession();
  const detach = attachVideo(video, session, {
    onBlocked: () => showStatus("Press play to start the film."),
  });

  // ---------- status line (loading, errors) ----------
  function showStatus(text: string | null) {
    status.hidden = !text;
    if (text) status.textContent = text;
  }

  // ---------- lobby ----------
  function start() {
    root.dataset.state = "show";
    // Play straight away, inside the click, so the browser allows sound.
    // The film opens on black, which covers the curtains opening.
    session.dispatch({ type: "play", position: video.currentTime });
  }

  // ---------- transport ----------
  const toggle = () => {
    if (root.dataset.state === "lobby") return start();
    const { playing } = session.getState();
    session.dispatch({
      type: playing ? "pause" : "play",
      position: video.currentTime,
    });
  };
  const seekTo = (position: number) => {
    const end = Number.isFinite(video.duration) ? video.duration : Infinity;
    session.dispatch({
      type: "seek",
      position: Math.min(end, Math.max(0, position)),
    });
  };
  const unsubscribe = session.subscribe((state) => {
    root.dataset.playing = String(state.playing);
    $<HTMLElement>('[data-action="toggle"]').setAttribute(
      "aria-label",
      state.playing ? "Pause" : "Play",
    );
    if (state.playing) showStatus(null);
  });

  const onMeta = () => {
    seek.max = String(video.duration);
    durationEl.textContent = formatTime(video.duration);
    renderTicks();
  };
  const onWaiting = () => showStatus("Threading the reel…");
  const onPlaying = () => showStatus(null);
  const onError = () =>
    showStatus("The film couldn't be loaded from the Internet Archive.");
  video.addEventListener("loadedmetadata", onMeta);
  video.addEventListener("waiting", onWaiting);
  video.addEventListener("playing", onPlaying);
  video.addEventListener("error", onError);

  let scrubbing = false;
  seek.addEventListener("input", () => {
    scrubbing = true;
    timeEl.textContent = formatTime(Number(seek.value));
  });
  seek.addEventListener("change", () => {
    scrubbing = false;
    seekTo(Number(seek.value));
  });
  volume.addEventListener("input", () => {
    video.volume = Number(volume.value);
    video.muted = video.volume === 0;
    root.dataset.muted = String(video.muted);
  });

  // ---------- riffs ----------
  const allRiffs = (): MyRiff[] =>
    [...(showRiffs ? film.riffs : []), ...mine].sort((a, b) => a.t - b.t);

  function renderTicks() {
    if (!Number.isFinite(video.duration)) return;
    ticks.replaceChildren(
      ...allRiffs().map((riff) => {
        const tick = document.createElement("span");
        tick.className = riff.mine ? "tick tick--mine" : "tick";
        tick.style.left = `${(riff.t / video.duration) * 100}%`;
        return tick;
      }),
    );
  }

  const bubbles = new Map<string, HTMLElement>();
  root.querySelectorAll<HTMLElement>("[data-bubble]").forEach((el) => {
    bubbles.set(el.dataset.bubble!, el);
  });
  const riders = new Map<string, SVGGElement>();
  root.querySelectorAll<SVGGElement>("[data-rider]").forEach((el) => {
    riders.set(el.dataset.rider!, el);
  });
  const showing = new Map<string, MyRiff | null>();

  function updateRiffs(t: number) {
    const current = new Map<Speaker, MyRiff>();
    for (const riff of allRiffs()) {
      if (t >= riff.t && t < riff.t + riffDuration(riff)) {
        current.set(riff.who, riff);
      }
    }
    for (const [who, bubble] of bubbles) {
      const riff = current.get(who as Speaker) ?? null;
      if (showing.get(who) === riff) continue;
      showing.set(who, riff);
      if (riff) {
        bubble.querySelector(".bubble-text")!.textContent = riff.text;
        bubble.classList.toggle("bubble--mine", !!riff.mine);
      }
      bubble.classList.toggle("show", !!riff);
      riders.get(who)?.classList.toggle("talking", !!riff);
    }
  }

  // ---------- riff writer ----------
  let writeAt = 0;
  let resumeAfterWrite = false;
  const writerText = $<HTMLInputElement>("[data-writer-text]");
  const writerWho = $<HTMLSelectElement>("[data-writer-who]");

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
    writerText.focus();
  }
  function closeWriter() {
    writer.hidden = true;
    writerText.value = "";
    if (resumeAfterWrite) {
      session.dispatch({ type: "play", position: video.currentTime });
    }
  }
  writer.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = writerText.value.trim();
    if (!text) return;
    mine.push({
      t: writeAt,
      who: writerWho.value as Speaker,
      text,
      mine: true,
    });
    mine.sort((a, b) => a.t - b.t);
    saveMine();
    closeWriter();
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

  // ---------- projector effects ----------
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
      seek.style.setProperty("--progress", `${pct}%`);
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
  drawGrain(performance.now());
  frame = requestAnimationFrame(tick);

  // Now and then, someone shifts in their seat.
  const fidget = window.setInterval(() => {
    if (reducedMotion() || !session.getState().playing) return;
    const idle = [...riders.values()].filter(
      (r) => !r.classList.contains("talking"),
    );
    const rider = idle[Math.floor(Math.random() * idle.length)];
    if (!rider) return;
    rider.classList.add("fidget");
    window.setTimeout(() => rider.classList.remove("fidget"), 1600);
  }, 5000);

  // ---------- full screen ----------
  function toggleFullscreen() {
    if (document.fullscreenEnabled) {
      if (document.fullscreenElement) document.exitFullscreen();
      else root.requestFullscreen().catch(() => {});
    } else {
      // iPhone Safari can only full-screen a bare <video>, which would
      // drop the overlay, so fill the window instead.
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
  const setPressed = (action: string, on: boolean) =>
    $<HTMLElement>(`[data-action="${action}"]`).setAttribute(
      "aria-pressed",
      String(on),
    );
  const actions: Record<string, () => void> = {
    start,
    toggle,
    mute: () => {
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) video.volume = 1;
      volume.value = video.muted ? "0" : String(video.volume);
      root.dataset.muted = String(video.muted);
    },
    riffs: () => {
      showRiffs = !showRiffs;
      setPressed("riffs", showRiffs);
      renderTicks();
    },
    effects: () => {
      showEffects = !showEffects;
      root.dataset.effects = String(showEffects);
      setPressed("effects", showEffects);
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
  // Clicking the picture plays and pauses, like most players.
  $<HTMLElement>(".picture").addEventListener("click", toggle);

  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, select, textarea") && target !== seek) {
      if (event.key === "Escape") closeWriter();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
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
      Escape: () => root.classList.remove("theater--max"),
    };
    const run = keys[event.key];
    if (!run || (target.closest("button") && event.key === " ")) return;
    event.preventDefault();
    run();
    wake();
  };
  document.addEventListener("keydown", onKey);

  updateMineCount();
  if (video.readyState >= 1) onMeta();
  return () => {
    cancelAnimationFrame(frame);
    window.clearInterval(fidget);
    window.clearTimeout(idleTimer);
    document.removeEventListener("keydown", onKey);
    unsubscribe();
    detach();
    video.pause();
    video.removeAttribute("src");
    video.load();
  };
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
