/* Body data hub: every measured number about the body, from Apple Health (via the iPhone Shortcut → Apps Script
   `metrics` action → S.hlog.q, read-only) plus readings typed in by hand (S.fitlog.body, for the FitDays numbers
   Apple Health has no place for, like muscle mass and bone mass).

   Devices don't talk to the planner directly. They all write to Apple Health and the Shortcut forwards it:
   - Ultrahuman ring → sleep, heart rate, HRV, temperature, steps
   - FitDays scale → weight, BMI, body fat %, lean body mass (the rest by hand)
   - iPhone → steps, distance, flights
   - Google Fitbit Air (planned) → Google Health app → Apple Health → same Shortcut, nothing new to build */
import type { State } from "./model";
import { addDays, todayStr } from "./date";

export type Group = "body" | "heart" | "activity";
/** sum: daily total (steps). avg: daily mean (heart rate). last: the day's last reading (weight). */
export type Agg = "sum" | "avg" | "last";
export type Metric = {
  key: string; label: string; short?: string; unit: string; group: Group; agg: Agg; dp: number;
  /** Apple Health / HealthKit names that land here, slugged the same way as Code.gs slug_(). */
  hk?: string[];
  /** Field name in a hand-typed reading (S.fitlog.body). */
  manual?: string;
  /** +1 if up is good, −1 if down is good, 0 neutral. */
  good?: -1 | 0 | 1;
  hint?: string;
};

