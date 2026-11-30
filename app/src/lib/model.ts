import { addDays, todayStr, uid, weekStart, weekDays } from "./date";

export const FUNCTIONS = ["Contracts", "Planning / Procurement", "Mobilisation", "Operations", "Quality / Safety / Compliance", "Billing", "Receivables", "Payables", "Equipment repairs / maintenance", "Manpower", "Finance", "Incidents"];
export const NETWORKING = "Networking";
export const COMPANIES_DEFAULT = [
  { id: "NIL", short: "NIL", name: "Nityanand Infrastructure Ltd", color: "#0d9488" },
  { id: "NMFP", short: "NMFP", name: "Nityanand Mobile Fuel Pump", color: "#2563eb" },
  { id: "NFS", short: "NFS", name: "Nityanand Fuel Station", color: "#d97706" },
  { id: "GE", short: "Gowda", name: "Gowda Estates", color: "#9333ea" },
];
export const ORDER_STATUS: [string, string][] = [["pipeline", "Pipeline"], ["ongoing", "Ongoing"], ["finalbill", "Final bill pending"], ["halted", "Halted"], ["complete", "Complete"], ["cancelled", "Cancelled"]];
export const PILLARS: Record<string, string> = { fin: "Work", fit: "Fitness", fam: "Family", oth: "Personal" };
export const QLABEL: Record<number, string> = { 1: "Do now", 2: "Schedule", 3: "Delegate", 4: "Later" };
export const QSUB: Record<number, string> = { 1: "urgent + important", 2: "important, not urgent", 3: "urgent, not important", 4: "neither" };
export const Q2UI: Record<number, [boolean, boolean]> = { 1: [true, true], 2: [false, true], 3: [true, false], 4: [false, false] };
export const BREAKS = ["Stand up and drink a full glass of water.", "10 push-ups or 20 squats.", "Walk to the window. Look at something far away for 20 seconds.", "Stretch: hips, hamstrings, neck. One minute each side.", "Five slow breaths: 4 seconds in, 6 seconds out.", "Refill water, then write the next tiny step for the task.", "Step outside for two minutes. No phone."];
export const TRIGGERS = ["Stress", "Boredom", "Tired", "Lonely", "Social", "Celebrating", "Late night", "Other"];
export const MILESTONES = [1, 3, 7, 14, 30, 60, 90, 180, 365];

export type Goal = { text?: string; rev?: number | null; profit?: number | null; revAct?: number | null; profAct?: number | null };
export type Company = { id: string; short: string; name: string; color: string };
export type Order = { id: string; company: string; title: string; client?: string; kind: "WO" | "PO"; value?: number | null; status: string; job?: string; completion?: string; receivables?: string; notes?: string; legacySite?: string; created?: string; docs?: Doc[]; lead?: string | null };
export type Doc = { id: string; name: string; url: string; kind: "drive" | "link"; size?: number; at: string };
export type LeadLog = { at: string; text: string; stage?: string };
export type Lead = { id: string; company: string; title: string; org?: string; contact?: string; phone?: string; email?: string; source?: string; value?: number | null; stage: string; next?: string; nextDate?: string | null; notes?: string; docs?: Doc[]; log: LeadLog[]; created: string; order?: string | null; lostReason?: string };
export const LEAD_STAGES: [string, string][] = [["new", "New"], ["contacted", "Contacted"], ["meeting", "Meeting held"], ["proposal", "Proposal sent"], ["negotiation", "Negotiation"], ["won", "Won"], ["lost", "Lost"]];
export const OPEN_STAGES = ["new", "contacted", "meeting", "proposal", "negotiation"];
export type Meeting = { id: string; title: string; who?: string; org?: string; company?: string | null; purpose?: string; date?: string | null; week?: string | null; start?: string; mins?: number; place?: string; status: "planned" | "done" | "cancelled"; lead?: string | null; outcome?: string; followUp?: string; created?: string };
export type Task = { id: string; t: string; p: string; date: string | null; week?: string | null; u: boolean | null; i: boolean | null; imp?: number | null; top: number; done: boolean; doneAt?: string | null; carried?: number; created?: string;
  company?: string | null; fn?: string | null; order?: string | null; lead?: string | null; meeting?: string | null; est?: number | null; notes?: string; biz?: string | null; ref?: any; asset?: string | null; list?: string | null; start?: string | null; checks?: number[] };
