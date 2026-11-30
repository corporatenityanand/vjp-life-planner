// Workouts › Routines: build workout and stretching routines, see the muscles and joints they work on a 3D body,
// and play stretching routines as a hands-free hold timer.
import { lazyR } from "@/lib/stale";
import * as React from "react";
import { cn } from "@/lib/utils";
import { S, update, useStore, toast } from "@/lib/store";
import { Routine, RItem, exById, lastFor, Workout, PHASES } from "@/lib/model";
import { uid, fmtDay } from "@/lib/date";
import { MKEYS, JOINTS, mLabel, jLabel, itemMuscles, itemJoints, isTimed, isStretch, heat as heatOf, estMinutes, backHeavy } from "@/lib/anatomy";
import { ensureFromLib, imgUrl, libById, loadLib, useLib } from "@/lib/exlib";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty } from "@/components/bits";
import { WorkoutBuilder, MuscleMap } from "./Builder";
import { openExDetail } from "./ExLibrary";
import { Programs } from "./Programs";
import type { Pick } from "./Anatomy3D";
import { Camera, CameraOff, ListChecks, ArrowLeft, ChevronDown, ChevronUp, Clock, Dumbbell, Info, Pause, Pencil, Play, Plus, SkipBack, SkipForward, StretchHorizontal, Trash2, Volume2, VolumeX, X } from "lucide-react";

const Anatomy3D = lazyR(() => import("./Anatomy3D"));
const PoseCam = lazyR(() => import("./PoseCam"));
import type { RepRule } from "./PoseCam";

/** A routine is a stretching routine if he said so, or if most of its steps are stretches or holds. */
export function kindOf(r: Routine): "workout" | "stretch" | "session" {
  if (r.kind) return r.kind;
  if (!r.items.length) return "workout";
  const st = r.items.filter((it) => isStretch(S, it.ex)).length;
  return st / r.items.length >= 0.6 ? "stretch" : "workout";
}
/** Keep a session's steps grouped in phase order (stable within a phase). */
const sortPhases = (items: RItem[]) => items.map((it, k) => [it, k] as const).sort((a, b) => PHASES.indexOf(a[0].phase || "Strength") - PHASES.indexOf(b[0].phase || "Strength") || a[1] - b[1]).map(([it]) => it);
const holdOf = (it: RItem) => it.hold || parseInt(it.reps) || 30;
const timed = (it: RItem) => !!it.hold || isTimed(S, it.ex);
const nameOf = (ex: string) => exById(S, ex)?.name || libById(ex.slice(4))?.n || "Exercise";
const libIdOf = (ex: string) => exById(S, ex)?.lib;
const targetText = (it: RItem) => (timed(it) ? `${it.sets} × ${holdOf(it)}s${it.side ? " each side" : ""}` : `${it.sets} × ${it.reps}`);

/* ---------- small pieces ---------- */
function Chips({ it, max = 99 }: { it: RItem; max?: number }) {
  const m = itemMuscles(S, it), j = itemJoints(S, it);
  const all = [...m.p.map((k) => ["p", k]), ...m.s.map((k) => ["s", k])].slice(0, max);
  return (
    <div className="flex flex-wrap gap-1">
      {all.map(([t, k]) => <span key={t + k} className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", t === "p" ? "bg-[#e5361f]/15 text-[#c22a16] dark:text-[#ff7a66]" : "bg-[#f6b73c]/20 text-[#9a6a00] dark:text-[#f6c560]")}>{mLabel(k)}</span>)}
      {j.map((k) => <span key={"j" + k} className="rounded-full bg-[#1d8cff]/12 px-2 py-0.5 text-[11px] font-medium text-[#1468c4] dark:text-[#6fb5ff]">◆ {jLabel(k).replace(/ \(.*\)/, "")}</span>)}
    </div>);
}

function MuscleEditor({ it, onSave, onClose }: { it: RItem | null; onSave: (p: Partial<RItem>) => void; onClose: () => void }) {
  const [p, setP] = React.useState<string[]>([]); const [s, setS] = React.useState<string[]>([]); const [j, setJ] = React.useState<string[]>([]);
  React.useEffect(() => { if (!it) return; const m = itemMuscles(S, it); setP([...m.p]); setS([...m.s]); setJ([...itemJoints(S, it)]); }, [it]);
  if (!it) return null;
  const cycle = (k: string) => { if (p.includes(k)) { setP(p.filter((x) => x !== k)); setS([...s, k]); } else if (s.includes(k)) setS(s.filter((x) => x !== k)); else setP([...p, k]); };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Muscles and joints</DialogTitle><DialogDescription>{nameOf(it.ex)}. Tap a muscle once for main, twice for helper, three times to clear.</DialogDescription></DialogHeader>
        <div className="flex flex-wrap gap-1.5">{MKEYS.map((k) => { const t = p.includes(k) ? "p" : s.includes(k) ? "s" : ""; return (
          <button key={k} onClick={() => cycle(k)} className={cn("rounded-full border px-2.5 py-1 text-xs", t === "p" ? "border-[#e5361f] bg-[#e5361f] text-white" : t === "s" ? "border-[#f6b73c] bg-[#f6b73c]/25" : "text-muted-foreground")}>{mLabel(k)}</button>); })}</div>
        <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Joints</div>
        <div className="flex flex-wrap gap-1.5">{JOINTS.map((x) => <button key={x.id} onClick={() => setJ(j.includes(x.id) ? j.filter((y) => y !== x.id) : [...j, x.id])} className={cn("rounded-full border px-2.5 py-1 text-xs", j.includes(x.id) ? "border-[#1d8cff] bg-[#1d8cff] text-white" : "text-muted-foreground")}>{x.label}</button>)}</div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" className="mr-auto" onClick={() => { onSave({ mus: undefined, jt: undefined }); onClose(); }}>Reset to library</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={() => { onSave({ mus: { p, s }, jt: j }); onClose(); }}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}

/** The 3D body plus the muscle and joint list under it. */
function BodyPanel({ items, focus, title }: { items: RItem[]; focus: number | null; title: string }) {
  const shown = focus != null && items[focus] ? [items[focus]] : items;
  const { heat, sets } = React.useMemo(() => heatOf(S, shown), [JSON.stringify(shown)]);
  const joints = React.useMemo(() => [...new Set(shown.flatMap((it) => itemJoints(S, it)))], [JSON.stringify(shown)]);
  const rows = Object.entries(sets).sort((a, b) => b[1] - a[1]); const max = Math.max(1, ...rows.map((r) => r[1]));
  const [pick, setPick] = React.useState<Pick | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-2"><h3 className="mr-auto truncate text-sm font-semibold">{title}</h3>{pick?.key && sets[pick.key] ? <span className="text-xs text-muted-foreground num">{mLabel(pick.key)}: {+sets[pick.key].toFixed(1)} sets</span> : null}</div>
      <React.Suspense fallback={<div className="grid h-[380px] place-items-center rounded-xl border text-sm text-muted-foreground sm:h-[520px]">Loading 3D body…</div>}>
        <Anatomy3D heat={heat} joints={joints} back={backHeavy(heat)} onPick={setPick} className="h-[380px] sm:h-[520px]" />
      </React.Suspense>
      {rows.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid grid-cols-[96px_1fr_auto] items-center gap-x-2 gap-y-1 text-xs">
            {rows.slice(0, 10).map(([m, v]) => <React.Fragment key={m}><span className="truncate">{mLabel(m)}</span><span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: "linear-gradient(90deg,#f6b73c,#e5361f)" }} /></span><span className="whitespace-nowrap text-right text-muted-foreground num">{+v.toFixed(1)} sets</span></React.Fragment>)}
          </div>
          <div className="text-xs"><div className="mb-1 font-medium text-muted-foreground">Joints</div>{joints.length ? <div className="flex flex-wrap gap-1">{joints.map((j) => <span key={j} className="rounded-full bg-[#1d8cff]/12 px-2 py-0.5 font-medium text-[#1468c4] dark:text-[#6fb5ff]">{jLabel(j)}</span>)}</div> : <span className="text-muted-foreground">None picked</span>}</div>
        </div>) : <p className="text-center text-sm text-muted-foreground">Add exercises and the muscles they work light up here.</p>}
    </div>);
}