export const METRICS: Metric[] = [
  // body composition
  { key: "weight", label: "Weight", unit: "kg", group: "body", agg: "last", dp: 1, hk: ["weight", "body_mass"], manual: "kg", good: 0 },
  { key: "bmi", label: "BMI", unit: "", group: "body", agg: "last", dp: 1, hk: ["body_mass_index", "bmi"], manual: "bmi", good: 0 },
  { key: "fat", label: "Body fat", unit: "%", group: "body", agg: "last", dp: 1, hk: ["body_fat_percentage", "body_fat"], manual: "fat", good: -1 },
  { key: "lean", label: "Lean mass", unit: "%", group: "body", agg: "last", dp: 1, manual: "lean", good: 1, hint: "Lean body mass ÷ weight. Your 90% target." },
  { key: "leankg", label: "Lean body mass", short: "Lean kg", unit: "kg", group: "body", agg: "last", dp: 1, hk: ["lean_body_mass"], good: 1 },
  { key: "muscle", label: "Muscle mass", unit: "kg", group: "body", agg: "last", dp: 1, manual: "muscle", good: 1, hint: "FitDays only. Apple Health has no muscle mass, so type it in." },
  { key: "skm", label: "Skeletal muscle", unit: "%", group: "body", agg: "last", dp: 1, manual: "skm", good: 1 },
  { key: "bone", label: "Bone mass", unit: "kg", group: "body", agg: "last", dp: 1, manual: "bone", good: 0 },
  { key: "water", label: "Body water", unit: "%", group: "body", agg: "last", dp: 1, manual: "water", good: 1 },
  { key: "visceral", label: "Visceral fat", unit: "", group: "body", agg: "last", dp: 0, manual: "visceral", good: -1 },
  { key: "subfat", label: "Subcutaneous fat", unit: "%", group: "body", agg: "last", dp: 1, manual: "subfat", good: -1 },
  { key: "protein", label: "Protein", unit: "%", group: "body", agg: "last", dp: 1, manual: "protein", good: 1 },
  { key: "bmr", label: "BMR", unit: "kcal", group: "body", agg: "last", dp: 0, manual: "bmr", good: 0 },
  { key: "age", label: "Metabolic age", unit: "yr", group: "body", agg: "last", dp: 0, manual: "age", good: -1 },
  // heart and vitals
  { key: "rhr", label: "Resting heart rate", short: "Resting HR", unit: "bpm", group: "heart", agg: "avg", dp: 0, hk: ["resting_heart_rate"], good: -1 },
  { key: "hrv", label: "Heart rate variability", short: "HRV", unit: "ms", group: "heart", agg: "avg", dp: 0, hk: ["heart_rate_variability", "heart_rate_variability_sdnn"], good: 1 },
  { key: "hr", label: "Heart rate", unit: "bpm", group: "heart", agg: "avg", dp: 0, hk: ["heart_rate"], good: 0 },
  { key: "whr", label: "Walking heart rate", short: "Walking HR", unit: "bpm", group: "heart", agg: "avg", dp: 0, hk: ["walking_heart_rate_average"], good: -1 },
  { key: "vo2", label: "Cardio fitness (VO₂ max)", short: "VO₂ max", unit: "ml/kg/min", group: "heart", agg: "last", dp: 1, hk: ["vo2_max", "cardio_fitness"], good: 1 },
  { key: "spo2", label: "Blood oxygen", unit: "%", group: "heart", agg: "avg", dp: 0, hk: ["blood_oxygen", "oxygen_saturation", "blood_oxygen_saturation"], good: 1 },
  { key: "resp", label: "Respiratory rate", unit: "/min", group: "heart", agg: "avg", dp: 1, hk: ["respiratory_rate"], good: 0 },
  { key: "temp", label: "Body temperature", short: "Temperature", unit: "°C", group: "heart", agg: "avg", dp: 1, hk: ["body_temperature", "wrist_temperature", "apple_sleeping_wrist_temperature", "sleeping_wrist_temperature"], good: 0 },
  // activity
  { key: "steps", label: "Steps", unit: "", group: "activity", agg: "sum", dp: 0, hk: ["steps", "step_count"], good: 1 },
  { key: "active", label: "Active energy", unit: "kcal", group: "activity", agg: "sum", dp: 0, hk: ["active_energy", "active_energy_burned"], good: 1 },
  { key: "exmin", label: "Exercise minutes", short: "Exercise", unit: "min", group: "activity", agg: "sum", dp: 0, hk: ["exercise_minutes", "apple_exercise_time", "exercise_time"], good: 1 },
  { key: "dist", label: "Walking + running distance", short: "Distance", unit: "km", group: "activity", agg: "sum", dp: 1, hk: ["walking_running_distance", "walking_running_distance", "distance_walking_running"], good: 1 },
  { key: "flights", label: "Flights climbed", short: "Flights", unit: "", group: "activity", agg: "sum", dp: 0, hk: ["flights_climbed"], good: 1 },
  { key: "resting", label: "Resting energy", unit: "kcal", group: "activity", agg: "sum", dp: 0, hk: ["resting_energy", "basal_energy_burned"], good: 0 },
];
export const MET: Record<string, Metric> = Object.fromEntries(METRICS.map((m) => [m.key, m]));
const HK: Record<string, string> = {}; METRICS.forEach((m) => (m.hk || []).forEach((h) => (HK[h] = m.key)));
/** Apple Health slug (from Code.gs) → planner metric key. Unknown slugs stay as-is and show under "Other". */
export const metricOf = (slug: string) => HK[slug] || slug;

export type Reading = { id: string; date: string; [k: string]: any };
export type Point = { d: string; v: number; min?: number; max?: number; src: string[] };
type Agg5 = [number, number, number, number, number];