export type Focus = { id: string; at: string; mins: number; taskId?: string | null; p?: string; label?: string; company?: string | null; fn?: string | null; kind?: "focus" | "manual" | "meeting" };
export type State = {
  settings: { work: number; short: number; long: number; every: number; sound: boolean; netPerWeek?: number; wake?: string; sleep?: string; sleepCfg?: Partial<SleepCfg> };
  projects: any; goals: any; vices: { list: any[] }; weeks: Record<string, any>; fitlog: any; famlog: any;
  work: { companies: Company[]; functions: string[]; goals: Record<string, { y: Record<string, Goal>; m: Record<string, Goal>; w: Record<string, Goal> }>; orders: Order[]; leads?: Lead[]; migrated?: boolean; unit?: string };
  net: { meetings: Meeting[] };
  gym: Gym;
  billing: import("./billing").Billing | null;
  personal: Personal;
  /** Read-only: written by the iPhone Shortcuts through the Apps Script `health` action. See lib/health.ts. */
  hlog: HLog;
  looks: Looks;
  tasks: Task[]; focus: Focus[]; workouts: Workout[];
};
/** sleep: [startISO, endISO, value] from Apple Health. ev: [atISO, "open"|"close"|"focus-on"|"focus-off", app or focus name]. */
/** q: Apple Health quantities as daily summaries, q[slug][YYYY-MM-DD][source] = [count, sum, min, max, last] (see lib/body.ts). qu: unit per slug, qn: original type name. */
export type HLog = { sleep: [string, string, string][]; ev: [string, string, string][]; sleepAt?: string; evAt?: string;
  q?: Record<string, Record<string, Record<string, [number, number, number, number, number]>>>; qu?: Record<string, string>; qn?: Record<string, string>; qAt?: string };
export type SleepCfg = { wake: string; goal: number; tol: number };
export type Exercise = { id: string; name: string; muscle: string; equip?: string; kind: "weight" | "bw" | "time"; custom?: boolean; lib?: string };
export type WSet = { w?: number | null; r?: number | null; done?: boolean; warm?: boolean };
/** rest: seconds after each set, from the routine; else the gym-wide rest. */
export type WEx = { id: string; ex: string; sets: WSet[]; note?: string; target?: string; rest?: number };
export type Workout = { id: string; start: string; end?: string | null; name: string; routine?: string | null; ex: WEx[]; notes?: string };
/** A routine step. hold = seconds per set for holds and stretches; side = do it on each side; rest = seconds after each set.
 *  warm = ramp-up sets, logged as warm-up so they stay out of PRs and volume. reps may list one count per set ("10/5/3").
 *  mus / jt = his own edit of the muscles and joints it works (else they come from the exercise library, see lib/anatomy.ts). */
export type RItem = { ex: string; sets: number; reps: string; hold?: number; side?: boolean; rest?: number; mus?: { p: string[]; s: string[] }; jt?: string[]; note?: string; phase?: string; warm?: boolean };
/** kind: "stretch" routines play as a guided hold timer in Workouts; others are logged set by set. */
/** kind "session": one guided run from warm-up to cool-down, each step tagged with a `phase` (see PHASES). */
export type Routine = { id: string; name: string; items: RItem[]; note?: string; kind?: "workout" | "stretch" | "session"; updated?: string };
export const PHASES = ["Warm-up", "Shoulder care", "Mobility", "Strength", "Cardio", "Meditation", "Cool-down"];
export type Gym = { exercises: Exercise[]; routines: Routine[]; active: Workout | null; rest: number; photos?: any[]; vids?: Record<string, string> };
export function blank(): State {
  return {
    settings: { work: 25, short: 5, long: 15, every: 4, sound: true, netPerWeek: 3, wake: "07:00", sleep: "23:00" },
    projects: { sites: [], weekGoals: {}, receivablesGoal: "" },
    goals: { turnoverTarget: 100, biz: [], fitness: { targetKg: 72, targetLean: 90, weekly: { strength: 4, cardio: 3, mobility: 3, swim: 1, surf: 0, mma: 1 }, skills: [] }, family: { people: [], weddingTarget: 3, weddingSaved: 0, weddingSteps: [], villaBudget: 0, villaSaved: 0, villaSteps: [], outingEveryDays: 30, checkupEveryDays: 180, nextTrip: "" } },
    vices: { list: [] }, weeks: {}, fitlog: { body: [], sessions: [] }, famlog: { events: [] },
    work: { companies: COMPANIES_DEFAULT.map((c) => ({ ...c })), functions: [...FUNCTIONS], goals: {}, orders: [], migrated: false, unit: "Cr" },
    net: { meetings: [] },
    gym: { exercises: [], routines: [], active: null, rest: 180 },
    billing: null,
    personal: { assets: [], repeats: [], lists: [...PERSONAL_LISTS] },
    hlog: { sleep: [], ev: [] },
    looks: { shots: [] },
    tasks: [], focus: [], workouts: [],
  };
}

