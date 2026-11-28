// Workouts › Routines: build workout and stretching routines, see the muscles and joints they work on a 3D body,
// and play stretching routines as a hands-free hold timer.
import * as React from "react";
import { cn } from "@/lib/utils";
import { S, update, useStore, toast } from "@/lib/store";
import { Routine, RItem, exById, Workout } from "@/lib/model";
import { uid, fmtDay } from "@/lib/date";
import { MKEYS, JOINTS, mLabel, jLabel, itemMuscles, itemJoints, isTimed, isStretch, heat as heatOf, estMinutes, backHeavy } from "@/lib/anatomy";
import { imgUrl, libById, useLib } from "@/lib/exlib";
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
import { ArrowLeft, ChevronDown, ChevronUp, Clock, Dumbbell, Info, Pause, Pencil, Play, Plus, SkipBack, SkipForward, StretchHorizontal, Trash2, Volume2, VolumeX, X } from "lucide-react";

const Anatomy3D = React.lazy(() => import("./Anatomy3D"));

/** A routine is a stretching routine if he said so, or if most of its steps are stretches or holds. */
export function kindOf(r: Routine): "workout" | "stretch" {
  if (r.kind) return r.kind;
  if (!r.items.length) return "workout";
  const st = r.items.filter((it) => isStretch(S, it.ex)).length;
  return st / r.items.length >= 0.6 ? "stretch" : "workout";
}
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
              {(["workout", "stretch"] as const).map((k) => <button key={k} onClick={() => setD({ ...d, kind: k })} className={cn("flex items-center gap-1.5 rounded-md px-3 py-1", kind === k && "bg-background font-medium shadow-sm")}>{k === "workout" ? <Dumbbell className="h-3.5 w-3.5" /> : <StretchHorizontal className="h-3.5 w-3.5" />}{k === "workout" ? "Workout" : "Stretching"}</button>)}
            </div>
            <span className="flex items-center gap-1 text-sm text-muted-foreground num"><Clock className="h-3.5 w-3.5" />about {estMinutes(S, d.items, S.gym.rest || 90)} min · {d.items.length} exercise{d.items.length === 1 ? "" : "s"}</span>
          </div>
          <Textarea value={d.note || ""} onChange={(e) => setD({ ...d, note: e.target.value })} placeholder="Notes (optional): when to do it, cues, what to feel" rows={2} />
          <div className="space-y-2">
            {d.items.map((it, i) => { const t = timed(it), lid = libIdOf(it.ex); const on = focus === i; return (
              <div key={i} className={cn("rounded-lg border bg-card p-2.5 transition-colors", on && "border-brand ring-1 ring-brand")} data-testid="ritem">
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
                  {kind === "workout" && <Select value={String(it.rest ?? "")} onValueChange={(v) => setItem(i, { rest: v === "d" ? undefined : +v })}><SelectTrigger className="h-8 w-[118px]"><SelectValue placeholder="Rest: default" /></SelectTrigger><SelectContent><SelectItem value="d">Rest: default</SelectItem>{[30, 45, 60, 90, 120, 180].map((s) => <SelectItem key={s} value={String(s)}>Rest {s}s</SelectItem>)}</SelectContent></Select>}
                </div>
              </div>); })}
            {!d.items.length && <Empty>No exercises yet. Add some from your list or the library of 2,000.</Empty>}
            <Button variant="outline" className="w-full" size="lg" onClick={() => setPick(true)}><Plus />Add {kind === "stretch" ? "stretches" : "exercises"}</Button>
          </div>
        </div>
        <div className="order-1 lg:order-2"><div className="lg:sticky lg:top-[72px]"><BodyPanel items={d.items} focus={focus} title={focus != null && d.items[focus] ? nameOf(d.items[focus].ex) : d.name || "This routine"} /></div></div>
      </div>
      <WorkoutBuilder open={pick} onClose={() => setPick(false)} title={`Add to ${d.name || "routine"}`} existing={d.items}
        actions={[{ label: "Add to routine", brand: true, fn: (items) => setD((x) => ({ ...x, items: [...x.items, ...items.map((b): RItem => (isTimed(S, b.ex) ? { ...b, hold: parseInt(b.reps) || 30, reps: (parseInt(b.reps) || 30) + "s", sets: kind === "stretch" ? Math.min(b.sets, 2) : b.sets } : b))] })) }]} />
      <MuscleEditor it={edit != null ? d.items[edit] : null} onClose={() => setEdit(null)} onSave={(p) => edit != null && setItem(edit, p)} />
    </div>);
}

