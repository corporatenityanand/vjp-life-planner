// Muscles and joints for the Workouts tab and its 3D body (public/anatomy/*.glb, see NOTICE.md there).
// The library (exlib) names 17 muscle groups; we add "hip flexors" and "shins" so stretches can target them.
// Each 3D mesh (a real muscle such as "lateral head of triceps brachii") is matched to one group by name.
import type { RItem, State } from "./model";
import { exById } from "./model";
import { libById, cap } from "./exlib";

export const MKEYS = ["chest", "shoulders", "biceps", "triceps", "forearms", "lats", "middle back", "lower back", "traps", "neck", "abdominals", "hip flexors", "glutes", "abductors", "adductors", "quadriceps", "hamstrings", "calves", "shins"] as const;
export type MKey = (typeof MKEYS)[number];
export const mLabel = (m: string) => (m === "abdominals" ? "Abs & obliques" : m === "lower back" ? "Lower back" : cap(m));

/** Mesh name (without left/right) → muscle group. Order matters: the first match wins. */
const RULES: [MKey, RegExp][] = [
  ["chest", /pectoralis|subclavius/],
  ["shoulders", /deltoid|supraspinatus|infraspinatus|teres minor|subscapularis/],
  ["lats", /latissimus|teres major/],
  ["traps", /descending part of trapezius|transverse part of trapezius|levator scapulae/],
  ["middle back", /rhomboid|ascending part of trapezius|serratus posterior superior/],
  ["triceps", /triceps brachii|anconeus/],
  ["biceps", /biceps brachii|brachialis|coracobrachialis/],
  ["forearms", /brachioradialis|carpi|flexor digitorum (superficialis|profundus)|pronator|supinator|palmaris|pollicis longus|extensor pollicis brevis|^extensor digitorum( \(\d\))?$|extensor digiti minimi$|extensor indicis|retinaculum of wrist/],
  ["neck", /sternocleidomastoid|splenius|scalenus|semispinalis (capitis|cervicis)|longissimus (capitis|cervicis)|multifidus cervicis|longus colli|longus capitis|rectus capitis|iliocostalis cervicis|platysma|hyoid|digastric|cervical intertransversarii|interspinales cervicis/],
  ["abdominals", /rectus abdominis|external oblique|internal oblique|transversus abdominis|serratus anterior|intercostal/],
  ["lower back", /iliocostalis|longissimus thoracis|spinalis|multifidus|rotatores|quadratus lumborum|thoracolumbar|semispinalis thoracis|interspinal|intertransversari|levatores costarum|serratus posterior inferior/],
  ["hip flexors", /iliacus|psoas|sartorius/],
  ["quadriceps", /rectus femoris|vastus/],
  ["hamstrings", /biceps femoris|semitendinosus|semimembranosus/],
  ["abductors", /gluteus medius|gluteus minimus|tensor fasciae latae|iliotibial/],
  ["glutes", /gluteus maximus|piriformis|gemellus|obturator|quadratus femoris/],
  ["adductors", /adductor (longus|brevis|magnus|minimus)|gracilis|pectineus/],
  ["shins", /tibialis anterior|extensor digitorum longus|extensor hallucis longus|fibularis tertius/],
  ["calves", /gastrocnemius|soleus|plantaris|calcaneal|popliteus|tibialis posterior|flexor digitorum longus|flexor hallucis longus|fibularis/],
];
/** "left_lateral_head_of_triceps_brachii" (three.js node name) → readable name and side. */
export function meshInfo(raw: string) {
  const name = raw.replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const side = /\bleft\b/.test(name) ? "left" : /\bright\b/.test(name) ? "right" : "";
  const base = name.replace(/\b(left|right) /, "");
  const key = RULES.find(([, re]) => re.test(base))?.[0] || null;
  return { name, base, side, key };
}