/* ---------- one-time move of v1 "projects" (sites → departments → items) into orders + tasks ---------- */
const DEPT_FN: Record<string, string | null> = { Contracts: "Contracts", Operations: "Operations", Procurement: "Planning / Procurement", Planning: "Planning / Procurement", Equipment: "Equipment repairs / maintenance", Billing: "Billing", Payables: "Payables", Incidents: "Incidents", Commission: "Finance", Receivables: "Receivables", Manpower: "Manpower" };
const ST_MAP = (s: string) => { s = (s || "").toUpperCase(); return s.startsWith("PAUSED") ? "pipeline" : s.startsWith("RESIDUAL") ? "finalbill" : s.startsWith("HALTED") ? "halted" : s.startsWith("COMPLETE") ? "complete" : s.startsWith("CANCEL") ? "cancelled" : "ongoing"; };
export function migrate(S: State): boolean {
  if (S.work.migrated) return false;
  const sites = (S.projects && S.projects.sites) || [];
  // map v1 business ids onto companies (v1 used NIL/NMFP/NFS/GE)
  sites.forEach((site: any) => {
    const oid = "o-" + site.id;
    const live = !["complete", "cancelled"].includes(ST_MAP(site.status));
    if (!S.work.orders.some((o) => o.id === oid)) {
      const notes: string[] = [];
      Object.entries(site.depts || {}).forEach(([dp, arr]: any) => { const n = (arr || []).filter((i: any) => i.note).map((i: any) => i.t); if (n.length) notes.push(`${dp}: ${n.join(", ")}`); });
      S.work.orders.push({ id: oid, company: site.business || "NIL", title: site.name || "Untitled", kind: "WO", status: ST_MAP(site.status), job: site.jobType || "", completion: site.exp || "", receivables: site.receivables || "", notes: notes.join("\n"), legacySite: site.id, created: new Date().toISOString() });
    }
    Object.entries(site.depts || {}).forEach(([dp, arr]: any) => (arr || []).forEach((it: any) => {
      if (it.note || it.d) return;
      if (!live && !S.tasks.some((t) => t.ref && t.ref.item === it.id && !t.done)) return; // finished sites: leave leftovers in the old projects backup
      const fn = DEPT_FN[dp] ?? null;
      const linked = S.tasks.find((t) => t.ref && t.ref.item === it.id && !t.done);
      const [u, i] = it.q ? Q2UI[it.q] : [null, null];
      if (linked) { Object.assign(linked, { company: site.business || "NIL", fn, order: oid, t: it.t }); if (it.q) { linked.u = u; linked.i = i; } return; }
      const id = "m-" + it.id;
      if (S.tasks.some((t) => t.id === id)) return;
      S.tasks.push({ id, t: it.t, p: "fin", date: null, week: null, u, i, imp: null, top: 0, done: false, carried: 0, created: new Date().toISOString(), company: site.business || "NIL", fn, order: oid });
    }));
  });
  // existing finance tasks: carry their v1 business tag as company
  S.tasks.forEach((t) => { if (t.company === undefined && t.p === "fin" && t.biz && t.biz !== "personal") t.company = t.biz; });
  S.work.migrated = true;
  return true;
}

/** One-time rename of the quit habit "Porn" to "Brainrot" (his ask, 2026-11-28). Streak, relapses, reasons and resources stay on the same habit. */
export function renameVices(S: State): boolean {
  let changed = false;
  (S.vices?.list || []).forEach((v: any) => {
    if (String(v.name || "").trim().toLowerCase() !== "porn") return;
    v.name = "Brainrot";
    if (v.id === "porn" && !S.vices.list.some((x: any) => x.id === "brainrot")) v.id = "brainrot";
    changed = true;
  });
  return changed;
}