/* ---------- editor ---------- */
function Studio({ start, onBack, onPlay }: { start: Routine; onBack: () => void; onPlay: (r: Routine) => void }) {
  useStore(); useLib();
  const [d, setD] = React.useState<Routine>(() => JSON.parse(JSON.stringify(start)));
  const [addTo, setAddTo] = React.useState("Strength");
  const [pick, setPick] = React.useState(false); const [edit, setEdit] = React.useState<number | null>(null); const [focus, setFocus] = React.useState<number | null>(null);
  const exists = S.gym.routines.some((x) => x.id === d.id);
  const [base, setBase] = React.useState(() => JSON.stringify(start));
  const dirty = JSON.stringify(d) !== base;
  const kind = d.kind || kindOf(d);
  const setItem = (i: number, p: Partial<RItem>) => setD((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...p } : it)) }));
  const move = (i: number, k: number) => setD((x) => { const a = [...x.items]; [a[i], a[i + k]] = [a[i + k], a[i]]; return { ...x, items: a }; });
  const save = (quiet = false) => {
    if (!d.name.trim()) { toast("Give the routine a name."); return false; }
    const r = { ...d, name: d.name.trim(), kind, updated: new Date().toISOString() };
    update((S) => { const i = S.gym.routines.findIndex((x) => x.id === r.id); if (i >= 0) S.gym.routines[i] = r; else S.gym.routines.push(r); });
    setD(r); setBase(JSON.stringify(r)); if (!quiet) toast(`Saved “${r.name}”.`); return r;
  };
  const back = () => { if (dirty && d.items.length && !confirm("Leave without saving your changes?")) return; onBack(); };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={back}><ArrowLeft />Routines</Button>
        <div className="flex-1" />
        {exists && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => { if (confirm(`Delete routine “${d.name}”?`)) { update((S) => (S.gym.routines = S.gym.routines.filter((x) => x.id !== d.id))); onBack(); } }}><Trash2 />Delete</Button>}
        <Button variant="outline" size="sm" disabled={!d.items.length} onClick={() => { const r = save(true); if (r) onPlay(r); }}><Play />Start</Button>
        <Button variant="brand" size="sm" onClick={() => save()} disabled={exists && !dirty}>Save</Button>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,540px)]">
        <div className="order-2 space-y-3 lg:order-1">
          <Input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder={kind === "stretch" ? "Name, e.g. Morning hips" : "Name, e.g. Upper A"} className="h-11 text-lg font-semibold" aria-label="Routine name" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-muted p-0.5 text-sm">
              {(["session", "workout", "stretch"] as const).map((k) => <button key={k} onClick={() => setD({ ...d, kind: k, items: k === "session" ? d.items.map((it) => ({ ...it, phase: it.phase || "Strength" })) : d.items })} className={cn("flex items-center gap-1.5 rounded-md px-2.5 py-1", kind === k && "bg-background font-medium shadow-sm")}>{k === "workout" ? <Dumbbell className="h-3.5 w-3.5" /> : k === "stretch" ? <StretchHorizontal className="h-3.5 w-3.5" /> : <ListChecks className="h-3.5 w-3.5" />}{k === "workout" ? "Workout" : k === "stretch" ? "Stretching" : "Full session"}</button>)}
            </div>
            <span className="flex items-center gap-1 text-sm text-muted-foreground num"><Clock className="h-3.5 w-3.5" />about {estMinutes(S, d.items, S.gym.rest || 180)} min · {d.items.length} exercise{d.items.length === 1 ? "" : "s"}</span>
          </div>
          <Textarea value={d.note || ""} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="Notes (optional): when to do it, cues, what to feel" rows={2} />
          <div className="space-y-2">
            {d.items.map((it, i) => { const t = timed(it), lid = libIdOf(it.ex); const on = focus === i; return (
              <React.Fragment key={i}>{kind === "session" && it.phase !== d.items[i - 1]?.phase && <div className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{it.phase || "No phase"}</div>}
              <div className={cn("rounded-lg border bg-card p-2.5 transition-colors", on && "border-brand ring-1 ring-brand")} data-testid="ritem">
                <div className="flex items-start gap-1.5">
                  <div className="flex flex-col pt-0.5"><button disabled={!i} onClick={() => move(i, -1)} className="text-muted-foreground disabled:opacity-30" aria-label="Move up"><ChevronUp className="h-4 w-4" /></button><button disabled={i === d.items.length - 1} onClick={() => move(i, 1)} className="text-muted-foreground disabled:opacity-30" aria-label="Move down"><ChevronDown className="h-4 w-4" /></button></div>
                  <button className="min-w-0 flex-1 text-left" onClick={() => setFocus(on ? null : i)} title="Show this exercise on the body">
                    <span className="block truncate text-sm font-semibold">{i + 1}. {nameOf(it.ex)}</span>
                    <span className="mt-1 block"><Chips it={it} /></span>
                  </button>
                  {lid && <Button variant="ghost" size="icon-sm" aria-label="How to do it" onClick={() => openExDetail(lid)}><Info /></Button>}
                  <Button variant="ghost" size="icon-sm" aria-label="Edit muscles and joints" onClick={() => setEdit(i)}><Pencil /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Remove" onClick={() => { setD({ ...d, items: d.items.filter((_, j) => j !== i) }); setFocus(null); }}><X /></Button>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6 text-xs text-muted-foreground">
                  <Input type="number" inputMode="numeric" min={1} value={it.sets} onChange={(e) => setItem(i, { sets: Math.max(1, +e.target.value || 1) })} className="h-8 w-12 px-1 text-center" aria-label="Sets" /><span>{kind === "stretch" ? "rounds ×" : "sets ×"}</span>
                  {t ? <><Input type="number" inputMode="numeric" min={5} step={5} value={holdOf(it)} onChange={(e) => { const h = Math.max(1, +e.target.value || 30); setItem(i, { hold: h, reps: h + "s" }); }} className="h-8 w-14 px-1 text-center" aria-label="Hold seconds" /><span>sec hold</span>
                    <label className="ml-1 flex items-center gap-1.5 rounded-md border px-2 py-1"><input type="checkbox" checked={!!it.side} onChange={(e) => setItem(i, { side: e.target.checked })} className="accent-[hsl(var(--brand))]" />each side</label></>
                    : <><Input value={it.reps} onChange={(e) => setItem(i, { reps: e.target.value })} className="h-8 w-16 px-1 text-center" aria-label="Reps" /><span>reps</span></>}
                  <button className="ml-1 rounded-md border px-2 py-1 hover:bg-accent" onClick={() => setItem(i, t ? { hold: undefined, reps: "8-12", side: undefined } : { hold: holdOf(it), reps: holdOf(it) + "s" })}>{t ? "Use reps" : "Use a timer"}</button>
                  {t && holdOf(it) >= 120 && <span>({Math.round(holdOf(it) / 60)} min)</span>}
                  <Input value={it.note || ""} onChange={(e) => setItem(i, { note: e.target.value || undefined })} placeholder="Cue (optional)" className="h-8 min-w-[140px] flex-1 text-xs" aria-label="Cue" />
                  {kind !== "stretch" && !t && <Select value={String(it.rest ?? "d")} onValueChange={(v) => setItem(i, { rest: v === "d" ? undefined : +v })}><SelectTrigger className="h-8 w-[124px]"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="d">Rest: {mmss(S.gym.rest || 180)}</SelectItem>{[30, 60, 90, 120, 180, 240, 300].map((s) => <SelectItem key={s} value={String(s)}>Rest {mmss(s)}</SelectItem>)}</SelectContent></Select>}
                  {kind === "session" && <Select value={it.phase || "Strength"} onValueChange={(v) => setD((x) => { const items = x.items.map((y, j) => (j === i ? { ...y, phase: v } : y)); return { ...x, items: sortPhases(items) }; })}><SelectTrigger className="h-8 w-[132px]"><SelectValue /></SelectTrigger><SelectContent>{PHASES.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent></Select>}
                </div>
              </div></React.Fragment>); })}
            {!d.items.length && <Empty>No exercises yet. Add some from your list or the library of 2,000.</Empty>}
            <div className="flex gap-2">
              {kind === "session" && <Select value={addTo} onValueChange={setAddTo}><SelectTrigger className="h-11 w-[150px]" aria-label="Add to phase"><SelectValue /></SelectTrigger><SelectContent>{PHASES.map((p) => <SelectItem key={p} value={p}>To: {p}</SelectItem>)}</SelectContent></Select>}
              <Button variant="outline" className="flex-1" size="lg" onClick={() => setPick(true)}><Plus />Add {kind === "stretch" ? "stretches" : "exercises"}</Button>
            </div>
          </div>
        </div>
        <div className="order-1 lg:order-2"><div className="lg:sticky lg:top-[72px]"><BodyPanel items={d.items} focus={focus} title={focus != null && d.items[focus] ? nameOf(d.items[focus].ex) : d.name || "This routine"} /></div></div>
      </div>
      <WorkoutBuilder open={pick} onClose={() => setPick(false)} title={`Add to ${d.name || "routine"}`} existing={d.items}
        actions={[{ label: "Add to routine", brand: true, fn: (items) => setD((x) => { const add = items.map((b): RItem => ({ ...(isTimed(S, b.ex) ? { ...b, hold: parseInt(b.reps) || 30, reps: (parseInt(b.reps) || 30) + "s", sets: kind !== "workout" ? Math.min(b.sets, 2) : b.sets } : b), ...(kind === "session" ? { phase: addTo } : {}) })); return { ...x, items: kind === "session" ? sortPhases([...x.items, ...add]) : [...x.items, ...add] }; }) }]} />
      <MuscleEditor it={edit != null ? d.items[edit] : null} onClose={() => setEdit(null)} onSave={(p) => edit != null && setItem(edit, p)} />
    </div>);
}

