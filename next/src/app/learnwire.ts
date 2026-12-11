// The guide's wiring (`dec_learn_guide`): it reads the page into facts each picture, says which actions they show, keeps what the person has learned (in the browser's storage), picks the one tag to show, and tells `ui/guidedraw.ts` what to draw.
// It changes nothing in the app but one thing the person asked for: it says (`notify`) when they choose a way of working that has no tips yet.
import type { ActionId, Facts } from "../learn/facts.ts";
import { NOTHING, observe } from "../learn/facts.ts";
import { ENVS, lessonsFor, type Env, type Lesson } from "../learn/lessons.ts";
import { did as didP, fresh, known, learnedCount, load, pick, save, setMark, skip, teachable, type Progress } from "../learn/progress.ts";
import { createGuideDraw } from "../ui/guidedraw.ts";
import { createTargets, type TargetParts } from "./learntargets.ts";
import { menuItems } from "../interaction/menuitems.ts";
import type { MenuItem } from "../ui/menu.ts";
import type { Intents } from "../view/input.ts";
import type { ViewState } from "../view/view.ts";
import type { NoticeOptions } from "../interaction/notices.ts";
import { settings } from "../settings.ts";

const L = settings.learn;

export interface LearnParts extends TargetParts {
  host: HTMLElement;
  /** the facts of this picture (`learn/facts.ts`), read from the controllers */
  facts(): Facts;
  view(): ViewState;
  notify(text: string, o?: NoticeOptions): unknown;
}