/* ---------- task helpers ---------- */
export const rated = (t: Task) => t.u != null && t.i != null;
export function quad(t: Task): number | null { if (!rated(t)) return null; return t.u && t.i ? 1 : t.i ? 2 : t.u ? 3 : 4; }
export const score = (t: Task) => (t.i ? 6 : 0) + (t.u ? 3 : 0) + (t.imp || 1) * 1.5;
export const tasksOn = (S: State, d: string) => S.tasks.filter((t) => t.date === d);
export const findTask = (S: State, id?: string | null) => (id ? S.tasks.find((t) => t.id === id) : undefined);
export const inWeek = (t: Task, ws: string) => { const end = addDays(ws, 6); return (t.date && t.date >= ws && t.date <= end) || (!t.date && t.week === ws); };
export function newTask(S: State, text: string, extra: Partial<Task> = {}): Task {
  const t: Task = { id: uid(), t: text.trim(), p: extra.company || extra.fn ? "fin" : "oth", date: null, week: null, u: null, i: null, imp: null, top: 0, done: false, carried: 0, created: new Date().toISOString(), company: null, fn: null, order: null, ...extra };
  if (t.company || t.fn || t.order) t.p = "fin";
  S.tasks.push(t); return t;
}
export function setQ(t: Task, q: number) { if (q) { [t.u, t.i] = Q2UI[q]; } else { t.u = null; t.i = null; } }
export function setDone(t: Task, v: boolean) { t.done = v; t.doneAt = v ? new Date().toISOString() : null; }
export const topOf = (S: State, d: string) => tasksOn(S, d).filter((t) => t.top > 0).sort((a, b) => a.top - b.top);
export function normalizeTop(S: State, d: string) { topOf(S, d).forEach((t, i) => (t.top = i + 1)); }
export function suggestTop3(S: State, d: string) {
  const open = tasksOn(S, d).filter((t) => !t.done).sort((a, b) => score(b) - score(a));
  tasksOn(S, d).forEach((t) => (t.top = 0));
  open.slice(0, 3).forEach((t, i) => (t.top = i + 1));
}
/* ---------- labels ---------- */
export const company = (S: State, id?: string | null) => S.work.companies.find((c) => c.id === id);
export const companyName = (S: State, id?: string | null) => { const c = company(S, id); return c ? c.short : id || ""; };
export const orderOf = (S: State, id?: string | null) => (id ? S.work.orders.find((o) => o.id === id) : undefined);
export const liveOrder = (o: Order) => !["complete", "cancelled"].includes(o.status);
/* ---------- time ---------- */
export type TimeRow = { company: string; fn: string; mins: number };
export function timeEntries(S: State, from: string, to: string): TimeRow[] {
  const rows: TimeRow[] = [];
  S.focus.forEach((f) => {
    const d = f.at.slice(0, 10); if (d < from || d > to) return;
    const t = findTask(S, f.taskId);
    const c = f.company ?? t?.company ?? (t && t.p !== "fin" ? "_life" : null);
    rows.push({ company: c || "_none", fn: f.fn ?? t?.fn ?? (t && t.p !== "fin" ? PILLARS[t.p] : "") ?? "", mins: f.mins || 0 });
  });
  S.net.meetings.forEach((m) => { if (m.status !== "done" || !m.date || m.date < from || m.date > to) return; rows.push({ company: m.company || "_none", fn: NETWORKING, mins: m.mins || 60 }); });
  S.workouts.forEach((w) => { const d = w.start.slice(0, 10); if (!w.end || d < from || d > to) return; rows.push({ company: "_life", fn: "Workout", mins: Math.max(1, Math.round((new Date(w.end).getTime() - new Date(w.start).getTime()) / 60000)) }); });
  return rows;
}
export const weekRange = (ws: string) => [ws, addDays(ws, 6)] as const;
export { todayStr, weekStart, weekDays };