/* ---------- guided stretching ---------- */
/** One timed block. reps: a reps-based move inside a stretching routine (about 3 s a rep). */
type Step = { i: number; set: number; side: "" | "Left" | "Right"; secs: number; reps?: string };
const stepSecs = (it: RItem) => (timed(it) ? holdOf(it) : Math.max(10, (parseInt(it.reps) || 10) * 3));
const stepReps = (it: RItem) => (timed(it) ? undefined : it.reps);
const say = (on: boolean, t: string) => { if (!on) return; try { const u = new SpeechSynthesisUtterance(t); u.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {} };
let AC: AudioContext | null = null;
const tone = (f = 880, n = 1) => { try { AC ||= new (window.AudioContext || (window as any).webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); for (let k = 0; k < n; k++) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; o.connect(g); g.connect(AC.destination); const t = AC.currentTime + k * 0.25; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.start(t); o.stop(t + 0.21); } navigator.vibrate?.(150); } catch {} };

export function StretchPlayer({ r, onClose }: { r: Routine | null; onClose: () => void }) {
  const steps = React.useMemo<Step[]>(() => (r ? r.items.flatMap((it, i) => Array.from({ length: it.sets }, (_, s) => (it.side ? (["Left", "Right"] as const).map((side) => ({ i, set: s + 1, side, secs: stepSecs(it), reps: stepReps(it) })) : [{ i, set: s + 1, side: "" as const, secs: stepSecs(it), reps: stepReps(it) }])).flat()) : []), [r]);
  const [n, setN] = React.useState(0); const [phase, setPhase] = React.useState<"ready" | "hold" | "done">("ready");
  const [left, setLeft] = React.useState(5); const [paused, setPaused] = React.useState(false); const [voice, setVoice] = React.useState(true);
  const end = React.useRef(0); const beeped = React.useRef(-1); const started = React.useRef(new Date().toISOString()); const done = React.useRef<Set<number>>(new Set());
  React.useEffect(() => { if (!r) return; setN(0); setPhase("ready"); setPaused(false); started.current = new Date().toISOString(); done.current = new Set(); end.current = Date.now() + 5000; setLeft(5); const it = r.items[0]; if (it) say(voice, `Get ready. ${nameOf(it.ex)}`); }, [r]);
  // keep the screen on while stretching
  React.useEffect(() => { if (!r) return; let lock: any; (navigator as any).wakeLock?.request("screen").then((l: any) => (lock = l)).catch(() => {}); return () => { lock?.release?.(); }; }, [r]);
  const go = (k: number, ph: "ready" | "hold" = "ready") => {
    if (k >= steps.length) { setPhase("done"); tone(660, 3); say(voice, "All done. Nice work."); return; }
    if (k < 0) k = 0;
    setN(k); setPhase(ph); const secs = ph === "ready" ? 5 : steps[k].secs; end.current = Date.now() + secs * 1000; setLeft(secs);
    if (ph === "ready") { const s = steps[k], it = r!.items[s.i]; say(voice, `Next: ${nameOf(it.ex)}${s.side ? `, ${s.side.toLowerCase()} side` : ""}`); }
  };
  React.useEffect(() => {
    if (!r || paused || phase === "done") return;
    const t = setInterval(() => {
      const ms = end.current - Date.now(); const s = Math.max(0, Math.ceil(ms / 1000)); setLeft(s);
      if (ms > 0) { if (phase === "hold" && s <= 3 && beeped.current !== s) { beeped.current = s; tone(990); } return; }
      beeped.current = -1;
      if (phase === "ready") { tone(880, 2); say(voice, `${steps[n].side ? steps[n].side + " side. " : ""}${steps[n].reps ? steps[n].reps + " reps. Go." : "Hold."}`); setPhase("hold"); end.current = Date.now() + steps[n].secs * 1000; setLeft(steps[n].secs); }
      else { done.current.add(n); const nx = n + 1; const same = steps[nx] && steps[nx].i === steps[n].i && steps[nx].side === "Right" && steps[n].side === "Left";
        if (same) { tone(880, 2); say(voice, "Switch sides."); setN(nx); setPhase("hold"); end.current = Date.now() + steps[nx].secs * 1000 + 3000; setLeft(steps[nx].secs + 3); }
        else go(nx); }
    }, 200);
    return () => clearInterval(t);
  }, [r, paused, phase, n, voice]);
  if (!r) return null;
  const finish = () => {
    if (done.current.size) {
      const w: Workout = { id: "w-" + uid(), start: started.current, end: new Date().toISOString(), name: r.name, routine: r.id || null,
        ex: r.items.map((it, i) => ({ id: uid(), ex: it.ex, target: targetText(it), sets: steps.filter((s, k) => s.i === i && s.side !== "Right" && done.current.has(k)).map(() => ({ r: timed(it) ? holdOf(it) : parseInt(it.reps) || null, done: true })) })).filter((e) => e.sets.length) };
      update((S) => S.workouts.push(w)); toast(`Saved ${r.name}: ${done.current.size} holds.`);
    }
    try { speechSynthesis.cancel(); } catch {}
    onClose();
  };
  const st = steps[Math.min(n, steps.length - 1)]; const it = st && r.items[st.i]; const nextSt = steps[n + 1]; const lib = it && libById(libIdOf(it.ex));
  const total = phase === "ready" ? 5 : st?.secs || 1;
  return (
    <Dialog open onOpenChange={(o) => !o && finish()}>
      <DialogContent className="flex h-[92dvh] max-h-[92dvh] max-w-md flex-col gap-3 p-5">
        <DialogTitle className="pr-8 text-base">{r.name}</DialogTitle>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full bg-brand transition-all" style={{ width: `${((phase === "done" ? steps.length : n) / Math.max(1, steps.length)) * 100}%` }} /></div>
        {phase === "done" ? <div className="grid flex-1 place-items-center text-center"><div><div className="text-4xl">✓</div><div className="mt-2 text-lg font-semibold">All done</div><div className="text-sm text-muted-foreground">{done.current.size} holds, {Math.round((Date.now() - new Date(started.current).getTime()) / 60000)} min</div></div></div>
          : it && <div className="flex min-h-0 flex-1 flex-col items-center gap-3 text-center">
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{phase === "ready" ? "Get ready" : st.reps ? `${st.reps} reps` : "Hold"} · {st.i + 1} of {r.items.length}{it.sets > 1 ? ` · round ${st.set} of ${it.sets}` : ""}</div>
            <button className="text-xl font-bold hover:underline" onClick={() => lib && openExDetail(lib.id)}>{nameOf(it.ex)}</button>
            {st.side && <div className="rounded-full bg-[#1d8cff]/12 px-3 py-0.5 text-sm font-semibold text-[#1468c4] dark:text-[#6fb5ff]">{st.side} side</div>}
            <div className="flex min-h-0 w-full flex-1 items-center justify-center gap-3">
              {lib?.im.length ? <img src={imgUrl(lib)} alt="" className="max-h-[180px] min-w-0 flex-1 rounded-lg bg-white object-contain" /> : null}
              <div className="w-[120px] shrink-0"><MuscleMap load={heatOf(S, [it]).sets} /></div>
            </div>
            <div className={cn("text-7xl font-bold tabular-nums", phase === "ready" && "text-muted-foreground")} data-testid="countdown">{left}</div>
            <div className="h-1 w-40 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground/60" style={{ width: `${(left / total) * 100}%` }} /></div>
            <div className="text-xs text-muted-foreground">{nextSt ? `Next: ${nameOf(r.items[nextSt.i].ex)}${nextSt.side ? ` (${nextSt.side.toLowerCase()})` : ""}` : "Last one"}</div>
          </div>}
        <div className="flex items-center justify-center gap-2">
          {phase !== "done" && <>
            <Button variant="ghost" size="icon" aria-label={voice ? "Mute voice" : "Turn voice on"} onClick={() => setVoice(!voice)}>{voice ? <Volume2 /> : <VolumeX />}</Button>
            <Button variant="outline" size="icon" aria-label="Back" onClick={() => go(n - 1)}><SkipBack /></Button>
            <Button size="lg" variant="brand" className="w-28" onClick={() => { if (paused) end.current = Date.now() + left * 1000; setPaused(!paused); }}>{paused ? <><Play />Resume</> : <><Pause />Pause</>}</Button>
            <Button variant="outline" size="icon" aria-label="Skip" onClick={() => { if (phase === "hold") done.current.add(n); go(n + 1); }}><SkipForward /></Button>
          </>}
          <Button variant={phase === "done" ? "brand" : "ghost"} onClick={finish}>{phase === "done" ? "Save and close" : "End"}</Button>
        </div>
      </DialogContent>
    </Dialog>);
}