/** One value per day for a metric, Apple Health and hand-typed readings merged. A hand-typed value wins its day. */
export function series(S: State, key: string): Point[] {
  const m = MET[key]; const days = new Map<string, Point>();
  const q = S.hlog?.q || {};
  for (const slug in q) {
    if (metricOf(slug) !== key) continue;
    for (const day in q[slug]) {
      const bySrc = q[slug][day] as Record<string, Agg5>; const srcs = Object.keys(bySrc); if (!srcs.length) continue;
      const aggs = srcs.map((s) => bySrc[s]);
      let v: number;
      if (m?.agg === "sum") v = Math.max(...aggs.map((a) => a[1])); // two devices counting the same steps: take the larger, don't add
      else if (m?.agg === "last") v = aggs.reduce((n, a) => n + a[4], 0) / aggs.length;
      else { const n = aggs.reduce((x, a) => x + a[0], 0); v = aggs.reduce((x, a) => x + a[1], 0) / Math.max(1, n); }
      const p: Point = { d: day, v, min: Math.min(...aggs.map((a) => a[2])), max: Math.max(...aggs.map((a) => a[3])), src: srcs.map((s) => s || "Apple Health") };
      const prev = days.get(day);
      if (!prev) days.set(day, p);
      else if (m?.agg === "sum") { if (p.v > prev.v) days.set(day, { ...p, src: [...new Set([...prev.src, ...p.src])] }); }
      else days.set(day, { d: day, v: (prev.v + p.v) / 2, min: Math.min(prev.min ?? p.v, p.min ?? p.v), max: Math.max(prev.max ?? p.v, p.max ?? p.v), src: [...new Set([...prev.src, ...p.src])] });
    }
  }
  // Lean mass % from lean body mass ÷ weight, where both came from Health on the same day.
  if (key === "lean") {
    const w = new Map(series(S, "weight").map((p) => [p.d, p.v]));
    for (const p of series(S, "leankg")) { const kg = w.get(p.d); if (kg && !days.has(p.d)) days.set(p.d, { d: p.d, v: (p.v / kg) * 100, src: p.src }); }
  }
  if (m?.manual) for (const r of (S.fitlog?.body || []) as Reading[]) { const v = +r[m.manual]; if (r.date && r[m.manual] != null && r[m.manual] !== "" && isFinite(v) && v) days.set(r.date, { d: r.date, v, src: ["Typed in"] }); }
  return [...days.values()].sort((a, b) => a.d.localeCompare(b.d));
}

export type Latest = { m: Metric; p: Point; prev?: Point; delta?: number; series: Point[] };
/** Latest value and the change against the reading ~30 days earlier (or the earliest, if newer). */
export function latest(S: State, key: string, back = 30): Latest | null {
  const s = series(S, key); if (!s.length) return null; const p = s[s.length - 1];
  const from = addDays(p.d, -back); const prev = [...s].reverse().find((x) => x.d <= from) || (s.length > 1 ? s[0] : undefined);
  return { m: MET[key], p, prev, delta: prev && prev !== p ? p.v - prev.v : undefined, series: s };
}
/** Daily totals (steps etc.) only mean something for the day they're from; today's is still counting. */
export const isToday = (d: string) => d === todayStr();

/** Every source that has sent something, with the last day it did. */
export function sources(S: State) {
  const out = new Map<string, { name: string; last: string; metrics: Set<string> }>();
  const q = S.hlog?.q || {};
  for (const slug in q) for (const day in q[slug]) for (const s of Object.keys(q[slug][day])) {
    const name = s || "Apple Health"; const o = out.get(name) || { name, last: "", metrics: new Set<string>() };
    if (day > o.last) o.last = day; o.metrics.add(metricOf(slug)); out.set(name, o);
  }
  return [...out.values()].sort((a, b) => b.last.localeCompare(a.last));
}
/** Apple Health slugs we received but don't know what to do with (shown under "Other" so nothing is silently dropped). */
export const unknownSlugs = (S: State) => Object.keys(S.hlog?.q || {}).filter((s) => !MET[metricOf(s)]);

export function fmtV(m: Metric | undefined, v: number) {
  const dp = m ? m.dp : 1;
  return m?.key === "steps" || (m?.agg === "sum" && v >= 1000 && dp === 0) ? Math.round(v).toLocaleString("en-IN") : v.toFixed(dp);
}
/** The devices he has or plans to have, and what each one sends. Matching is by the source name Apple Health reports. */
export const DEVICES: { id: string; name: string; match: RegExp; sends: string; planned?: boolean }[] = [
  { id: "ultrahuman", name: "Ultrahuman ring", match: /ultrahuman/i, sends: "Sleep, heart rate, HRV, temperature, steps" },
  { id: "fitdays", name: "FitDays scale", match: /fitdays|fit ?days/i, sends: "Weight, BMI, body fat, lean mass. Muscle and bone mass by hand." },
  { id: "iphone", name: "iPhone", match: /iphone/i, sends: "Steps, distance, flights" },
  { id: "fitbit", name: "Google Fitbit Air", match: /fitbit|google/i, sends: "Heart rate, sleep, steps, through the Google Health app", planned: true },
];