/* ---------- gym ---------- */
const EX: [string, string, string, Exercise["kind"]][] = [
  ["Barbell bench press", "Chest", "Barbell", "weight"], ["Incline dumbbell press", "Chest", "Dumbbell", "weight"], ["Dumbbell bench press", "Chest", "Dumbbell", "weight"], ["Cable fly", "Chest", "Cable", "weight"], ["Push-up", "Chest", "Bodyweight", "bw"], ["Chest dip", "Chest", "Bodyweight", "bw"],
  ["Pull-up", "Back", "Bodyweight", "bw"], ["Lat pulldown", "Back", "Cable", "weight"], ["Barbell row", "Back", "Barbell", "weight"], ["Seated cable row", "Back", "Cable", "weight"], ["One-arm dumbbell row", "Back", "Dumbbell", "weight"], ["Deadlift", "Back", "Barbell", "weight"],
  ["Overhead press", "Shoulders", "Barbell", "weight"], ["Seated dumbbell press", "Shoulders", "Dumbbell", "weight"], ["Lateral raise", "Shoulders", "Dumbbell", "weight"], ["Face pull", "Shoulders", "Cable", "weight"], ["Rear delt fly", "Shoulders", "Dumbbell", "weight"],
  ["Back squat", "Legs", "Barbell", "weight"], ["Front squat", "Legs", "Barbell", "weight"], ["Romanian deadlift", "Legs", "Barbell", "weight"], ["Leg press", "Legs", "Machine", "weight"], ["Bulgarian split squat", "Legs", "Dumbbell", "weight"], ["Walking lunge", "Legs", "Dumbbell", "weight"], ["Leg curl", "Legs", "Machine", "weight"], ["Leg extension", "Legs", "Machine", "weight"], ["Hip thrust", "Legs", "Barbell", "weight"], ["Standing calf raise", "Legs", "Machine", "weight"],
  ["Barbell curl", "Arms", "Barbell", "weight"], ["Dumbbell curl", "Arms", "Dumbbell", "weight"], ["Hammer curl", "Arms", "Dumbbell", "weight"], ["Triceps pushdown", "Arms", "Cable", "weight"], ["Overhead triceps extension", "Arms", "Cable", "weight"], ["Skull crusher", "Arms", "Barbell", "weight"],
  ["Plank", "Core", "Bodyweight", "time"], ["Hanging leg raise", "Core", "Bodyweight", "bw"], ["Cable crunch", "Core", "Cable", "weight"], ["Ab wheel rollout", "Core", "Bodyweight", "bw"],
  ["Kettlebell swing", "Full body", "Kettlebell", "weight"], ["Farmer's carry", "Full body", "Dumbbell", "weight"], ["Burpee", "Full body", "Bodyweight", "bw"],
];
export const MUSCLES = ["Chest", "Back", "Shoulders", "Legs", "Arms", "Core", "Full body"];
/** Our starter exercises → entries in the bundled exercise library (free-exercise-db). */
const LIBMAP: Record<string, string> = {
  "Barbell bench press": "Barbell_Bench_Press_-_Medium_Grip", "Incline dumbbell press": "Incline_Dumbbell_Press", "Dumbbell bench press": "Dumbbell_Bench_Press", "Cable fly": "Cable_Crossover", "Push-up": "Pushups", "Chest dip": "Dips_-_Chest_Version",
  "Pull-up": "Pullups", "Lat pulldown": "Wide-Grip_Lat_Pulldown", "Barbell row": "Bent_Over_Barbell_Row", "Seated cable row": "Seated_Cable_Rows", "One-arm dumbbell row": "One-Arm_Dumbbell_Row", "Deadlift": "Barbell_Deadlift",
  "Overhead press": "Standing_Military_Press", "Seated dumbbell press": "Seated_Dumbbell_Press", "Lateral raise": "Side_Lateral_Raise", "Face pull": "Face_Pull", "Rear delt fly": "Reverse_Flyes",
  "Back squat": "Barbell_Squat", "Front squat": "Front_Barbell_Squat", "Romanian deadlift": "Romanian_Deadlift", "Leg press": "Leg_Press", "Bulgarian split squat": "Split_Squat_with_Dumbbells", "Walking lunge": "Bodyweight_Walking_Lunge", "Leg curl": "Lying_Leg_Curls", "Leg extension": "Leg_Extensions", "Hip thrust": "Barbell_Hip_Thrust", "Standing calf raise": "Standing_Calf_Raises",
  "Barbell curl": "Barbell_Curl", "Dumbbell curl": "Dumbbell_Bicep_Curl", "Hammer curl": "Hammer_Curls", "Triceps pushdown": "Triceps_Pushdown", "Overhead triceps extension": "Cable_Rope_Overhead_Triceps_Extension", "Skull crusher": "EZ-Bar_Skullcrusher",
  "Plank": "Plank", "Hanging leg raise": "Hanging_Leg_Raise", "Cable crunch": "Cable_Crunch", "Ab wheel rollout": "Ab_Roller", "Kettlebell swing": "One-Arm_Kettlebell_Swings", "Farmer's carry": "Farmers_Walk",
};
export function seedGym(S: State) {
  let changed = false;
  if (!S.gym.exercises.length) { changed = true; seedStarter(S); }
  for (const e of S.gym.exercises) if (!e.custom && !e.lib && LIBMAP[e.name]) { e.lib = LIBMAP[e.name]; changed = true; }
  return changed;
}
function seedStarter(S: State) {
  S.gym.exercises = EX.map(([name, muscle, equip, kind]) => ({ id: "x-" + name.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, ""), name, muscle, equip, kind }));
  const id = (n: string) => "x-" + n.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
  S.gym.routines = [
    { id: "r-push", name: "Push", items: [["Barbell bench press", 4, "6-8"], ["Seated dumbbell press", 3, "8-10"], ["Incline dumbbell press", 3, "8-12"], ["Lateral raise", 3, "12-15"], ["Triceps pushdown", 3, "10-12"]].map(([n, s, r]) => ({ ex: id(n as string), sets: s as number, reps: r as string })) },
    { id: "r-pull", name: "Pull", items: [["Pull-up", 4, "6-10"], ["Barbell row", 3, "6-8"], ["Seated cable row", 3, "10-12"], ["Face pull", 3, "12-15"], ["Dumbbell curl", 3, "10-12"]].map(([n, s, r]) => ({ ex: id(n as string), sets: s as number, reps: r as string })) },
    { id: "r-legs", name: "Legs", items: [["Back squat", 4, "5-8"], ["Romanian deadlift", 3, "8-10"], ["Bulgarian split squat", 3, "10"], ["Leg curl", 3, "12"], ["Standing calf raise", 4, "12-15"], ["Hanging leg raise", 3, "10-15"]].map(([n, s, r]) => ({ ex: id(n as string), sets: s as number, reps: r as string })) },
  ];
}
export const e1rm = (w?: number | null, r?: number | null) => (w && r ? w * (1 + Math.min(r, 12) / 30) : 0);
export const exById = (S: State, id: string) => S.gym.exercises.find((e) => e.id === id);
/** Most recent finished workout that included this exercise (before `before` ISO). */
export function lastFor(S: State, exId: string, before?: string) {
  const ws = S.workouts.filter((w) => w.end && (!before || w.start < before) && w.ex.some((e) => e.ex === exId)).sort((a, b) => b.start.localeCompare(a.start));
  const w = ws[0]; if (!w) return null;
  return { w, sets: w.ex.filter((e) => e.ex === exId).flatMap((e) => e.sets).filter((s) => s.done && !s.warm) }; // all its blocks, e.g. ramp-up + working sets
}
export const volume = (w: Workout) => w.ex.reduce((n, e) => n + e.sets.reduce((m, s) => m + (s.done && !s.warm ? (s.w || 0) * (s.r || 0) : 0), 0), 0);
export const doneSets = (w: Workout) => w.ex.reduce((n, e) => n + e.sets.filter((s) => s.done && !s.warm).length, 0);