/* ---------- the tab ---------- */
export function RoutinesTab({ onStartWorkout }: { onStartWorkout: (r: Routine) => void }) {
  useStore(); useLib();
  const [open, setOpen] = React.useState<Routine | null>(null); const [play, setPlay] = React.useState<Routine | null>(null);
  const [f, setF] = React.useState<"all" | "workout" | "stretch">(() => { try { return (localStorage.getItem("lp2-rfilter") as any) || "all"; } catch { return "all"; } });
  const setFilter = (v: typeof f) => { setF(v); try { localStorage.setItem("lp2-rfilter", v); } catch {} };
  const start = (r: Routine) => (kindOf(r) === "stretch" ? setPlay(r) : onStartWorkout({ ...r, items: r.items.map((it) => (it.hold ? { ...it, reps: it.hold + "s" } : it)) }));
  const lastOf = (r: Routine) => S.workouts.filter((w) => w.routine === r.id && w.end).sort((a, b) => b.start.localeCompare(a.start))[0];
  const list = S.gym.routines.filter((r) => f === "all" || kindOf(r) === f);
  React.useEffect(() => { window.scrollTo(0, 0); }, [open]);
  if (open) return <><Studio key={open.id} start={open} onBack={() => setOpen(null)} onPlay={(r) => start(r)} /><StretchPlayer r={play} onClose={() => setPlay(null)} /></>;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button size="lg" variant="brand" onClick={() => setOpen({ id: "r-" + uid(), name: "", items: [], kind: "workout" })}><Dumbbell />New workout routine</Button>
        <Button size="lg" variant="outline" onClick={() => setOpen({ id: "r-" + uid(), name: "", items: [], kind: "stretch" })}><StretchHorizontal />New stretching routine</Button>
      </div>
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Your routines</h2>
        <div className="flex rounded-lg bg-muted p-0.5 text-xs">{([["all", "All"], ["workout", "Workouts"], ["stretch", "Stretching"]] as const).map(([k, l]) => <button key={k} onClick={() => setFilter(k)} className={cn("rounded-md px-2.5 py-1", f === k && "bg-background font-medium shadow-sm")}>{l}</button>)}</div>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => { const l = lastOf(r), k = kindOf(r); const load = heatOf(S, r.items).sets; return (
          <Card key={r.id} className="overflow-hidden" data-testid="routine-card">
            <CardContent className="flex gap-3 p-3">
              <button className="w-[84px] shrink-0 rounded-md bg-muted/50 p-1" onClick={() => setOpen(r)} aria-label={`Open ${r.name}`}><MuscleMap load={load} /></button>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start gap-1"><button className="mr-auto min-w-0 text-left" onClick={() => setOpen(r)}><span className="block truncate font-semibold">{r.name}</span><span className="block text-xs text-muted-foreground">{k === "stretch" ? "Stretching" : "Workout"} · {r.items.length} · ~{estMinutes(S, r.items, S.gym.rest || 90)} min · {l ? `last ${fmtDay(l.start.slice(0, 10))}` : "not done yet"}</span></button></div>
                <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{r.items.map((it) => nameOf(it.ex)).join(" · ")}</div>
                <div className="mt-auto flex gap-2 pt-2"><Button size="sm" className="flex-1" onClick={() => start(r)}><Play />{k === "stretch" ? "Follow along" : "Start"}</Button><Button size="sm" variant="outline" onClick={() => setOpen(r)}><Pencil />Edit</Button></div>
              </div>
            </CardContent>
          </Card>); })}
      </div>
      {!list.length && <Empty>{f === "stretch" ? "No stretching routines yet. Make one, or add Daily mobility or Full-body flexibility from Programs below." : "No routines yet."}</Empty>}
      <Programs className="pt-4" onStart={start} />
      <StretchPlayer r={play} onClose={() => setPlay(null)} />
    </div>);
}