export function createLearn(p: LearnParts) {
  const params = new URLSearchParams(location.search),
    store = (() => {
      try {
        return localStorage;
      } catch {
        return null;
      }
    })();
  let progress: Progress = params.get("learn") === "reset" ? fresh() : load(store?.getItem(L.storageKey) ?? null);
  // `?learn=off` and `?learn=on` say it outright; a page driven by a script (the page checks) has the guide off unless it asks for it, so the card and the tags are not in front of what the script clicks
  if (params.get("learn") === "off" || (navigator.webdriver === true && params.get("learn") !== "on" && params.get("learn") !== "reset"))
    progress = { ...progress, on: false };
  else if (params.get("learn") === "on") progress = { ...progress, on: true };
  let saved = progress,
    prev: Facts | null = null,
    current: Lesson | null = null,
    shownAt = 0,
    thanks: { lesson: Lesson; until: number } | null = null,
    gapUntil = 0,
    lastActivity = 0,
    down = false,
    asking = false;
  const list = (): readonly Lesson[] => lessonsFor(progress.env ?? "mouse");
  for (const ev of ["pointerdown", "keydown", "wheel"] as const)
    addEventListener(ev, () => (lastActivity = performance.now()), { capture: true, passive: true });
  addEventListener("pointerdown", () => (down = true), { capture: true, passive: true });
  for (const ev of ["pointerup", "pointercancel", "blur"] as const) addEventListener(ev, () => (down = false), { capture: true, passive: true });
  const ringOf = (level: string): MenuItem[] => {
    const all = menuItems(false);
    return level === "root" ? all : (all.find((i) => i.id === level)?.children ?? []);
  };
  const draw = createGuideDraw(
    p.host,
    { ring: ringOf },
    {
      skip() {
        if (!current) return;
        progress = skip(progress, current.id);
        gapUntil = performance.now() + L.afterSkipMs;
        current = null;
      },
      moved: (at) => {
        progress = { ...progress, tag: at };
      },
      pause() {
        if (progress.env === null) {
          asking = true;
          progress = { ...progress, paused: false };
        } else progress = { ...progress, paused: !progress.paused };
      },
      mark: (k) => {
        progress = setMark(progress, list(), k);
        current = null;
        thanks = null;
        if (progress.paused && k < teachable(list()).length) progress = { ...progress, paused: false }; // (a mark moved is a wish to learn from there)
      },
      chooseEnv(env) {
        const built = ENVS.find((e) => e.id === env)?.built ?? false;
        asking = false;
        progress = { ...progress, env, paused: !built };
        if (!built) p.notify(`The tips for ${ENVS.find((e) => e.id === env)?.label.toLowerCase()} are not written yet. Choose Mouse in the bar to see the mouse tips.`, { ttl: 7000 });
      },
      changeEnv() {
        asking = true;
        progress = { ...progress, env: null };
      },
      later() {
        asking = false;
        progress = { ...progress, paused: true };
      },
    },
  );
  const resolve = createTargets(p);
  const guess = (): Env => (matchMedia?.("(pointer: coarse)").matches ? "touch" : "mouse");
  const strength = (now: number) =>
    L.pulseLow + (L.pulseHigh - L.pulseLow) * (0.5 - 0.5 * Math.cos((2 * Math.PI * now) / L.pulseMs));

  /** something the person did */
  function did(action: ActionId): void {
    progress = didP(progress, list(), action);
  }
  return {
    on: (): boolean => progress.on,
    did,
    /** the "..." menu's Learn mode */
    toggle(): void {
      progress = { ...progress, on: !progress.on, paused: false };
      current = null;
      thanks = null;
    },
    /** the page's intents with the ones the guide waits for said on the way (a drag of the view, a wheel, a click on a pane) */
    tap(i: Intents): Intents {
      let orbit = 0,
        pan = 0,
        zoom = 0;
      const turn = (n: number, kind: "view.orbit" | "view.pan") => {
        if (n > L.scrollPx) did(kind);
      };
      return {
        ...i,
        orbit: (dx, dy) => {
          i.orbit(dx, dy);
          orbit += Math.hypot(dx, dy);
          turn(orbit, "view.orbit");
        },
        pan: (dx, dy) => {
          i.pan(dx, dy);
          pan += Math.hypot(dx, dy);
          turn(pan, "view.pan");
        },
        zoom: (factor, x, y) => {
          i.zoom(factor, x, y);
          zoom += Math.abs(Math.log(factor));
          if (zoom > L.zoomLog) did("view.zoom");
        },
        gesture: (dx, dy, factor, x, y) => {
          i.gesture(dx, dy, factor, x, y);
          pan += Math.hypot(dx, dy);
          zoom += Math.abs(Math.log(factor));
          turn(pan, "view.pan");
          if (zoom > L.zoomLog) did("view.zoom");
        },
        click: (x, y, count) => {
          const before = p.view();
          i.click(x, y, count);
          const after = p.view();
          if (count === 1 && after !== before && after.go !== null && after.go !== before.go) did("plane.chosen"); // (a click on a pane turns the view straight to its plane)
        },
      };
    },
    /** each picture */
    frame(now: number): void {
      const facts = p.facts();
      for (const a of observe(prev, facts)) did(a);
      prev = facts;
      progress = known(progress, list(), facts);
      if (progress !== saved) {
        saved = progress;
        try {
          store?.setItem(L.storageKey, save(progress));
        } catch {
          /* the storage is full or not allowed: the guide goes on without remembering */
        }
      }
      if (!progress.on) {
        draw.bar(null);
        draw.tag(null, false);
        draw.pulse([], 0);
        draw.ask(false, guess(), progress.env);
        current = null;
        return;
      }
      const lessons = list(),
        total = teachable(lessons).length;
      draw.bar({ paused: progress.paused, env: progress.env, done: learnedCount(progress, lessons), total, names: teachable(lessons).map((l) => l.name) });
      // not asked yet how the person works: ask once, after a moment, unless they put it off
      const ask = progress.env === null && (asking || (!progress.paused && now > 1500));
      draw.ask(ask, guess(), progress.env);
      if (ask || progress.paused || !lessons.length) {
        draw.tag(null, false);
        draw.pulse([], 0);
        current = null;
        thanks = null;
        return;
      }
      const want = pick(progress, lessons, facts);
      if (current && want?.id !== current.id) {
        if (progress.learned.includes(current.id)) {
          thanks = { lesson: current, until: now + L.thanksMs };
          gapUntil = thanks.until + L.afterDoneMs;
        }
        current = null;
      }
      if (thanks && now > thanks.until) thanks = null;
      if (!current && !thanks && want && now >= gapUntil && now - lastActivity >= L.quietMs && !down && !facts.busy) {
        current = want;
        shownAt = now;
      }
      const shown = thanks?.lesson ?? current;
      draw.tag(shown ? { id: shown.id, title: shown.title, say: shown.say, demo: shown.demo, thanks: !!thanks, at: progress.tag } : null, !!shown);
      draw.stage(now - shownAt);
      let shapes: ReturnType<typeof resolve> = [];
      if (current && !thanks && now - shownAt > 350)
        for (const t of current.target ?? []) {
          shapes = resolve(t);
          if (shapes.length) break;
        }
      draw.pulse(shapes, strength(now));
    },
  };
}
export { NOTHING };