/* ---------- joints ---------- */
export const JOINTS = [
  { id: "neck", label: "Neck (cervical spine)" },
  { id: "shoulder", label: "Shoulder" },
  { id: "scapula", label: "Shoulder blade" },
  { id: "elbow", label: "Elbow" },
  { id: "wrist", label: "Wrist" },
  { id: "t-spine", label: "Upper back (thoracic spine)" },
  { id: "l-spine", label: "Lower back (lumbar spine)" },
  { id: "hip", label: "Hip" },
  { id: "knee", label: "Knee" },
  { id: "ankle", label: "Ankle" },
] as const;
export type JKey = (typeof JOINTS)[number]["id"];
export const jLabel = (j: string) => JOINTS.find((x) => x.id === j)?.label || j;
/** Joint centres in the model's own millimetres (x = his left, y = front is negative, z = up). Sided ones are mirrored. */
export const JOINT_POS: Record<JKey, { p: [number, number, number]; both: boolean }> = {
  neck: { p: [0, -62, 1410], both: false },
  shoulder: { p: [168, -78, 1300], both: true },
  scapula: { p: [112, 8, 1262], both: true },
  elbow: { p: [222, -84, 1040], both: true },
  wrist: { p: [252, -118, 808], both: true },
  "t-spine": { p: [0, -30, 1210], both: false },
  "l-spine": { p: [0, -62, 985], both: false },
  hip: { p: [90, -88, 808], both: true },
  knee: { p: [84, -88, 372], both: true },
  ankle: { p: [72, -80, -8], both: true },
};
/** The joints each muscle group moves (or that a stretch of it opens up). */
const MJ: Record<MKey, JKey[]> = {
  chest: ["shoulder"], shoulders: ["shoulder"], biceps: ["elbow", "shoulder"], triceps: ["elbow", "shoulder"], forearms: ["wrist", "elbow"],
  lats: ["shoulder", "scapula"], "middle back": ["scapula", "t-spine"], traps: ["scapula", "neck"], neck: ["neck"], "lower back": ["l-spine"],
  abdominals: ["l-spine", "t-spine"], "hip flexors": ["hip", "l-spine"], glutes: ["hip"], abductors: ["hip"], adductors: ["hip"],
  quadriceps: ["knee", "hip"], hamstrings: ["knee", "hip"], calves: ["ankle", "knee"], shins: ["ankle"],
};
export const jointsFor = (muscles: string[]) => [...new Set(muscles.flatMap((m) => MJ[m as MKey] || []))];

/* ---------- exercises → muscles ---------- */
// Custom exercises with no library entry fall back to their group.
const GROUP: Record<string, MKey[]> = { Chest: ["chest"], Back: ["lats", "middle back"], Shoulders: ["shoulders"], Legs: ["quadriceps", "hamstrings", "glutes"], Arms: ["biceps", "triceps"], Core: ["abdominals"], "Full body": [] };
export type { RItem };
const libOf = (S: State, ex: string) => (ex.startsWith("lib:") ? libById(ex.slice(4)) : libById(exById(S, ex)?.lib));
/** Primary and secondary muscles for a routine item: his own edit if he made one, else the library's. */
export function itemMuscles(S: State, it: Pick<RItem, "ex" | "mus">) {
  if (it.mus) return it.mus;
  const l = libOf(S, it.ex);
  if (l) return { p: l.p, s: l.s.filter((m) => !l.p.includes(m)) };
  return { p: GROUP[exById(S, it.ex)?.muscle || ""] || [], s: [] };
}
export const itemJoints = (S: State, it: Pick<RItem, "ex" | "mus" | "jt">) => it.jt || jointsFor(itemMuscles(S, it).p);
export const isTimed = (S: State, ex: string) => { const l = libOf(S, ex); if (ex.startsWith("lib:")) return !!l && (l.k === "time" || l.c === "stretching" || l.c === "cardio" || l.c === "recovery"); return exById(S, ex)?.kind === "time"; };
export const isStretch = (S: State, ex: string) => libOf(S, ex)?.c === "stretching";

/** Heat per muscle for the 3D body: a primary muscle counts every set, a secondary one half. Scaled 0..1. */
export function heat(S: State, items: Pick<RItem, "ex" | "sets" | "mus">[]) {
  const raw: Record<string, number> = {};
  for (const it of items) { const m = itemMuscles(S, it); m.p.forEach((k) => (raw[k] = (raw[k] || 0) + it.sets)); m.s.forEach((k) => (raw[k] = (raw[k] || 0) + it.sets / 2)); }
  const max = Math.max(0, ...Object.values(raw));
  const out: Record<string, number> = {};
  for (const k in raw) out[k] = max ? 0.25 + 0.75 * (raw[k] / max) : 0;
  return { heat: out, sets: raw };
}
/** Rough minutes: timed holds (both sides if needed) plus 10 s to switch, or 45 s per set plus rest. */
export function estMinutes(S: State, items: RItem[], rest = 90) {
  let s = 0;
  for (const it of items) {
    if (isTimed(S, it.ex) || it.hold) s += it.sets * ((it.hold || parseInt(it.reps) || 30) * (it.side ? 2 : 1) + 10);
    else s += it.sets * (45 + (it.rest ?? rest));
  }
  return Math.max(1, Math.round(s / 60));
}
const BACKSIDE = new Set(["lats", "middle back", "lower back", "traps", "glutes", "hamstrings", "triceps", "calves"]);
/** Whether most of the work is on the back of the body, so the 3D view should start from behind. */
export const backHeavy = (h: Record<string, number>) => { let f = 0, b = 0; for (const k in h) (BACKSIDE.has(k) ? (b += h[k]) : (f += h[k])); return b > f; };
