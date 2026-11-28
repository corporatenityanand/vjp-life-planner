import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { S, update, useStore, toast } from "@/lib/store";
import { LOOKS_AREAS, LOOKS_PRESETS, UNIT_LABEL, addLooksRoutine, doRepeatNow, everyText, looksRepeats, markSelfie, setDone, shotStreak, skipRepeat, type Repeat, type Task } from "@/lib/model";
import { addDays, daysBetween, fmtDay, fmtLong, todayStr } from "@/lib/date";
import { deletePhoto, exportPhotos, fromFile, fromVideo, savePhoto, useBlobUrl, usePhotos, type Photo } from "@/lib/photos";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, PageHead } from "@/components/bits";
import { Camera, Check, Clock, Flame, ImagePlus, Lock, Pause, Play, Plus, RotateCcw, Share, SkipForward, Sparkles, Timer, Trash2, X } from "lucide-react";

const AREA_LABEL = Object.fromEntries(LOOKS_AREAS) as Record<string, string>;
const today = () => todayStr();
/** The open task for a routine's current round, or the one ticked today. */
function roundTask(r: Repeat): Task | undefined {
  const d = today();
  return S.tasks.find((t) => t.ref?.rep === r.id && t.ref?.due === r.next && !t.done) || S.tasks.find((t) => t.ref?.rep === r.id && t.done && (t.doneAt || "").slice(0, 10) === d);
}
const doneToday = (r: Repeat) => S.tasks.some((t) => t.ref?.rep === r.id && t.done && (t.doneAt || "").slice(0, 10) === today());
const dueNow = (r: Repeat) => !r.paused && (r.next <= today() || doneToday(r));
function dueText(r: Repeat) {
  const n = daysBetween(today(), r.next);
  if (n < 0) return { t: `${-n} day${n === -1 ? "" : "s"} late`, c: "font-semibold text-q1" };
  if (n === 0) return { t: "Today", c: "font-semibold text-q2" };
  if (n === 1) return { t: "Tomorrow", c: "text-muted-foreground" };
  return { t: n <= 14 ? `In ${n} days` : fmtDay(r.next), c: "text-muted-foreground" };
}

