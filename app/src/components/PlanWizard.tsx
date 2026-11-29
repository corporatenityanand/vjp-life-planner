import * as React from "react";
import { cn } from "@/lib/utils";
import { S, update, useStore } from "@/lib/store";
import { Task, PlanScope, QLABEL, QSUB, quad, setQ, setDone, setDay, toSort, toPlan, normalizeTop, isWorkTask } from "@/lib/model";
import { addDays, DOW, fmtDay, fmtShort, parseYmd, todayStr, weekDays, weekStart } from "@/lib/date";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { qColor } from "./bits";
import { AssetSelect, CompanySelect, FnSelect, ListSelect, OrderSelect } from "./pickers";
import { setUI, useUI } from "./ui-state";
import { ArrowLeft, Check, Inbox, SkipForward, Trash2, CalendarDays, Sparkles, CalendarRange, Sun } from "lucide-react";

type Step = "start" | "sort" | "plan" | "end";
type Tally = { sorted: number; planned: number; done: number; dropped: number };
type Undo = { id: string; snap: Task | null; ix: number; step: Step; pos: number; k?: keyof Tally };
/** On Sunday the week is over, so plan the next one. */
const defaultWeek = () => { const t = todayStr(), ws = weekStart(t); return new Date().getDay() === 0 ? addDays(ws, 7) : ws; };

/** Opens the Sort & plan wizard. */
export const openPlanWizard = () => setUI({ wizard: true });

/** Button for page headers: shows how many tasks still need sorting or a day. */
export function PlanWizardButton({ className, label = "Sort & plan" }: { className?: string; label?: string }) {
  useStore();
  const n = toSort(S).length + toPlan(S, defaultWeek()).length;
  return <Button variant="outline" className={className} onClick={openPlanWizard}><Sparkles />{label}{n > 0 && <span className="ml-0.5 rounded-full bg-brand px-1.5 text-[11px] font-bold text-black num">{n}</span>}</Button>;
}

