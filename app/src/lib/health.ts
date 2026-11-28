/* Sleep and phone-free workouts, from data the iPhone Shortcuts post to the Sheet (S.hlog, read-only here).
   Web apps can't read Apple Health or Screen Time, so the Shortcuts send:
   - sleep samples from Apple Health (the Ultrahuman ring writes sleep there), every morning;
   - an event each time a chosen distracting app opens or closes, and when the workout Focus turns on or off. */
import type { HLog, SleepCfg, State, Workout } from "./model";
import { addDays, timeToMin, ymd } from "./date";

export const SLEEP_DEFAULT: SleepCfg = { wake: "07:00", goal: 7.5, tol: 15 };
/** Wake target is shared with the Dashboard clock (settings.wake); goal and leeway live in settings.sleepCfg. */
export const sleepCfg = (S: State): SleepCfg => ({ ...SLEEP_DEFAULT, ...(S.settings.sleepCfg || {}), wake: S.settings.wake || SLEEP_DEFAULT.wake });

type Span = [number, number];
/** Apple Health sleep values: text ("In Bed", "Core", "Deep", "REM", "Awake", "Asleep"…) or HealthKit numbers (0 in bed, 2 awake, else asleep). */
export function stage(v: string): "inbed" | "awake" | "asleep" {
  const t = String(v).trim().toLowerCase();
  if (t === "0" || /in ?bed/.test(t)) return "inbed";
  if (t === "2" || /awake/.test(t)) return "awake";
  return "asleep";
}
function union(spans: Span[]): Span[] {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]); const out: Span[] = [];
  for (const sp of s) { const l = out[out.length - 1]; if (l && sp[0] <= l[1]) l[1] = Math.max(l[1], sp[1]); else out.push([...sp] as Span); }
  return out;
}
const total = (s: Span[]) => s.reduce((n, [a, b]) => n + (b - a), 0);

export type Night = {
  date: string;        // the morning you woke up (local date)
  bed: number; wake: number; // ms: first and last moment asleep
  asleep: number;      // minutes actually asleep (overlapping sources counted once)
  inBed?: number;      // minutes in bed, when the source records it
  wakeDiff: number;    // minutes vs target wake time: + is late (overslept), − is early
  sleepDiff: number;   // minutes vs sleep goal: − is short (undersleep), + is long
  wakeOk: boolean; sleepOk: boolean;
};