/* ---------- personal: assets, errands, repeating chores ---------- */
export const PERSONAL_LISTS = ["Shopping", "Errands", "Self-care", "Home", "Money"];
export type AssetKind = "house" | "property" | "car" | "bike" | "other";
export const ASSET_KINDS: [AssetKind, string][] = [["house", "House / flat"], ["property", "Land / property"], ["car", "Car"], ["bike", "Bike"], ["other", "Other"]];
export type Asset = { id: string; name: string; kind: AssetKind; detail?: string; notes?: string; docs?: Doc[]; created?: string; archived?: boolean };
/** A chore that comes back. `from`: "done" counts the gap from when you last did it (haircut, car wash); "due" keeps fixed dates (insurance, property tax). */
export type Repeat = { id: string; title: string; asset?: string | null; list?: string | null; every: number; unit: "d" | "w" | "m" | "y"; from: "done" | "due"; next: string; last?: string | null; lead?: number; q?: number; paused?: boolean; made?: string;
  /** Looks routines: body area, checklist steps, time of day, roll past missed days, wake-up selfie. */
  area?: string | null; steps?: string[]; start?: string | null; roll?: boolean; selfie?: boolean };
export type Personal = { assets: Asset[]; repeats: Repeat[]; lists: string[] };
export const UNIT_LABEL: Record<Repeat["unit"], [string, string]> = { d: ["day", "days"], w: ["week", "weeks"], m: ["month", "months"], y: ["year", "years"] };
export const everyText = (r: Pick<Repeat, "every" | "unit">) => r.every === 1 ? `Every ${UNIT_LABEL[r.unit][0]}` : `Every ${r.every} ${UNIT_LABEL[r.unit][1]}`;
export function addEvery(d: string, every: number, unit: Repeat["unit"]) {
  if (unit === "d") return addDays(d, every); if (unit === "w") return addDays(d, every * 7);
  const [y, m, day] = d.split("-").map(Number); const months = unit === "m" ? every : every * 12;
  const t = new Date(y, m - 1 + months, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(day, last)); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
type Preset = Omit<Repeat, "id" | "next" | "asset" | "last">;
const P = (title: string, every: number, unit: Repeat["unit"], from: Repeat["from"] = "done", list: string | null = null): Preset => ({ title, every, unit, from, list, lead: unit === "y" ? 14 : unit === "m" && every >= 3 ? 5 : 0, q: unit === "y" ? 2 : undefined });
export const ASSET_PRESETS: Record<AssetKind, Preset[]> = {
  car: [P("Service", 6, "m"), P("Insurance renewal", 1, "y", "due"), P("PUC check", 6, "m", "due"), P("Wash and clean inside", 2, "w"), P("Check tyre pressure", 1, "m")],
  bike: [P("Service", 4, "m"), P("Insurance renewal", 1, "y", "due"), P("PUC check", 6, "m", "due")],
  house: [P("Pay property tax", 1, "y", "due"), P("Pay society maintenance", 1, "m", "due"), P("Pay electricity bill", 1, "m", "due"), P("Pest control", 3, "m"), P("Water purifier service", 3, "m"), P("AC service", 6, "m")],
  property: [P("Pay property tax", 1, "y", "due"), P("Site visit", 3, "m"), P("Collect rent", 1, "m", "due")],
  other: [P("Check and maintain", 3, "m")],
};
export const PERSONAL_PRESETS: Preset[] = [P("Haircut", 4, "w", "done", "Self-care"), P("Groceries", 1, "w", "done", "Shopping"), P("Dentist check-up", 6, "m", "done", "Self-care"), P("Pay credit card bill", 1, "m", "due", "Money")];
export function addRepeat(S: State, p: Preset, extra: Partial<Repeat> = {}) {
  const r: Repeat = { id: uid(), asset: null, next: todayStr(), last: null, ...p, ...extra }; S.personal.repeats.push(r); return r;
}
export const assetOf = (S: State, id?: string | null) => (id ? S.personal.assets.find((a) => a.id === id) : undefined);
export const repeatTitle = (S: State, r: Repeat) => { const a = assetOf(S, r.asset); return a ? `${r.title} · ${a.name}` : r.title; };
/** Creates the task for each repeat that's coming due, and moves a repeat on once its task is done. Returns true when it changed anything. */
export function runRepeats(S: State, today = todayStr()): boolean {
  let changed = false; if (!S.personal) return false;
  for (const r of S.personal.repeats) {
    if (r.roll && r.next < today && !S.tasks.some((t) => t.ref?.rep === r.id && t.ref?.due === r.next && t.done)) {
      // a missed day of a daily routine: drop that day's task and pick up again today
      S.tasks = S.tasks.filter((t) => !(t.ref?.rep === r.id && t.ref?.due === r.next && !t.done));
      let n = r.next; while (n < today) n = addEvery(n, r.every, r.unit); r.next = n; changed = true;
    }
    const mine = S.tasks.filter((t) => t.ref?.rep === r.id && t.ref?.due === r.next);
    const done = mine.find((t) => t.done);
    if (done) { const d = (done.doneAt || new Date().toISOString()).slice(0, 10); r.last = d; let n = addEvery(r.from === "done" ? d : r.next, r.every, r.unit); while (r.from === "due" && n <= d && n < "2100") n = addEvery(n, r.every, r.unit); r.next = n; changed = true; continue; }
    if (r.paused || mine.length || r.made === r.next) continue; // made === next: its task was deleted, so don't bring it back
    if (addDays(r.next, -(r.lead || 0)) <= today) {
      const t = newTask(S, repeatTitle(S, r), { p: "oth", asset: r.asset || null, list: r.list || null, date: r.next < today ? today : r.next, start: r.start || null, est: r.start ? 15 : null, ref: { rep: r.id, due: r.next } } as Partial<Task>);
      t.p = "oth"; if (r.q) setQ(t, r.q); r.made = r.next; changed = true;
    }
  }
  return changed;
}
/** Skip this round: drop its open task and move the date on. */
export function skipRepeat(S: State, r: Repeat) {
  S.tasks = S.tasks.filter((t) => !(t.ref?.rep === r.id && t.ref?.due === r.next && !t.done));
  r.next = addEvery(r.next, r.every, r.unit);
}
export const personalTasks = (S: State) => S.tasks.filter((t) => t.p === "oth" && !t.company && !t.order);
/** "Done" pressed on a repeat: ticks its task (making one if it hasn't been created yet), which moves the repeat on. */
export function doRepeatNow(S: State, r: Repeat) {
  let t = S.tasks.find((x) => x.ref?.rep === r.id && x.ref?.due === r.next && !x.done);
  if (!t) { t = newTask(S, repeatTitle(S, r), { p: "oth", asset: r.asset || null, list: r.list || null, date: todayStr(), ref: { rep: r.id, due: r.next } } as Partial<Task>); t.p = "oth"; r.made = r.next; }
  setDone(t, true);
}
/** Short "where it belongs" line for a task: project and function, or lead, asset or list. */
export function taskContext(S: State, t: Task): string {
  const o = t.order ? S.work.orders.find((x) => x.id === t.order) : undefined;
  if (o) return [o.title, t.fn].filter(Boolean).join(" · ");
  const l = t.lead ? (S.work.leads || []).find((x) => x.id === t.lead) : undefined;
  if (l) return "Lead: " + l.title;
  const a = t.asset ? S.personal?.assets.find((x) => x.id === t.asset) : undefined;
  if (a) return a.name;
  return t.fn || t.list || "";
}
export const DURS = [15, 30, 45, 60, 90, 120, 180];
export const endTime = (start: string, mins: number) => { const [h, m] = start.split(":").map(Number); const e = h * 60 + m + mins; return `${String(Math.floor(e / 60) % 24).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`; };

/* ---------- looks: grooming routines (repeats with an area) + wake-up selfies ---------- */
export type Looks = { shots: string[] };
export const LOOKS_LIST = "Looks";
export const LOOKS_AREAS: [string, string][] = [["skin", "Skin"], ["hair", "Hair"], ["beard", "Beard"], ["teeth", "Teeth"], ["body", "Body"], ["grooming", "Grooming"]];
type LooksPreset = Preset & { area: string; steps?: string[]; start?: string | null; roll?: boolean; selfie?: boolean };
const L = (area: string, title: string, every: number, unit: Repeat["unit"], steps: string[] = [], start: string | null = null, extra: Partial<LooksPreset> = {}): LooksPreset => {
  const daily = unit === "d" && every === 1;
  return { title, every, unit, from: daily ? "due" : "done", list: LOOKS_LIST, lead: 0, area, steps, start, roll: daily, ...extra };
};
export const LOOKS_PRESETS: LooksPreset[] = [
  L("skin", "Wake-up selfie", 1, "d", [], "07:00", { selfie: true }),
  L("skin", "Morning skincare", 1, "d", ["Cleanser", "Vitamin C serum", "Moisturiser", "Sunscreen SPF 50"], "07:15"),
  L("skin", "Night skincare", 1, "d", ["Cleanser", "Treatment (retinol or niacinamide)", "Night moisturiser", "Lip balm"], "22:00"),
  L("teeth", "Brush and floss", 1, "d", ["Floss", "Brush 2 minutes", "Tongue scraper"], "22:15"),
  L("skin", "Exfoliate", 3, "d", ["Gentle scrub or AHA/BHA", "Moisturise after"]),
  L("skin", "Face mask", 1, "w", ["Clay or hydrating mask, 10 to 15 min"]),
  L("hair", "Hair wash and condition", 2, "d", ["Shampoo", "Conditioner", "Leave-in or styling cream"]),
  L("hair", "Hair oil massage", 1, "w", ["Warm oil, 5 min scalp massage", "Leave 1 hour, then wash"]),
  L("hair", "Haircut", 4, "w"),
  L("beard", "Beard trim and shape", 1, "w", ["Trim to length", "Clean up neckline and cheeks", "Beard oil"]),
  L("grooming", "Brows, nose and ear hair", 2, "w"),
  L("grooming", "Trim nails", 2, "w", ["Fingernails", "Toenails"]),
  L("body", "Body scrub", 1, "w"),
];
export const looksRepeats = (S: State) => S.personal.repeats.filter((r) => r.area);
export function addLooksRoutine(S: State, p: Partial<LooksPreset> & { title: string; next?: string }) {
  const unit = p.unit || "d", every = p.every || 1, daily = unit === "d" && every === 1;
  return addRepeat(S, { list: LOOKS_LIST, lead: 0, from: daily ? "due" : "done", roll: daily, ...p, unit, every } as any);
}
/** The wake-up selfie was taken: remember the day and tick the selfie routine's task. */
export function markSelfie(S: State, day = todayStr()) {
  if (!S.looks) S.looks = { shots: [] };
  if (!S.looks.shots.includes(day)) S.looks.shots = [...S.looks.shots, day].sort().slice(-800);
  if (day === todayStr()) for (const r of S.personal.repeats) if (r.selfie && r.next <= day) doRepeatNow(S, r);
}
/** Days in a row with a wake-up selfie, counting back from today (or yesterday, if today's isn't taken yet). */
export function shotStreak(days: Iterable<string>, today = todayStr()) {
  const set = new Set(days); let d = set.has(today) ? today : addDays(today, -1), n = 0;
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

/* ---------- Sort & plan wizard: rate unsorted tasks into the matrix, then give each a day ---------- */
export type PlanScope = "all" | "work" | "life";
export const isWorkTask = (t: Task) => t.p === "fin" || !!t.company || !!t.order;
const inScope = (t: Task, scope: PlanScope) => scope === "all" || (scope === "work" ? isWorkTask(t) : !isWorkTask(t));
/** Open tasks with no urgent/important rating yet. Repeating chores are left out: they come back every round. */
export function toSort(S: State, scope: PlanScope = "all") {
  const coIx = (t: Task) => { const i = S.work.companies.findIndex((c) => c.id === t.company); return i < 0 ? 99 : i; };
  return S.tasks.filter((t) => !t.done && !rated(t) && !t.ref?.rep && inScope(t, scope))
    .sort((a, b) => Number(isWorkTask(b)) - Number(isWorkTask(a)) || coIx(a) - coIx(b) || (a.order || "").localeCompare(b.order || "") || (a.created || "").localeCompare(b.created || ""));
}
/** Rated Q1–Q3 tasks with no day yet: backlog, this week's tray, or left over from an earlier week. Q4 (Later) waits. */
export function toPlan(S: State, ws: string, scope: PlanScope = "all") {
  return S.tasks.filter((t) => { const q = quad(t); return !t.done && !t.date && !!q && q <= 3 && (!t.week || t.week <= ws) && inScope(t, scope); })
    .sort((a, b) => (quad(a) || 5) - (quad(b) || 5) || score(b) - score(a) || (a.created || "").localeCompare(b.created || ""));
}
/** Day for a task (null = no day). Moving a task to another day takes it out of that day's Top 3. */
export function setDay(t: Task, d: string | null, ws: string | null = null) {
  if (t.date !== d) t.top = 0;
  t.date = d; t.week = d ? null : ws; if (!d) t.start = null;
}