/* ---------- routine editor ---------- */
type Draft = Partial<Repeat> & { title: string; stepsText?: string };
function RoutineDialog({ d, onClose }: { d: Draft; onClose: () => void }) {
  useStore();
  const [f, setF] = React.useState<Draft>(() => ({ every: 1, unit: "d", area: "skin", start: "", next: today(), ...d, stepsText: (d.steps || []).join("\n") }));
  const set = (p: Partial<Draft>) => setF({ ...f, ...p });
  const existing = f.id ? S.personal.repeats.find((r) => r.id === f.id) : undefined;
  const save = () => {
    if (!f.title.trim()) { toast("Give it a name."); return; }
    const every = Math.max(1, Math.round(+(f.every || 1))), unit = f.unit || "d", daily = unit === "d" && every === 1;
    const fields = { title: f.title.trim(), area: f.area || "skin", every, unit, steps: (f.stepsText || "").split("\n").map((x) => x.trim()).filter(Boolean), start: f.start || null, next: f.next || today(), from: (daily ? "due" : "done") as Repeat["from"], roll: daily, selfie: !!f.selfie };
    update((S) => {
      if (existing) {
        const moved = existing.next !== fields.next;
        S.tasks.forEach((t) => { if (t.ref?.rep === existing.id && !t.done) { t.t = fields.title; t.start = fields.start; if (moved && t.ref.due === existing.next) { t.ref = { ...t.ref, due: fields.next }; t.date = fields.next; } } });
        if (moved && existing.made === existing.next) existing.made = undefined;
        Object.assign(existing, fields);
      } else addLooksRoutine(S, fields);
    });
    toast(existing ? "Routine saved." : `Added: ${fields.title}, ${everyText(fields).toLowerCase()}.`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{existing ? "Edit routine" : "New routine"}</DialogTitle><DialogDescription>It lands in Today when it's due. Daily ones start fresh each morning, so a missed day doesn't pile up.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-[minmax(0,1fr)_130px] gap-3">
            <div className="space-y-1.5"><Label>Name</Label><Input autoFocus={!existing} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Morning skincare" /></div>
            <div className="space-y-1.5"><Label>Area</Label><Select value={f.area || "skin"} onValueChange={(v) => set({ area: v })}><SelectTrigger aria-label="Area"><SelectValue /></SelectTrigger><SelectContent>{LOOKS_AREAS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Every</Label><div className="flex gap-2"><Input type="number" min={1} value={f.every ?? 1} onChange={(e) => set({ every: +e.target.value })} className="w-16" />
              <Select value={f.unit} onValueChange={(v) => set({ unit: v as Repeat["unit"] })}><SelectTrigger className="min-w-0 flex-1" aria-label="Unit"><SelectValue /></SelectTrigger><SelectContent>{(["d", "w", "m"] as const).map((u) => <SelectItem key={u} value={u}>{UNIT_LABEL[u][(f.every ?? 1) === 1 ? 0 : 1]}</SelectItem>)}</SelectContent></Select></div></div>
            <div className="space-y-1.5"><Label>Time (optional)</Label><Input type="time" value={f.start || ""} onChange={(e) => set({ start: e.target.value })} /></div>
          </div>
          <div className="space-y-1.5"><Label>Steps, one per line</Label><Textarea rows={4} value={f.stepsText} onChange={(e) => set({ stepsText: e.target.value })} placeholder={"Cleanser\nMoisturiser\nSunscreen"} /></div>
          <div className="space-y-1.5"><Label>Next due</Label><Input type="date" value={f.next || ""} onChange={(e) => set({ next: e.target.value })} className="w-44" /></div>
          {f.selfie && <p className="text-xs text-muted-foreground">Taking your wake-up selfie ticks this one off.</p>}
        </div>
        <DialogFooter>
          {existing && <Button variant="ghost" className="mr-auto text-destructive" onClick={() => { if (!confirm(`Delete the routine “${existing.title}”? Its open task goes too.`)) return; update((S) => { S.personal.repeats = S.personal.repeats.filter((r) => r.id !== existing.id); S.tasks = S.tasks.filter((t) => !(t.ref?.rep === existing.id && !t.done)); }); onClose(); }}><Trash2 />Delete</Button>}
          <Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="brand" onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}

/* ---------- today's routines with step checklists ---------- */
function RoutineToday({ r, onEdit, onSelfie }: { r: Repeat; onEdit: () => void; onSelfie: () => void }) {
  const t = roundTask(r); const done = doneToday(r) && !(t && !t.done);
  const steps = r.steps || []; const checks = new Set(t?.checks || []);
  const nDone = done ? steps.length : steps.filter((_, i) => checks.has(i)).length;
  const tick = (i: number) => update((S) => {
    let task = S.tasks.find((x) => x.ref?.rep === r.id && x.ref?.due === r.next && !x.done);
    if (!task) { doRepeatNow(S, r); return; }
    const c = new Set(task.checks || []); c.has(i) ? c.delete(i) : c.add(i); task.checks = [...c].sort();
    if (steps.every((_, k) => c.has(k))) { setDone(task, true); toast(`${r.title} done.`); }
  });
  return (
    <div className={cn("rounded-lg border p-3", done && "bg-muted/40")}>
      <div className="flex items-center gap-2">
        <button className="min-w-0 flex-1 text-left" onClick={onEdit}>
          <div className={cn("truncate text-sm font-semibold", done && "text-muted-foreground line-through")}>{r.title}</div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">{r.start && <span className="inline-flex items-center gap-1 num"><Clock className="h-3 w-3" />{r.start}</span>}<span>{AREA_LABEL[r.area || ""] || "Looks"}</span>{steps.length > 0 && <span className="num">{nDone}/{steps.length}</span>}{r.next < today() && !done && <span className="font-semibold text-q1">late</span>}</div>
        </button>
        {done ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><Check className="h-4 w-4" />Done</span>
          : r.selfie ? <Button size="sm" variant="brand" onClick={onSelfie}><Camera />Take it</Button>
          : <Button size="sm" variant="outline" onClick={() => { update((S) => doRepeatNow(S, r)); toast(`${r.title} done.`); }}><Check />{steps.length ? "All done" : "Done"}</Button>}
      </div>
      {steps.length > 0 && !done && <div className="mt-2 grid gap-1.5">{steps.map((s, i) => (
        <label key={i} className="flex cursor-pointer items-center gap-2.5 text-sm"><Checkbox checked={checks.has(i)} onCheckedChange={() => tick(i)} aria-label={s} /><span className={cn(checks.has(i) && "text-muted-foreground line-through")}>{s}</span></label>))}</div>}
    </div>);
}

/* ---------- selfie camera with a face outline ---------- */
function FaceGuide() {
  return (
    <svg viewBox="0 0 300 400" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <path fillRule="evenodd" fill="rgba(0,0,0,.45)" d="M0 0H300V400H0Z M62 185 A88 118 0 1 0 238 185 A88 118 0 1 0 62 185 Z" />
      <ellipse cx="150" cy="185" rx="88" ry="118" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 5" opacity=".9" />
      <line x1="84" y1="168" x2="216" y2="168" stroke="white" strokeWidth="1" strokeDasharray="3 4" opacity=".7" />
      <text x="222" y="171" fill="white" fontSize="9" opacity=".8">eyes</text>
      <line x1="150" y1="78" x2="150" y2="292" stroke="white" strokeWidth="1" strokeDasharray="2 5" opacity=".45" />
      <path d="M22 400 C30 352 84 334 118 318 M278 400 C270 352 216 334 182 318" fill="none" stroke="white" strokeWidth="2" strokeDasharray="6 5" opacity=".7" />
    </svg>);
}
function SelfieCamera({ last, onClose }: { last?: Photo; onClose: () => void }) {
  const vref = React.useRef<HTMLVideoElement>(null), fileRef = React.useRef<HTMLInputElement>(null);
  const [err, setErr] = React.useState(""); const [ready, setReady] = React.useState(false);
  const [shot, setShot] = React.useState<{ blob: Blob; thumb: Blob; w: number; h: number } | null>(null);
  const [count, setCount] = React.useState(0); const [timer, setTimer] = React.useState(() => { try { return localStorage.getItem("lp2-selfie-timer") === "1"; } catch { return false; } });
  const [ghost, setGhost] = React.useState(() => { try { return localStorage.getItem("lp2-selfie-ghost") !== "0"; } catch { return true; } });
  const [saving, setSaving] = React.useState(false);
  const ghostUrl = useBlobUrl(last?.blob); const shotUrl = useBlobUrl(shot?.blob);
  React.useEffect(() => {
    let stream: MediaStream | null = null, live = true;
    if (!navigator.mediaDevices?.getUserMedia) { setErr("This browser can't open the camera here. Use “Pick a photo” instead."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1440 }, height: { ideal: 1920 } }, audio: false }).then((s) => {
      if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s; const v = vref.current!; v.srcObject = s; v.play().catch(() => {}); })
      .catch((e) => setErr(e?.name === "NotAllowedError" ? "Camera access was blocked. Allow the camera for this site in Settings › Safari › Camera (or the browser's site settings), then try again." : "Couldn't start the camera: " + (e?.message || e)));
    document.body.style.overflow = "hidden";
    return () => { live = false; stream?.getTracks().forEach((t) => t.stop()); document.body.style.overflow = ""; };
  }, []);
  const snap = async () => { const v = vref.current; if (!v || !v.videoWidth) return; setShot(await fromVideo(v)); };
  const press = () => {
    if (!timer) { snap(); return; }
    let n = 3; setCount(n); const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); setCount(0); snap(); } else setCount(n); }, 1000);
  };
  const keep = async (p: { blob: Blob; thumb: Blob; w: number; h: number; at?: string; date?: string }) => {
    setSaving(true);
    try {
      const at = p.at || new Date().toISOString(), date = p.date || todayStr();
      await savePhoto({ at, date, w: p.w, h: p.h, blob: p.blob, thumb: p.thumb });
      update((S) => markSelfie(S, date));
      toast(date === todayStr() ? "Wake-up selfie saved on this phone." : `Photo saved for ${fmtDay(date)}.`); onClose();
    } catch (e: any) { toast("Couldn't save the photo: " + (e?.message || e)); setSaving(false); }
  };
  const flip = (k: string, v: boolean, f: (b: boolean) => void) => { f(v); try { localStorage.setItem(k, v ? "1" : "0"); } catch {} };
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }} role="dialog" aria-label="Wake-up selfie">
      <div className="flex items-center gap-2 px-3 py-2">
        <button onClick={onClose} className="rounded-full p-2 hover:bg-white/10" aria-label="Close camera"><X className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1 text-center text-sm font-medium">{shot ? "Keep this one?" : "Face inside the outline, eyes on the line"}</div>
        <span className="w-9" />
      </div>
      <div className="relative mx-auto aspect-[3/4] w-full max-w-[min(100vw,calc((100dvh-170px)*0.75))] overflow-hidden bg-neutral-900">
        {shot ? <img src={shotUrl || ""} alt="Your photo" className="absolute inset-0 h-full w-full object-cover" /> : <>
          <video ref={vref} playsInline muted autoPlay onLoadedMetadata={() => setReady(true)} className="absolute inset-0 h-full w-full object-cover" style={{ transform: "scaleX(-1)" }} />
          {ghost && ghostUrl && ready && <img src={ghostUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
          <FaceGuide />
          {count > 0 && <div className="absolute inset-0 flex items-center justify-center text-7xl font-bold drop-shadow">{count}</div>}
          {err && <div className="absolute inset-x-4 top-1/3 rounded-lg bg-black/80 p-4 text-sm">{err}</div>}
          {!err && !ready && <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Starting camera…</div>}
        </>}
      </div>
      <div className="flex flex-1 items-center justify-center gap-6 px-4 py-3">
        {shot ? <>
          <Button variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10" onClick={() => setShot(null)}><RotateCcw />Retake</Button>
          <Button variant="brand" disabled={saving} onClick={() => keep(shot)}><Check />Save</Button>
        </> : <>
          <div className="flex w-20 flex-col items-center gap-2 text-[11px]">
            <button onClick={() => flip("lp2-selfie-timer", !timer, setTimer)} className={cn("flex items-center gap-1 rounded-full px-2.5 py-1", timer ? "bg-white text-black" : "bg-white/10")}><Timer className="h-3.5 w-3.5" />3s</button>
            {last && <button onClick={() => flip("lp2-selfie-ghost", !ghost, setGhost)} className={cn("rounded-full px-2.5 py-1", ghost ? "bg-white text-black" : "bg-white/10")} title="Show your last photo faintly, to line up the same way">Last photo</button>}
          </div>
          <button onClick={press} disabled={!ready || count > 0} aria-label="Take photo" className="h-[72px] w-[72px] rounded-full border-4 border-white bg-white/90 transition active:scale-95 disabled:opacity-40" />
          <div className="flex w-20 justify-center">
            <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-1 text-[11px] text-white/80"><ImagePlus className="h-5 w-5" />Pick a photo</button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { const p = await fromFile(f); setShot(null); keep(p); } catch (x: any) { toast("Couldn't read that photo: " + (x?.message || x)); } }} />
          </div>
        </>}
      </div>
    </div>);
}