/** One main sleep per morning: asleep spans joined when the gap is under 90 min; the longest block ending that morning wins (naps ignored). */
export function nights(h: HLog, cfg: SleepCfg): Night[] {
  const asleep: Span[] = [], inbed: Span[] = [];
  for (const [a, b, v] of h.sleep || []) {
    const s = Date.parse(a), e = Date.parse(b); if (!(e > s) || e - s > 20 * 3600e3) continue;
    const k = stage(v); if (k === "asleep") asleep.push([s, e]); else if (k === "inbed") inbed.push([s, e]);
  }
  const blocks: Span[][] = [];
  for (const sp of union(asleep)) { const l = blocks[blocks.length - 1]; if (l && sp[0] - l[l.length - 1][1] < 90 * 60e3) l.push(sp); else blocks.push([sp]); }
  const byDay = new Map<string, Night>();
  const target = timeToMin(cfg.wake) ?? 420;
  const bedU = union(inbed);
  for (const b of blocks) {
    const bed = b[0][0], wake = b[b.length - 1][1], mins = Math.round(total(b) / 60e3);
    if (mins < 120) continue; // a nap
    const w = new Date(wake); const date = ymd(w);
    const wm = w.getHours() * 60 + w.getMinutes();
    if (wm > 16 * 60) continue; // ended in the evening: not a night's sleep
    const ib = bedU.filter(([a, z]) => z > bed - 3 * 3600e3 && a < wake + 3 * 3600e3);
    const n: Night = { date, bed, wake, asleep: mins, inBed: ib.length ? Math.round(total(ib) / 60e3) : undefined,
      wakeDiff: wm - target, sleepDiff: mins - Math.round(cfg.goal * 60), wakeOk: false, sleepOk: false };
    n.wakeOk = Math.abs(n.wakeDiff) <= cfg.tol; n.sleepOk = n.sleepDiff >= -cfg.tol;
    const prev = byDay.get(date); if (!prev || prev.asleep < n.asleep) byDay.set(date, n);
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}
/** Mornings in a row (up to today) you woke within the tolerance of the target. A missing morning breaks it, except today before data arrives. */
export function wakeStreak(ns: Night[], today: string) {
  const m = new Map(ns.map((n) => [n.date, n])); let d = m.has(today) ? today : addDays(today, -1), n = 0;
  while (m.get(d)?.wakeOk) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------- phone-free workouts ---------- */
export type Win = { id: string; start: number; end: number; name: string; live: boolean; source: "planner" | "focus" };
export type Flow = Win & { checks: number; screenMin: number; apps: string[]; free: boolean; pct: number };

/** Workout windows: workouts logged in the planner, plus time the workout Focus was on. Overlaps merge into the planner workout. */
export function workoutWindows(S: State, now = Date.now()): Win[] {
  const ws: Win[] = [];
  const add = (w: Workout, live: boolean) => { const s = Date.parse(w.start), e = live ? now : Date.parse(w.end || ""); if (e > s) ws.push({ id: w.id, start: s, end: e, name: w.name, live, source: "planner" }); };
  S.workouts.forEach((w) => w.end && add(w, false));
  if (S.gym.active) add(S.gym.active, true);
  let on: number | null = null, name = "";
  for (const [at, k, app] of (S.hlog.ev || []).slice().sort((a, b) => a[0].localeCompare(b[0]))) {
    const t = Date.parse(at);
    if (k === "focus-on") { if (on == null) { on = t; name = app || "Workout focus"; } }
    else if (k === "focus-off" && on != null) { pushFocus(ws, on, t, name); on = null; }
  }
  if (on != null && now - on < 4 * 3600e3) pushFocus(ws, on, now, name, true);
  return ws.sort((a, b) => b.start - a.start);
}
function pushFocus(ws: Win[], s: number, e: number, name: string, live = false) {
  if (e - s < 5 * 60e3) return;
  const hit = ws.find((w) => w.source === "planner" && s < w.end && e > w.start);
  if (hit) { hit.start = Math.min(hit.start, s); hit.end = Math.max(hit.end, e); hit.live = hit.live || live; return; }
  ws.push({ id: "f" + s, start: s, end: e, name: name + " (Focus)", live, source: "focus" });
}

/** What the phone did inside one window: app opens, minutes in those apps (open→close, capped at the window, 15 min if no close came). */
export function flowOf(w: Win, ev: HLog["ev"]): Flow {
  const list = (ev || []).filter((e) => e[1] === "open" || e[1] === "close").map((e) => ({ t: Date.parse(e[0]), k: e[1], app: e[2] || "an app" })).sort((a, b) => a.t - b.t);
  let checks = 0, ms = 0; const apps = new Set<string>();
  list.forEach((e, i) => {
    if (e.k !== "open" || e.t < w.start || e.t > w.end) return;
    checks++; apps.add(e.app);
    const close = list.slice(i + 1).find((x) => x.app === e.app);
    const end = Math.min(w.end, close ? close.t : e.t + 15 * 60e3, e.t + 60 * 60e3);
    ms += Math.max(30e3, end - e.t);
  });
  const len = Math.max(1, w.end - w.start), screenMin = Math.round(ms / 60e3);
  return { ...w, checks, screenMin, apps: [...apps], free: checks === 0, pct: Math.max(0, Math.round(100 - (ms / len) * 100)) };
}
export const flows = (S: State, now = Date.now()) => workoutWindows(S, now).map((w) => flowOf(w, S.hlog.ev));
export function freeStreak(fs: Flow[]) { let n = 0; for (const f of fs) { if (f.live) continue; if (!f.free) break; n++; } return n; }
/** Phone events have arrived at least once, so a "phone-free" result means something. */
export const phoneTracking = (S: State) => (S.hlog.ev || []).some((e) => e[1] === "open" || e[1] === "close");