/** Where the task belongs, as labelled fields he can fill in right here when something is missing. */
function Context({ t }: { t: Task }) {
  const work = isWorkTask(t);
  const lead = t.lead ? (S.work.leads || []).find((x) => x.id === t.lead) : undefined;
  const meet = t.meeting ? S.net.meetings.find((m) => m.id === t.meeting) : undefined;
  const F = ({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) => <div className={cn("min-w-0 space-y-1", className)}><span className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</span>{children}</div>;
  const sel = "h-9 w-full text-[13px]";
  return (
    <div className="mt-3 space-y-2">
      <div className={"grid grid-cols-2 gap-2 sm:grid-cols-3"}>
        <F label="Company" className="col-span-2 sm:col-span-1"><CompanySelect className={sel} value={t.company} onChange={(v) => update(() => { t.company = v; t.p = v || t.fn ? "fin" : t.p === "fin" ? "oth" : t.p; if (t.order && S.work.orders.find((o) => o.id === t.order)?.company !== v) t.order = null; })} /></F>
        {work ? <>
          <F label="Project"><OrderSelect className={sel} value={t.order} company={t.company} onChange={(v) => update(() => { t.order = v; const o = S.work.orders.find((x) => x.id === v); if (o) { t.company = o.company; t.p = "fin"; } })} /></F>
          <F label="Function"><FnSelect className={sel} value={t.fn} onChange={(v) => update(() => { t.fn = v; if (v) t.p = "fin"; })} /></F>
        </> : <>
          <F label="List"><ListSelect className={sel} value={t.list} onChange={(v) => update(() => { t.list = v; })} /></F>
          <F label="Asset"><AssetSelect className={sel} value={t.asset} onChange={(v) => update(() => { t.asset = v; })} /></F>
        </>}
      </div>
      {(lead || meet || (t.week && !t.date)) && <div className="flex flex-wrap gap-1.5 text-[12px]">
        {lead && <span className="rounded-md border border-dashed px-1.5 py-0.5">Lead: <b>{lead.title || "untitled"}</b>{lead.org ? ` · ${lead.org}` : ""}</span>}
        {meet && <span className="rounded-md border border-dashed px-1.5 py-0.5">Meeting: <b>{meet.title}</b>{meet.date ? ` · ${fmtShort(meet.date)}` : ""}</span>}
        {t.week && !t.date && <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium">Was for week of {fmtShort(t.week)}</span>}
      </div>}
    </div>);
}

function TaskCard({ t }: { t: Task }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-lg font-semibold leading-snug">{t.t}</div>
      <Context t={t} />
      {t.notes && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{t.notes}</p>}
    </div>);
}

/** The 2×2 matrix as four big buttons: columns are urgent / not urgent, rows important / not important. */
function MatrixPick({ value, onPick }: { value: number | null; onPick: (q: number) => void }) {
  const cell = (q: number, key: string) => (
    <button key={q} onClick={() => onPick(q)}
      className={cn("flex min-h-[88px] flex-col items-start justify-between rounded-xl border-2 p-3 text-left transition-colors sm:min-h-[104px]", value === q ? qColor[q] + " border-current" : "hover:bg-accent", qColor[q].split(" ")[0])}>
      <span className="flex w-full items-center justify-between"><span className="text-base font-bold">Q{q} · {QLABEL[q]}</span><kbd className="hidden rounded border px-1 text-[10px] text-muted-foreground sm:inline">{key}</kbd></span>
      <span className="text-xs text-muted-foreground">{QSUB[q]}</span>
    </button>);
  return (
    <div className="grid grid-cols-[18px_1fr_1fr] gap-2">
      <div />
      <div className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Urgent</div>
      <div className="text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Not urgent</div>
      <div className="flex items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Important</span></div>
      {cell(1, "1")}{cell(2, "2")}
      <div className="flex items-center justify-center"><span className="-rotate-90 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Not imp.</span></div>
      {cell(3, "3")}{cell(4, "4")}
    </div>);
}

/** Open tasks and meetings already on a day, so he can see which days are full. */
const loadOn = (d: string) => S.tasks.filter((t) => t.date === d && !t.done).length + S.net.meetings.filter((m) => m.date === d && m.status === "planned").length;

function DayPick({ t, ws, onPick }: { t: Task; ws: string; onPick: (d: string | null, week: string | null) => void }) {
  const today = todayStr(); const days = weekDays(ws).filter((d) => d >= today);
  const q = quad(t), early = today < ws; // planning next week: still allow "today" for something urgent
  const suggest = !days.length ? null : q === 1 ? days[0] : [...days].sort((a, b) => loadOn(a) - loadOn(b) || a.localeCompare(b))[0];
  return (
    <div>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {weekDays(ws).map((d, i) => {
          const past = d < today, n = loadOn(d);
          return (
            <button key={d} disabled={past} onClick={() => onPick(d, null)}
              className={cn("relative flex flex-col items-center rounded-xl border-2 py-2.5 transition-colors", past ? "opacity-35" : "hover:border-brand hover:bg-brand/10", d === suggest && "border-brand/70 bg-brand/5", d === today && "ring-1 ring-brand/50")}>
              <span className="text-[11px] font-semibold uppercase text-muted-foreground">{d === today ? "Today" : DOW[parseYmd(d).getDay()]}</span>
              <span className="text-xl font-bold num">{parseYmd(d).getDate()}</span>
              <span className={cn("text-[10.5px] num", n >= 6 ? "font-semibold text-q1" : "text-muted-foreground")}>{n ? `${n} on` : "free"}</span>
              <kbd className="absolute right-1 top-1 hidden rounded border px-0.5 text-[9px] leading-tight text-muted-foreground sm:inline">{i + 1}</kbd>
              {d === suggest && <span className="absolute -top-2 rounded-full bg-brand px-1.5 text-[9.5px] font-bold text-black">suggested</span>}
            </button>);
        })}
        <button onClick={() => onPick(null, ws)} className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed py-2.5 text-center text-xs font-medium hover:bg-accent sm:hidden">This week,<br />any day</button>
      </div>
      <div className={cn("mt-2 grid grid-cols-2 gap-2", early ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        {early && <Button variant="outline" className="col-span-2 sm:col-span-1" onClick={() => onPick(today, null)}><Sun />Today <kbd className="ml-1 hidden text-[10px] text-muted-foreground sm:inline">T</kbd></Button>}
        <Button variant="outline" className="hidden sm:inline-flex" onClick={() => onPick(null, ws)}><CalendarRange />Any day <kbd className="ml-1 text-[10px] text-muted-foreground">W</kbd></Button>
        <Button variant="outline" onClick={() => onPick(null, addDays(ws, 7))}><CalendarDays />Week after <kbd className="ml-1 hidden text-[10px] text-muted-foreground sm:inline">N</kbd></Button>
        <Button variant="outline" onClick={() => onPick(null, null)}><Inbox />Backlog <kbd className="ml-1 hidden text-[10px] text-muted-foreground sm:inline">B</kbd></Button>
      </div>
    </div>);
}

export function PlanWizard() {
  const ui = useUI(); useStore();
  const open = !!ui.wizard;
  const [step, setStep] = React.useState<Step>("start");
  const [scope, setScope] = React.useState<PlanScope>("all");
  const [ws, setWs] = React.useState(defaultWeek);
  const [queue, setQueue] = React.useState<string[]>([]); // frozen at the start of each step so tasks don't jump around
  const [sortQueue, setSortQueue] = React.useState<string[]>([]); // kept so Back can return from step 2 into step 1
  const [pos, setPos] = React.useState(0);
  const [hist, setHist] = React.useState<Undo[]>([]);
  const [tally, setTally] = React.useState<Tally>({ sorted: 0, planned: 0, done: 0, dropped: 0 });

  React.useEffect(() => { if (open) { setStep("start"); setWs(defaultWeek()); setHist([]); setTally({ sorted: 0, planned: 0, done: 0, dropped: 0 }); } }, [open]);

  const nSort = toSort(S, scope).length, nPlan = toPlan(S, ws, scope).length;
  const t = step === "sort" || step === "plan" ? S.tasks.find((x) => x.id === queue[pos]) : undefined;

  const begin = (s: "sort" | "plan") => {
    const q = (s === "sort" ? toSort(S, scope) : toPlan(S, ws, scope)).map((x) => x.id);
    if (!q.length) { if (s === "sort") return begin("plan"); setStep("end"); return; }
    if (s === "sort") setSortQueue(q);
    setQueue(q); setPos(0); setStep(s);
  };
  const next = () => { if (pos + 1 < queue.length) setPos(pos + 1); else if (step === "sort") begin("plan"); else setStep("end"); };
  const act = (fn: (x: Task) => void, k: keyof Tally) => {
    if (!t) return;
    setHist((h) => [...h, { id: t.id, snap: JSON.parse(JSON.stringify(t)), ix: S.tasks.indexOf(t), step, pos, k }]);
    update(() => fn(t)); setTally((c) => ({ ...c, [k]: c[k] + 1 })); next();
  };
  const skip = () => { if (!t) return; setHist((h) => [...h, { id: t.id, snap: null, ix: -1, step, pos }]); next(); };
  const back = () => {
    const u = hist[hist.length - 1]; if (!u) return;
    setHist(hist.slice(0, -1));
    if (u.k) setTally((c) => ({ ...c, [u.k!]: c[u.k!] - 1 }));
    if (u.snap) update((S) => {
      const i = S.tasks.findIndex((x) => x.id === u.id);
      if (i >= 0) S.tasks[i] = u.snap!; else S.tasks.splice(Math.min(u.ix, S.tasks.length), 0, u.snap!);
    });
    if (u.step !== step) setQueue(sortQueue);
    setStep(u.step); setPos(u.pos);
  };

  const pickQ = (q: number) => act((x) => setQ(x, q), "sorted");
  const pickDay = (d: string | null, week: string | null) => act((x) => { const old = x.date; setDay(x, d, week); if (old) normalizeTop(S, old); }, "planned");
  const markDone = () => act((x) => setDone(x, true), "done");
  const drop = () => act((x) => { S.tasks = S.tasks.filter((y) => y.id !== x.id); }, "dropped");

  React.useEffect(() => {
    if (!open || (step !== "sort" && step !== "plan")) return;
    const f = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("[role=listbox]") || (e.target as HTMLElement)?.closest?.("[role=combobox]")) return; // a picker is open or focused: its typing isn't a shortcut
      const k = e.key.toLowerCase();
      if (k === "backspace") { e.preventDefault(); back(); return; }
      if (k === "s") { skip(); return; }
      if (k === "d") { markDone(); return; }
      if (step === "sort" && ["1", "2", "3", "4"].includes(k)) pickQ(+k);
      if (step === "plan") {
        if (/^[1-7]$/.test(k)) { const d = weekDays(ws)[+k - 1]; if (d >= todayStr()) pickDay(d, null); }
        if (k === "w") pickDay(null, ws);
        if (k === "n") pickDay(null, addDays(ws, 7));
        if (k === "b") pickDay(null, null);
        if (k === "t" && todayStr() < ws) pickDay(todayStr(), null);
      }
    };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  });

  const close = () => setUI({ wizard: false });
  const thisWs = weekStart(todayStr());

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col gap-0 rounded-none p-0 sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="border-b px-5 pb-3 pt-[max(1rem,env(safe-area-inset-top))] pr-12">
          <DialogTitle className="text-base">{step === "plan" ? "Step 2 · Give each task a day" : step === "sort" ? "Step 1 · Urgent or important?" : "Sort & plan"}</DialogTitle>
          <DialogDescription className="mt-1 text-xs">
            {step === "sort" ? "Tap the box it belongs in. One task at a time." : step === "plan" ? `Week of ${fmtDay(ws)}. Do-now tasks come first.` : "Rate new tasks into the matrix, then put them on days of the week."}
          </DialogDescription>
          {(step === "sort" || step === "plan") && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(pos / Math.max(1, queue.length)) * 100}%` }} /></div>
              <span className="shrink-0 text-xs text-muted-foreground num">{pos + 1} of {queue.length}</span>
            </div>)}
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {step === "start" && (
            <div className="space-y-5">
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Which tasks</div>
                <div className="flex gap-1.5">{([["all", "Everything"], ["work", "Companies"], ["life", "Personal & life"]] as [PlanScope, string][]).map(([v, l]) => (
                  <button key={v} onClick={() => setScope(v)} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", scope === v ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{l}</button>))}</div>
              </div>
              <div>
                <div className="mb-1.5 text-xs font-medium text-muted-foreground">Plan which week</div>
                <div className="flex gap-1.5">{[thisWs, addDays(thisWs, 7)].map((w, i) => (
                  <button key={w} onClick={() => setWs(w)} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", ws === w ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>{i ? "Next week" : "This week"} <span className="opacity-70">· {fmtShort(w)}</span></button>))}</div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border bg-card p-4"><div className="text-3xl font-bold num">{nSort}</div><div className="text-sm text-muted-foreground">not rated yet</div></div>
                <div className="rounded-xl border bg-card p-4"><div className="text-3xl font-bold num">{nPlan}</div><div className="text-sm text-muted-foreground">rated, no day yet</div></div>
              </div>
              <p className="text-xs text-muted-foreground">Repeating chores are left out of step 1. Q4 “Later” tasks skip step 2 and stay in the backlog. You can go back on any answer.</p>
            </div>)}

          {step === "sort" && t && (
            <div className="space-y-4">
              <TaskCard t={t} />
              <MatrixPick value={quad(t)} onPick={pickQ} />
            </div>)}

          {step === "plan" && t && (
            <div className="space-y-4">
              <TaskCard t={t} />
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((n) => <button key={n} onClick={() => update(() => setQ(t, n))} title="Change priority" className={cn("truncate rounded-md border px-1 py-1 text-[11px] font-semibold sm:text-xs", quad(t) === n ? qColor[n] : "text-muted-foreground hover:bg-accent")}>Q{n} {QLABEL[n]}</button>)}
              </div>
              <DayPick t={t} ws={ws} onPick={pickDay} />
            </div>)}

          {step === "end" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand/15 text-brand"><Check className="h-7 w-7" /></div>
              <div className="text-lg font-semibold">{tally.sorted + tally.planned + tally.done + tally.dropped ? "Done. Your week is planned." : "Nothing waiting. All tasks are sorted and planned."}</div>
              <div className="flex flex-wrap justify-center gap-2 text-sm">
                {tally.sorted > 0 && <span className="rounded-full bg-muted px-3 py-1">{tally.sorted} rated</span>}
                {tally.planned > 0 && <span className="rounded-full bg-muted px-3 py-1">{tally.planned} given a day or week</span>}
                {tally.done > 0 && <span className="rounded-full bg-muted px-3 py-1">{tally.done} already done</span>}
                {tally.dropped > 0 && <span className="rounded-full bg-muted px-3 py-1">{tally.dropped} deleted</span>}
              </div>
              <WeekLoad ws={ws} />
            </div>)}
        </div>

        <div className="flex items-center gap-2 border-t px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {step === "start" && <>
            <Button variant="ghost" onClick={close}>Not now</Button>
            <div className="flex-1" />
            {nSort > 0 && nPlan > 0 && <Button variant="outline" onClick={() => begin("plan")}>Only give days</Button>}
            <Button variant="brand" onClick={() => begin("sort")} disabled={!nSort && !nPlan}>{nSort ? `Start with ${nSort}` : nPlan ? "Give them days" : "Nothing to do"}</Button>
          </>}
          {(step === "sort" || step === "plan") && t && <>
            <Button variant="ghost" size="sm" onClick={back} disabled={!hist.length}><ArrowLeft />Back</Button>
            <div className="flex-1" />
            <Button variant="ghost" size="sm" className="text-destructive" onClick={drop} title="Delete this task"><Trash2 /><span className="hidden sm:inline">Delete</span></Button>
            <Button variant="ghost" size="sm" onClick={markDone}><Check /><span className="sm:hidden">Done</span><span className="hidden sm:inline">Done already</span></Button>
            <Button variant="outline" size="sm" onClick={skip}><SkipForward />Skip</Button>
          </>}
          {(step === "sort" || step === "plan") && !t && <Button variant="outline" onClick={next}>Next</Button>}
          {step === "end" && <>
            <Button variant="ghost" onClick={close}>Close</Button>
            <div className="flex-1" />
            <Button variant="brand" onClick={() => { setUI({ wizard: false, week: ws }); location.hash = "week"; }}>Open the week</Button>
          </>}
        </div>
      </DialogContent>
    </Dialog>);
}

/** Small bar per day for the end screen: how full each day of the planned week is now. */
function WeekLoad({ ws }: { ws: string }) {
  const days = weekDays(ws); const n = days.map(loadOn); const max = Math.max(4, ...n);
  return (
    <div className="mx-auto grid max-w-md grid-cols-7 gap-1.5 pt-2">
      {days.map((d, i) => (
        <div key={d} className="flex flex-col items-center gap-1">
          <div className="flex h-20 w-full items-end rounded-md bg-muted"><div className={cn("w-full rounded-md", n[i] >= 6 ? "bg-q1" : "bg-brand")} style={{ height: `${(n[i] / max) * 100}%` }} /></div>
          <span className="text-[10.5px] text-muted-foreground">{DOW[parseYmd(d).getDay()]}</span>
          <span className="text-xs font-semibold num">{n[i]}</span>
        </div>))}
    </div>);
}