/* ---------- face timeline: grid, viewer, compare, play ---------- */
function Viewer({ p, onClose, onCompare }: { p: Photo; onClose: () => void; onCompare: () => void }) {
  const url = useBlobUrl(p.blob);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{fmtLong(p.date)}</DialogTitle><DialogDescription>{p.at.slice(11, 16) && new Date(p.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</DialogDescription></DialogHeader>
        <div className="mx-auto aspect-[3/4] w-full max-w-[min(100%,calc((100dvh-220px)*0.75))] overflow-hidden rounded-lg bg-muted">{url && <img src={url} alt={`Face on ${p.date}`} className="h-full w-full object-cover" />}</div>
        <DialogFooter className="flex-row flex-wrap justify-end">
          <Button variant="ghost" className="mr-auto text-destructive" onClick={async () => { if (!confirm("Delete this photo from this phone? This can't be undone.")) return; await deletePhoto(p.id); onClose(); }}><Trash2 />Delete</Button>
          <Button variant="outline" onClick={() => exportPhotos([p])}><Share />Save copy</Button>
          <Button onClick={onCompare}>Compare</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>);
}
function Compare({ list, a, b, setA, setB }: { list: Photo[]; a: Photo; b: Photo; setA: (p: Photo) => void; setB: (p: Photo) => void }) {
  const ua = useBlobUrl(a.blob), ub = useBlobUrl(b.blob); const [x, setX] = React.useState(50);
  const gap = daysBetween(a.date, b.date);
  const pick = (cur: Photo, f: (p: Photo) => void, label: string) => (
    <Select value={cur.id} onValueChange={(v) => f(list.find((p) => p.id === v)!)}><SelectTrigger className="h-8 w-full text-xs" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent>{[...list].reverse().map((p) => <SelectItem key={p.id} value={p.id}>{fmtDay(p.date)} {p.date.slice(0, 4)}</SelectItem>)}</SelectContent></Select>);
  return (
    <div>
      <div className="mx-auto mb-2 grid max-w-sm grid-cols-2 gap-2">{pick(a, setA, "Before")}{pick(b, setB, "After")}</div>
      <div className="relative mx-auto aspect-[3/4] w-full max-w-sm select-none overflow-hidden rounded-lg bg-muted">
        {ub && <img src={ub} alt="After" className="absolute inset-0 h-full w-full object-cover" />}
        {ua && <img src={ua} alt="Before" className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} />}
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${x}%` }} />
        <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white">{fmtDay(a.date)}</span>
        <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[11px] text-white">{fmtDay(b.date)}</span>
        <input type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} aria-label="Slide between before and after" className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">Drag across the photo. {gap ? `${Math.abs(gap)} day${Math.abs(gap) === 1 ? "" : "s"} apart.` : "Same day."}</p>
    </div>);
}
function Flipbook({ list }: { list: (Photo & { thumbUrl: string })[] }) {
  const [i, setI] = React.useState(0); const [on, setOn] = React.useState(false);
  React.useEffect(() => { if (!on) return; const iv = setInterval(() => setI((k) => { if (k + 1 >= list.length) { setOn(false); return k; } return k + 1; }), 350); return () => clearInterval(iv); }, [on, list.length]);
  const p = list[Math.min(i, list.length - 1)]; const url = useBlobUrl(p?.blob);
  if (!p) return null;
  return (
    <div>
      <div className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-lg bg-muted"><img src={url || p.thumbUrl} alt={p.date} className="h-full w-full object-cover" /><span className="absolute bottom-2 left-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white num">{fmtDay(p.date)} {p.date.slice(0, 4)}</span></div>
      <div className="mx-auto mt-2 flex max-w-sm items-center gap-2">
        <Button size="icon-sm" variant="outline" aria-label={on ? "Pause" : "Play"} onClick={() => { if (!on && i >= list.length - 1) setI(0); setOn(!on); }}>{on ? <Pause /> : <Play />}</Button>
        <input type="range" min={0} max={list.length - 1} value={i} onChange={(e) => { setOn(false); setI(+e.target.value); }} className="flex-1 accent-[hsl(var(--brand))]" aria-label="Scrub through your photos" />
        <span className="w-12 text-right text-xs text-muted-foreground num">{i + 1}/{list.length}</span>
      </div>
    </div>);
}
function Timeline({ onCamera }: { onCamera: () => void }) {
  const { list, ready, err } = usePhotos();
  const [view, setView] = React.useState<Photo | null>(null);
  const [mode, setMode] = React.useState<"grid" | "compare" | "play">("grid");
  const [a, setA] = React.useState<Photo | null>(null), [b, setB] = React.useState<Photo | null>(null);
  const A = (a && list.find((p) => p.id === a.id)) || list[0], B = (b && list.find((p) => p.id === b.id)) || list[list.length - 1];
  const months: [string, typeof list][] = [];
  [...list].reverse().forEach((p) => { const k = p.date.slice(0, 7); const g = months.find((m) => m[0] === k); g ? g[1].push(p) : months.push([k, [p]]); });
  const monthName = (k: string) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString([], { month: "long", year: "numeric" });
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-start gap-2 space-y-0 pb-3">
        <div className="mr-auto min-w-0"><CardTitle className="text-base">Face timeline</CardTitle><CardDescription className="mt-1.5 flex items-center gap-1.5"><Lock className="h-3 w-3 shrink-0" />Photos stay on this device only. They are not saved to your Sheet or GitHub.</CardDescription></div>
        {list.length > 1 && <div className="flex rounded-lg bg-muted p-1 text-xs font-medium">{([["grid", "All"], ["compare", "Compare"], ["play", "Play"]] as const).map(([k, l]) => <button key={k} onClick={() => setMode(k)} className={cn("rounded-md px-2.5 py-1", mode === k ? "bg-background shadow" : "text-muted-foreground")}>{l}</button>)}</div>}
      </CardHeader>
      <CardContent>
        {err && <Empty>This browser blocked photo storage ({err}). Private browsing can do this.</Empty>}
        {ready && !list.length && !err && <Empty>No photos yet. Take one each morning when you wake up, same spot and light, and you'll see the change here week by week. <button className="font-semibold text-foreground underline" onClick={onCamera}>Take the first one</button></Empty>}
        {mode === "compare" && A && B && list.length > 1 ? <Compare list={list} a={A} b={B} setA={setA} setB={setB} />
          : mode === "play" && list.length > 1 ? <Flipbook list={list} />
          : months.map(([k, ps]) => (
            <div key={k} className="mb-4 last:mb-0">
              <div className="mb-1.5 text-xs font-semibold text-muted-foreground">{monthName(k)} · {ps.length}</div>
              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-8">{ps.map((p) => (
                <button key={p.id} onClick={() => setView(p)} className="group relative aspect-[3/4] overflow-hidden rounded-md bg-muted"><img src={p.thumbUrl} alt={p.date} loading="lazy" className="h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 pb-0.5 pt-3 text-left text-[10px] text-white num">{p.date.slice(8)}</span></button>))}</div>
            </div>))}
        {list.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground"><span className="mr-auto">{list.length} photo{list.length === 1 ? "" : "s"} on this device. Clearing Safari's website data deletes them, so save copies now and then.</span><Button size="xs" variant="outline" onClick={async () => { const r = await exportPhotos(list); if (r === "downloaded") toast("Downloading copies."); }}><Share />Save copies</Button></div>}
      </CardContent>
      {view && <Viewer p={view} onClose={() => setView(null)} onCompare={() => { setB(view); if (A && A.id === view.id) setA(list[0]); setView(null); setMode("compare"); }} />}
    </Card>);
}

/* ---------- page ---------- */
export function Looks() {
  useStore();
  const { list } = usePhotos();
  const [cam, setCam] = React.useState(false);
  const [edit, setEdit] = React.useState<Draft | null>(null);
  const reps = looksRepeats(S);
  const due = reps.filter(dueNow).sort((x, y) => Number(doneToday(x)) - Number(doneToday(y)) || (x.start || "99").localeCompare(y.start || "99"));
  const later = reps.filter((r) => !dueNow(r)).sort((x, y) => x.next.localeCompare(y.next));
  const days = new Set([...(S.looks?.shots || []), ...list.map((p) => p.date)]);
  const streak = shotStreak(days), tookToday = days.has(todayStr());
  const last = list[list.length - 1];
  const lastUrl = last?.thumbUrl;
  const left = LOOKS_PRESETS.filter((p) => !reps.some((r) => r.title.toLowerCase() === p.title.toLowerCase()));
  // daily ones start today; the rest are spread over the coming week so Today isn't flooded on day one
  const addAll = () => { let k = 0; update((S) => left.forEach((p) => addLooksRoutine(S, { ...p, next: p.unit === "d" && p.every === 1 ? todayStr() : addDays(todayStr(), 1 + (k++ % 6)) }))); toast(`Added ${left.length} routines. The weekly ones are spread over the next few days.`); };
  const byArea = LOOKS_AREAS.map(([k, l]) => [l, later.filter((r) => (r.area || "skin") === k)] as const).filter(([, rs]) => rs.length);
  return (
    <div className="min-w-0">
      <PageHead title="Looks" sub="Grooming routines that drop into Today, and a wake-up selfie to see your face change over time." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] [&>*]:min-w-0">
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">Wake-up selfie</CardTitle><CardDescription>Same spot, same light, right after you get up.</CardDescription></CardHeader>
          <CardContent>
            <div className="flex items-center gap-4">
              <button onClick={() => setCam(true)} className="relative aspect-[3/4] w-24 shrink-0 overflow-hidden rounded-lg border bg-muted" aria-label="Open selfie camera">
                {lastUrl ? <img src={lastUrl} alt="Last photo" className="h-full w-full object-cover" /> : <svg viewBox="0 0 300 400" className="h-full w-full text-muted-foreground/50"><ellipse cx="150" cy="185" rx="88" ry="118" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray="14 10" /></svg>}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-1.5"><Flame className={cn("h-5 w-5 self-center", streak ? "text-brand" : "text-muted-foreground")} /><span className="text-3xl font-bold num">{streak}</span><span className="text-sm text-muted-foreground">day{streak === 1 ? "" : "s"} in a row</span></div>
                <p className="mt-0.5 text-xs text-muted-foreground">{tookToday ? "Today's is done." : last ? `Last one ${fmtDay(last.date)}.` : "Start today."} {days.size} day{days.size === 1 ? "" : "s"} logged.</p>
                <Button className="mt-3" variant={tookToday ? "outline" : "brand"} onClick={() => setCam(true)}><Camera />{tookToday ? "Take another" : "Take today's selfie"}</Button>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-start gap-2 space-y-0 pb-3"><div className="mr-auto min-w-0"><CardTitle className="text-base">Today's routines</CardTitle><CardDescription className="mt-1.5">Tick the steps as you go. These also show in Today.</CardDescription></div><Button size="sm" variant="outline" onClick={() => setEdit({ title: "" })}><Plus />Add</Button></CardHeader>
          <CardContent className="space-y-2">
            {due.map((r) => <RoutineToday key={r.id} r={r} onEdit={() => setEdit({ ...r })} onSelfie={() => setCam(true)} />)}
            {!due.length && (reps.length ? <Empty>Nothing due today.</Empty> : <Empty>No routines yet. <button className="font-semibold text-foreground underline" onClick={addAll}>Add the starter set</button> (morning and night skincare, hair, beard, teeth, nails), then edit or delete what doesn't fit.</Empty>)}
          </CardContent>
        </Card>
      </div>
      {(later.length > 0 || (reps.length > 0 && left.length > 0)) && (
        <Card className="mt-4">
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4 text-muted-foreground" />Coming up</CardTitle></CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2 xl:grid-cols-3">{byArea.map(([l, rs]) => (
              <div key={l} className="mb-3"><div className="mb-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{l}</div>{rs.map((r) => { const d = dueText(r); return (
                <div key={r.id} className="flex items-center gap-2 border-b py-1.5 last:border-0">
                  <button className="min-w-0 flex-1 text-left" onClick={() => setEdit({ ...r })}><div className="truncate text-sm font-medium">{r.title}</div><div className="truncate text-xs text-muted-foreground">{everyText(r)}{r.last ? ` · last ${fmtDay(r.last)}` : ""}</div></button>
                  <span className={cn("shrink-0 text-xs num", d.c)}>{d.t}</span>
                  <Button size="icon-sm" variant="outline" title="Did it now" aria-label={`Done: ${r.title}`} onClick={() => { update((S) => doRepeatNow(S, r)); toast(`Done. Next: ${fmtDay(r.next)}.`); }}><Check /></Button>
                  <Button size="icon-sm" variant="ghost" title="Skip this time" aria-label={`Skip: ${r.title}`} onClick={() => update((S) => skipRepeat(S, r))}><SkipForward /></Button>
                </div>); })}</div>))}</div>
            {left.length > 0 && <div className="flex flex-wrap items-center gap-1.5 pt-1"><span className="text-xs text-muted-foreground">Suggested:</span>{left.map((p) => (
              <button key={p.title} onClick={() => setEdit({ ...p })} className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground hover:border-foreground/40 hover:text-foreground"><Plus className="h-3 w-3" />{p.title} <span className="opacity-70">({everyText(p).replace("Every ", "").toLowerCase()})</span></button>))}</div>}
          </CardContent>
        </Card>)}
      <div className="mt-4"><Timeline onCamera={() => setCam(true)} /></div>
      {cam && createPortal(<SelfieCamera last={last} onClose={() => setCam(false)} />, document.body)}
      {edit && <RoutineDialog key={edit.id || edit.title || "new"} d={edit} onClose={() => setEdit(null)} />}
    </div>);
}