/* ---------- guided player (stretching routines and full sessions) ---------- */
// A routine becomes a list of steps. Timed steps count down and move on by themselves; in a session, reps-based
// sets wait for "Set done" and are followed by a full-screen rest. Nothing needs the phone between steps.
type Step = { i: number; set: number; side: "" | "Left" | "Right"; secs: number; mode: "timed" | "auto" | "manual"; reps?: string };
const isCalm = (it: RItem) => libById(libIdOf(it.ex))?.c === "recovery";
const restOf = (it: RItem) => it.rest ?? (S.gym.rest || 180);
/** Target reps for set n: "10/5/3" gives one count per set, else the same count every set. */
const repsAt = (it: RItem, set: number) => { const p = String(it.reps).split("/"); return parseInt(p[Math.min(set, p.length) - 1]) || null; };
export function buildSteps(r: Routine): Step[] {
  const session = kindOf(r) === "session";
  return r.items.flatMap((it, i) => {
    const mode: Step["mode"] = timed(it) ? "timed" : session ? "manual" : "auto";
    const secs = mode === "timed" ? holdOf(it) : mode === "auto" ? Math.max(10, (parseInt(it.reps) || 10) * 3) : 0;
    const one = (set: number, side: Step["side"]): Step => ({ i, set, side, secs, mode, reps: mode === "timed" ? undefined : it.reps });
    return Array.from({ length: it.sets }, (_, k) => (it.side ? [one(k + 1, "Left"), one(k + 1, "Right")] : [one(k + 1, "")])).flat();
  });
}
const mmss = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s));
const say = (on: boolean, t: string) => { if (!on) return; try { const u = new SpeechSynthesisUtterance(t); u.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} };
let AC: AudioContext | null = null;
const tone = (f = 880, n = 1) => { try { AC ||= new (window.AudioContext || (window as any).webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); for (let k = 0; k < n; k++) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; o.connect(g); g.connect(AC.destination); const t = AC.currentTime + k * 0.25; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.21); } navigator.vibrate?.(150); } catch {} };

/** Box breathing guide: 4 s in, 4 hold, 4 out, 4 hold. */
function Breath({ t }: { t: number }) {
  const k = Math.floor(t / 4) % 4; const f = (t % 4) / 4;
  const scale = k === 0 ? 0.55 + 0.45 * f : k === 1 ? 1 : k === 2 ? 1 - 0.45 * f : 0.55;
  return (
    <div className="grid place-items-center gap-2">
      <div className="grid h-40 w-40 place-items-center"><div className="h-40 w-40 rounded-full bg-[#1d8cff]/25 transition-transform duration-200" style={{ transform: `scale(${scale})` }} /></div>
      <div className="text-sm font-medium text-muted-foreground">{["Breathe in", "Hold", "Breathe out", "Hold"][k]}</div>
    </div>);
}

type Ph = "ready" | "work" | "rest" | "done";
export function SessionPlayer({ r, onClose }: { r: Routine | null; onClose: () => void }) {
  useStore();
  const steps = React.useMemo(() => (r ? buildSteps(r) : []), [r]);
  const [n, setN] = React.useState(0); const [ph, setPh] = React.useState<Ph>("ready");
  const [left, setLeft] = React.useState(5); const [paused, setPaused] = React.useState(false); const [voice, setVoice] = React.useState(true);
  const [wr, setWr] = React.useState<{ w: string; r: string }>({ w: "", r: "" });
  const end = React.useRef(0); const beeped = React.useRef(-1); const started = React.useRef(""); const workAt = React.useRef(0);
  const done = React.useRef<Map<number, { w?: number | null; r?: number | null }>>(new Map());
  const [, tick] = React.useState(0);
  // camera pose check: pause holds while he's off the mat, nudge him back, count reps
  const [cam, setCam0] = React.useState(() => { try { return localStorage.getItem("lp2-pose") === "1"; } catch { return false; } });
  const setCam = (v: boolean) => { setCam0(v); try { localStorage.setItem("lp2-pose", v ? "1" : "0"); } catch {} };
  const [inFrame, setInFrame] = React.useState(true); const awaySince = React.useRef(0); const nudged = React.useRef(0);
  const [rule, setRule] = React.useState<RepRule | null>(null);
  React.useEffect(() => { let off = false; import("./PoseCam").then((m) => { if (off || !r) return; const s = steps[n]; setRule(s && s.mode === "manual" ? m.repRule(itemMuscles(S, r.items[s.i]).p) : null); }); return () => { off = true; }; }, [n, r]);

  const prefill = (k: number) => {
    const s = steps[k]; if (!s || s.mode !== "manual" || !r) return;
    const it = r.items[s.i]; const prevHere = [...done.current.entries()].filter(([j]) => steps[j].i === s.i).pop()?.[1];
    const last = it.warm ? undefined : lastFor(S, it.ex)?.sets[s.set - 1];
    const src = prevHere || last;
    setWr({ w: src?.w != null ? String(src.w) : "", r: !it.warm && src?.r != null ? String(src.r) : String(repsAt(it, s.set) || "") });
  };
  const announce = (k: number, what: Ph) => {
    const s = steps[k], it = r!.items[s.i]; const nm = nameOf(it.ex);
    if (what === "ready") say(voice, `${s.set === 1 && !(s.side === "Right") && it.phase && (!k || r!.items[steps[k - 1].i].phase !== it.phase) ? it.phase + ". " : ""}Next: ${nm}${s.side ? `, ${s.side.toLowerCase()} side` : ""}`);
    else if (s.mode === "manual") say(voice, `${nm}${s.side ? `, ${s.side.toLowerCase()} side` : ""}. Set ${s.set} of ${it.sets}. ${repsAt(it, s.set) ?? it.reps} reps.`);
  };
  const go = (k: number, what?: Ph) => {
    if (!r) return;
    if (k >= steps.length) { setPh("done"); tone(660, 3); say(voice, "Session complete. Nice work."); return; }
    k = Math.max(0, k); const s = steps[k];
    const next: Ph = what || (s.mode === "manual" ? "work" : "ready");
    setN(k); setPh(next); beeped.current = -1;
    if (next === "ready") { const secs = s.secs >= 120 ? 10 : 5; end.current = Date.now() + secs * 1000; setLeft(secs); }
    if (next === "work") { workAt.current = Date.now(); if (s.mode !== "manual") { end.current = Date.now() + s.secs * 1000; setLeft(s.secs); } else prefill(k); }
    announce(k, next);
  };
  const rest = (k: number) => { // after step k, before k + 1
    const it = r!.items[steps[k].i]; const secs = restOf(it);
    setN(k + 1); setPh("rest"); end.current = Date.now() + secs * 1000; setLeft(secs); beeped.current = -1;
    say(voice, `Rest ${secs >= 60 ? Math.round(secs / 60) + " minute" + (secs >= 120 ? "s" : "") : secs + " seconds"}. Phone down.`);
  };
  const complete = (k: number, res?: { w?: number | null; r?: number | null }) => {
    done.current.set(k, res || {});
    const s = steps[k], nx = steps[k + 1];
    if (!nx) return go(k + 1);
    if (s.mode === "timed" && nx.i === s.i && s.side === "Left" && nx.side === "Right") { tone(880, 2); say(voice, "Switch sides."); setN(k + 1); setPh("work"); end.current = Date.now() + nx.secs * 1000 + 3000; setLeft(nx.secs + 3); return; }
    if (s.mode === "manual" && nx.i === s.i && s.side === "Left" && nx.side === "Right") { tone(880, 2); return go(k + 1, "work"); } // both sides, then rest
    if (s.mode === "manual" && restOf(r!.items[s.i]) > 0) return rest(k);
    go(k + 1);
  };

  React.useEffect(() => { if (!r) return; started.current = new Date().toISOString(); done.current = new Map(); setPaused(false); go(0); }, [r]);
  // keep the screen on for the whole session
  React.useEffect(() => { if (!r) return; let lock: any; const get = () => (navigator as any).wakeLock?.request("screen").then((l: any) => (lock = l)).catch(() => {}); get(); const v = () => document.visibilityState === "visible" && get(); document.addEventListener("visibilitychange", v); return () => { document.removeEventListener("visibilitychange", v); lock?.release?.(); }; }, [r]);
  React.useEffect(() => {
    if (!r || paused || ph === "done") return;
    const t = setInterval(() => {
      tick((x) => x + 1);
      const s = steps[n]; if (!s) return;
      if (cam && !inFrame) {
        const away = (Date.now() - awaySince.current) / 1000;
        if (ph === "work" && s.mode !== "manual") { end.current += 200; return; } // hold the clock until he's back
        if (away > 20 && Date.now() - nudged.current > 30000) { nudged.current = Date.now(); tone(520, 2); say(voice, ph === "rest" ? "Phone down. Back to the mat." : "Come back to your set."); }
      }
      if (ph === "work" && s.mode === "manual") return;
      const ms = end.current - Date.now(); const sec = Math.max(0, Math.ceil(ms / 1000)); setLeft(sec);
      if (ms > 0) {
        if ((ph === "work" || ph === "rest") && sec <= 3 && beeped.current !== sec) { beeped.current = sec; tone(990); }
        if (ph === "rest" && sec === 10 && beeped.current !== 10) { beeped.current = 10; say(voice, `Ten seconds. Next: ${nameOf(r.items[s.i].ex)}`); }
        return;
      }
      if (ph === "ready") { tone(880, 2); say(voice, `${s.side ? s.side + " side. " : ""}${s.mode === "auto" ? s.reps + " reps. Go." : isCalm(r.items[s.i]) ? "Begin." : "Go."}`); setPh("work"); workAt.current = Date.now(); end.current = Date.now() + s.secs * 1000; setLeft(s.secs); beeped.current = -1; }
      else if (ph === "rest") { tone(880, 2); go(n); }
      else complete(n);
    }, 200);
    return () => clearInterval(t);
  }, [r, paused, ph, n, voice, cam, inFrame]);
  if (!r) return null;

  const finish = () => {
    if (done.current.size) {
      const w: Workout = { id: "w-" + uid(), start: started.current, end: new Date().toISOString(), name: r.name, routine: r.id || null,
        ex: r.items.map((it, i) => ({ id: uid(), ex: it.ex, target: targetText(it), sets: [...done.current.entries()].filter(([k]) => steps[k].i === i && steps[k].side !== "Right")
          .map(([k, v]) => ({ w: v.w ?? null, r: v.r ?? (steps[k].mode === "timed" ? holdOf(it) : repsAt(it, steps[k].set)), done: true, ...(it.warm ? { warm: true } : {}) })) })).filter((e) => e.sets.length && exById(S, e.ex)) };
      update((S) => S.workouts.push(w)); toast(`Saved ${r.name}: ${done.current.size} sets and holds.`);
    }
    try { speechSynthesis.cancel(); } catch {}
    onClose();
  };

  const st = steps[Math.min(n, steps.length - 1)]; const it = st && r.items[st.i]; const lib = it && libById(libIdOf(it.ex));
  const nextSt = ph === "rest" ? st : steps[n + 1]; const nextIt = nextSt && r.items[nextSt.i];
  const total = ph === "ready" ? (st?.secs >= 120 ? 10 : 5) : ph === "rest" ? restOf(r.items[steps[n - 1]?.i ?? 0]) : st?.secs || 1;
  const phases = [...new Set(r.items.map((x) => x.phase).filter(Boolean))] as string[];
  const calm = it && isCalm(it) && ph === "work";
  const elapsed = Math.floor((Date.now() - workAt.current) / 1000);
  return (
    <Dialog open onOpenChange={(o) => !o && finish()}>
      <DialogContent className="flex h-[94dvh] max-h-[94dvh] max-w-md flex-col gap-3 p-5" data-testid="player">
        <DialogTitle className="pr-8 text-base">{r.name}</DialogTitle>
        {phases.length > 1 ? (
          <div className="flex gap-1">{phases.map((p) => { const idx = steps.map((s, k) => (r.items[s.i].phase === p ? k : -1)).filter((k) => k >= 0); const doneN = idx.filter((k) => done.current.has(k)).length; const cur = it?.phase === p && ph !== "done"; return (
            <div key={p} className="min-w-0 flex-1"><div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-brand transition-all" style={{ width: `${(doneN / Math.max(1, idx.length)) * 100}%` }} /></div><div className={cn("mt-1 truncate text-[10px]", cur ? "font-semibold text-foreground" : "text-muted-foreground")}>{p}</div></div>); })}</div>
        ) : <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-brand transition-all" style={{ width: `${(done.current.size / Math.max(1, steps.length)) * 100}%` }} /></div>}
        {cam && ph !== "done" && <React.Suspense fallback={null}>
          <PoseCam rule={rule} countKey={`${n}-${ph}`} className="absolute right-3 top-[86px] z-10 h-24 w-[72px] shadow-lg ring-2 ring-background"
            onPresence={(v) => { setInFrame(v); if (!v) awaySince.current = Date.now(); else if (Date.now() - awaySince.current > 3000) say(voice, "Welcome back."); }}
            onRep={(k) => { setWr((x) => ({ ...x, r: String(k) })); say(voice, String(k)); }} />
        </React.Suspense>}
        {cam && !inFrame && ph !== "done" && <div className="rounded-md bg-amber-500/15 px-3 py-1.5 text-center text-sm font-medium text-amber-700 dark:text-amber-300" data-testid="away">{ph === "work" && st?.mode !== "manual" ? "Paused: step back into the frame" : "Out of frame. Phone down, back to the mat."}</div>}
        {ph === "done" ? <div className="grid flex-1 place-items-center text-center"><div><div className="text-4xl">✓</div><div className="mt-2 text-lg font-semibold">Session complete</div><div className="text-sm text-muted-foreground">{done.current.size} sets and holds, {Math.round((Date.now() - new Date(started.current).getTime()) / 60000)} min</div></div></div>
          : ph === "rest" ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 text-center" data-testid="rest">
              <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Rest · phone down</div>
              <div className="text-8xl font-bold tabular-nums" data-testid="countdown">{mmss(left)}</div>
              <div className="h-1 w-48 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground/60" style={{ width: `${(left / Math.max(1, total)) * 100}%` }} /></div>
              <Breath t={total - left} />
              {nextIt && <div className="text-sm text-muted-foreground">Next: <b className="text-foreground">{nameOf(nextIt.ex)}</b>, set {nextSt.set} of {nextIt.sets}{nextSt.side ? ` (${nextSt.side.toLowerCase()})` : ""}</div>}
              <div className="flex gap-2"><Button variant="outline" onClick={() => { end.current += 30000; setLeft((x) => x + 30); }}>+30 s</Button><Button variant="outline" onClick={() => go(n)}>Skip rest</Button></div>
            </div>)
          : it && <div className="flex min-h-0 flex-1 flex-col items-center gap-3 text-center">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{it.phase ? it.phase + " · " : ""}{ph === "ready" ? "Get ready" : st.mode === "manual" ? `Set ${st.set} of ${it.sets}` : st.mode === "auto" ? `${st.reps} reps` : calm ? "Breathe" : "Hold"}{st.mode !== "manual" && it.sets > 1 ? ` · round ${st.set} of ${it.sets}` : ""}</div>
            <button className="text-xl font-bold hover:underline" onClick={() => lib && openExDetail(lib.id)}>{nameOf(it.ex)}</button>
            {it.note && <div className="-mt-1 text-sm text-muted-foreground">{it.note}</div>}
            {st.side && <div className="rounded-full bg-[#1d8cff]/12 px-3 py-0.5 text-sm font-semibold text-[#1468c4] dark:text-[#6fb5ff]">{st.side} side</div>}
            {calm ? <div className="grid flex-1 place-items-center"><Breath t={st.secs - left} /></div> : (
              <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-3">
                {lib?.im.length ? <img src={imgUrl(lib)} alt="" className="max-h-[170px] min-w-0 flex-1 rounded-lg bg-white object-contain" /> : null}
                <div className="w-[110px] shrink-0"><MuscleMap load={heatOf(S, [it]).sets} /></div>
              </div>)}
            {st.mode === "manual" && ph === "work" ? (
              <div className="w-full space-y-3">
                <div className="text-sm text-muted-foreground">Target {repsAt(it, st.set) ?? it.reps} reps{st.side ? ` · ${st.side.toLowerCase()} side` : ""}{it.warm ? " · warm-up" : ""} · {mmss(elapsed)} in this set{cam && rule ? " · camera is counting" : ""}</div>
                <div className="flex items-center justify-center gap-2">
                  <label className="text-xs text-muted-foreground">kg<Input inputMode="decimal" type="number" step="any" value={wr.w} onChange={(e) => setWr({ ...wr, w: e.target.value })} className="mt-1 h-12 w-24 text-center text-xl num" /></label>
                  <label className="text-xs text-muted-foreground">reps<Input inputMode="numeric" type="number" value={wr.r} onChange={(e) => setWr({ ...wr, r: e.target.value })} className="mt-1 h-12 w-20 text-center text-xl num" /></label>
                </div>
                <Button size="lg" variant="brand" className="h-14 w-full text-lg" onClick={() => { tone(880); complete(n, { w: wr.w === "" ? null : +wr.w, r: wr.r === "" ? null : +wr.r }); }} data-testid="set-done">Set done</Button>
              </div>) : <>
              <div className={cn("font-bold tabular-nums", st.secs >= 60 ? "text-6xl" : "text-7xl", ph === "ready" && "text-muted-foreground")} data-testid="countdown">{mmss(left)}</div>
              <div className="h-1 w-40 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground/60" style={{ width: `${(left / Math.max(1, total)) * 100}%` }} /></div></>}
            <div className="text-xs text-muted-foreground">{nextIt ? `Next: ${nameOf(nextIt.ex)}${nextSt.side ? ` (${nextSt.side.toLowerCase()})` : ""}` : "Last one"}</div>
          </div>}
        <div className="flex items-center justify-center gap-2">
          {ph !== "done" && <>
            <Button variant="ghost" size="icon" aria-label={cam ? "Turn camera check off" : "Turn camera check on"} aria-pressed={cam} onClick={() => { setCam(!cam); setInFrame(true); }}>{cam ? <Camera /> : <CameraOff />}</Button>
            <Button variant="ghost" size="icon" aria-label={voice ? "Mute voice" : "Turn voice on"} onClick={() => setVoice(!voice)}>{voice ? <Volume2 /> : <VolumeX />}</Button>
            <Button variant="outline" size="icon" aria-label="Back" onClick={() => go(ph === "rest" ? n - 1 : n - 1)}><SkipBack /></Button>
            {!(st?.mode === "manual" && ph === "work") && <Button size="lg" variant="brand" className="w-28" onClick={() => { if (paused) end.current = Date.now() + left * 1000; setPaused(!paused); }}>{paused ? <><Play />Resume</> : <><Pause />Pause</>}</Button>}
            <Button variant="outline" size="icon" aria-label="Skip" onClick={() => { if (ph === "rest") go(n); else go(n + 1); }}><SkipForward /></Button>
          </>}
          <Button variant={ph === "done" ? "brand" : "ghost"} onClick={finish}>{ph === "done" ? "Save and close" : "End"}</Button>
        </div>
      </DialogContent>
    </Dialog>);
}

/* ---------- starter sessions ---------- */
// [library id, sets, seconds (a hold or timed block) or reps, options]. Gentle on the AC joint: no dips, upright rows,
// wide-grip or overhead pressing, or cross-body stretches; presses are neutral-grip floor presses that stop the elbows at the floor.
type TItem = [string, number, number | string, { side?: boolean; rest?: number; note?: string; warm?: boolean }?];
type Template = { id: string; name: string; blurb: string; phases: [string, TItem[]][] };
export const SESSIONS: Template[] = [{
  id: "ac-full", name: "Full session · AC-friendly",
  blurb: "Warm-up, shoulder care for your tender left AC joint, full-body strength with 3-minute rests, a 10-minute jog, breathing and a cool-down. About 75 minutes.",
  phases: [
    ["Warm-up", [["Walking_Treadmill", 1, 300, { note: "Brisk walk, slight incline" }], ["Arm_Circles", 1, 30, { note: "Small circles, below shoulder height" }], ["vjp-open-book", 1, 30, { side: true }], ["Worlds_Greatest_Stretch", 1, 30, { side: true }]]],
    ["Shoulder care", [["vjp-pendulum", 2, 45, { note: "Left arm hanging, right hand on the bench" }], ["vjp-scap-squeeze", 2, "12", { rest: 30 }], ["Band_Pull_Apart", 2, "15", { rest: 45, note: "Arms at chest height or lower" }], ["External_Rotation_with_Band", 2, "12", { rest: 45, note: "Each arm, left arm lighter. Elbow tucked to your side" }], ["vjp-low-pec-stretch", 2, 30, { side: true, note: "Left side: ease in, stop before any pinch on top of the shoulder" }]]],
    ["Strength", [["Goblet_Squat", 3, "8-10", { rest: 180 }], ["Dumbbell_Floor_Press", 3, "8-10", { rest: 180, note: "Neutral grip, palms facing. Stop if the top of the left shoulder pinches" }], ["One-Arm_Dumbbell_Row", 3, "10", { rest: 120, note: "Each arm" }], ["Romanian_Deadlift", 3, "8", { rest: 180 }], ["vjp-band-face-pull", 2, "15", { rest: 90, note: "Pull to the chin, not above" }], ["Dead_Bug", 2, "10", { rest: 60 }]]],
    ["Cardio", [["Jogging_Treadmill", 1, 600, { note: "Easy pace, you can still talk" }]]],
    ["Meditation", [["vjp-box-breathing", 1, 180], ["vjp-meditation", 1, 300]]],
    ["Cool-down", [["Walking_Treadmill", 1, 180, { note: "Slow walk" }], ["Childs_Pose", 1, 45], ["vjp-pigeon", 1, 45, { side: true }], ["Hamstring_Stretch", 1, 30, { side: true }], ["Kneeling_Hip_Flexor", 1, 30, { side: true }]]],
  ],
}, {
  id: "day1-lower", name: "Day 1 (Mon) · Lower strength",
  blurb: "AC-joint shoulder warm-up, 3 minutes of dynamic mobility, squat ramp-up, then heavy squats, single-leg and hamstring work. Workout block about 40 minutes. Shoulder note: take a wider grip than usual on the squat so the left shoulder isn't cranked back. If the bar still bothers the AC joint, swap to a dumbbell goblet squat (one 18 kg dumbbell at the chest, 3 x 12 with a 3-second descent) or a front squat with arms crossed.",
  phases: [
    ["Shoulder care", [
      ["vjp-scap-wall-slide", 1, "10", { rest: 20, note: "Forearms on wall, slide up only as far as pain-free" }],
      ["Band_Pull_Apart", 2, "15", { rest: 30, note: "Palms up. Squeeze shoulder blades, no shrugging" }],
      ["External_Rotation_with_Band", 2, "15", { side: true, rest: 30, note: "Elbow at your side, towel between elbow and ribs" }],
      ["vjp-prone-yt", 1, "8/8", { rest: 20, note: "Prone on the bench, thumbs up, no weight. 8 Y, then 8 T" }],
      ["vjp-scap-pushup", 1, "10", { rest: 20, note: "On knees or against the wall. Only the shoulder blades move" }],
      ["vjp-iso-wall-press", 3, 20, { rest: 20, note: "Left arm. About 50% effort, should feel easy" }],
    ]],
    ["Mobility", [
      ["vjp-leg-swings", 1, 30, { side: true, note: "10 forward-back and 10 side to side" }],
      ["Bodyweight_Squat", 1, "10", { rest: 0 }],
      ["Worlds_Greatest_Stretch", 1, 30, { side: true, note: "4 per side" }],
      ["vjp-cat-cow", 1, 40, { note: "8 slow rounds" }],
    ]],
    ["Strength", [
      ["Barbell_Squat", 3, "10/5/3", { rest: 60, warm: true, note: "Ramp-up in the rack: empty bar x 10, about 50% x 5, about 70% x 3. Wider grip than usual" }],
      ["Barbell_Squat", 4, "5", { rest: 165, note: "RIR 2 · rest 2.5-3 min · wider grip. Sore AC joint? Swap to goblet squat 18 kg 3 x 12 (3 s down) or a cross-arm front squat" }],
      ["Romanian_Deadlift", 3, "8", { rest: 120, note: "RIR 2" }],
      ["vjp-bulgarian-split-squat", 3, "8", { side: true, rest: 90, note: "RIR 2 · rear foot on the bench" }],
      ["vjp-sl-hip-thrust", 3, "10", { side: true, rest: 60, note: "RIR 1-2 · shoulders on the bench" }],
      ["vjp-sl-calf-raise", 3, "12", { side: true, rest: 60, note: "RIR 1 · hold a dumbbell" }],
      ["Dead_Bug", 3, "16", { rest: 45, note: "Slow. 8 per side, alternating" }],
    ]],
  ],
}];
export async function addSession(t: Template) {
  await loadLib();
  let out: Routine | undefined;
  update((S) => {
    out = S.gym.routines.find((r) => r.name === t.name);
    if (out) return;
    const items: RItem[] = t.phases.flatMap(([phase, list]) => list.flatMap(([id, sets, amt, o]) => { const x = libById(id); if (!x) return []; const ex = ensureFromLib(S, x);
      return [{ ex, sets, phase, ...(typeof amt === "number" ? { hold: amt, reps: amt + "s" } : { reps: amt }), ...(o?.side ? { side: true } : {}), ...(o?.rest != null ? { rest: o.rest } : {}), ...(o?.note ? { note: o.note } : {}), ...(o?.warm ? { warm: true } : {}) }]; }));
    out = { id: "r-" + uid(), name: t.name, kind: "session", items, note: t.blurb, updated: new Date().toISOString() };
    S.gym.routines.unshift(out);
  });
  return out!;
}

/* ---------- the tab ---------- */
export function RoutinesTab({ onStartWorkout }: { onStartWorkout: (r: Routine) => void }) {
  useStore(); useLib();
  const [open, setOpen] = React.useState<Routine | null>(null); const [play, setPlay] = React.useState<Routine | null>(null);
  const [f, setF] = React.useState<"all" | "workout" | "stretch" | "session">(() => { try { return (localStorage.getItem("lp2-rfilter") as any) || "all"; } catch { return "all"; } });
  const setFilter = (v: typeof f) => { setF(v); try { localStorage.setItem("lp2-rfilter", v); } catch {} };
  const start = (r: Routine) => (kindOf(r) !== "workout" ? setPlay(r) : onStartWorkout({ ...r, items: r.items.map((it) => (it.hold ? { ...it, reps: it.hold + "s" } : it)) }));
  const lastOf = (r: Routine) => S.workouts.filter((w) => w.routine === r.id && w.end).sort((a, b) => b.start.localeCompare(a.start))[0];
  const list = S.gym.routines.filter((r) => f === "all" || kindOf(r) === f);
  React.useEffect(() => { window.scrollTo(0, 0); }, [open]);
  if (open) return <><Studio key={open.id} start={open} onBack={() => setOpen(null)} onPlay={(r) => start(r)} /><SessionPlayer r={play} onClose={() => setPlay(null)} /></>;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" variant="brand" onClick={() => setOpen({ id: "r-" + uid(), name: "", items: [], kind: "session" })}><ListChecks />New full session</Button>
        <Button size="lg" variant="outline" onClick={() => setOpen({ id: "r-" + uid(), name: "", items: [], kind: "workout" })}><Dumbbell />New workout routine</Button>
        <Button size="lg" variant="outline" onClick={() => setOpen({ id: "r-" + uid(), name: "", items: [], kind: "stretch" })}><StretchHorizontal />New stretching routine</Button>
      </div>
      {SESSIONS.filter((t) => !S.gym.routines.some((r) => r.name === t.name)).map((t) => (
        <Card key={t.id} className="border-brand/40 bg-brand/5"><CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1"><div className="font-semibold">{t.name}</div><div className="text-sm text-muted-foreground">{t.blurb} Check the shoulder work with your physio.</div></div>
          <div className="flex gap-2"><Button variant="outline" onClick={async () => setOpen(await addSession(t))}><Pencil />Add and edit</Button><Button variant="brand" onClick={async () => setPlay(await addSession(t))}><Play />Start now</Button></div>
        </CardContent></Card>))}
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Your routines</h2>
        <div className="flex rounded-lg bg-muted p-0.5 text-xs">{([["all", "All"], ["session", "Sessions"], ["workout", "Workouts"], ["stretch", "Stretching"]] as const).map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={cn("rounded-md px-2.5 py-1", f === k && "bg-background font-medium shadow-sm")}>{l}</button>)}</div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => { const l = lastOf(r), k = kindOf(r); const load = heatOf(S, r.items).sets; return (
          <Card key={r.id} className="overflow-hidden" data-testid="routine-card">
            <CardContent className="flex gap-3 p-3">
              <button className="w-[84px] shrink-0 rounded-md bg-muted/50 p-1" onClick={() => setOpen(r)} aria-label={`Open ${r.name}`}><MuscleMap load={load} /></button>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start gap-1"><button className="mr-auto min-w-0 text-left" onClick={() => setOpen(r)}><span className="block truncate font-semibold">{r.name}</span><span className="block text-xs text-muted-foreground">{k === "stretch" ? "Stretching" : k === "session" ? "Full session" : "Workout"} · {r.items.length} · ~{estMinutes(S, r.items, S.gym.rest || 180)} min · {l ? `last ${fmtDay(l.start.slice(0, 10))}` : "not done yet"}</span></button></div>
                <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.items.map((it) => nameOf(it.ex)).join(" · ")}</div>
                <div className="mt-auto flex gap-2 pt-2"><Button size="sm" className="flex-1" onClick={() => start(r)}><Play />{k === "workout" ? "Start" : "Follow along"}</Button><Button size="sm" variant="outline" onClick={() => setOpen(r)}><Pencil />Edit</Button></div>
              </div>
            </CardContent>
          </Card>); })}
      </div>
      {!list.length && <Empty>{f === "stretch" ? "No stretching routines yet. Make one, or add Daily mobility or Full-body flexibility from Programs below." : "No routines yet."}</Empty>}
      <Programs className="pt-4" onStart={start} />
      <SessionPlayer r={play} onClose={() => setPlay(null)} />
    </div>);
}
