import * as React from "react";
import { cn } from "@/lib/utils";
import { S, update, useStore, toast } from "@/lib/store";
import { MILESTONES, looksRepeats, setDone, shotStreak, topOf } from "@/lib/model";
import { addDays, DOWL, MONL, fmtDay, hm, pad, timeToMin, todayStr, ymd } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { CompanyBadge } from "@/components/bits";
import { setUI } from "@/components/ui-state";
import { stats } from "@/views/Quit";
import { flows, freeStreak, nights, phoneTracking, sleepCfg, wakeStreak } from "@/lib/health";
import { AlarmClock, ArrowRight, Camera, Clock3, Play, Smartphone, Sparkles } from "lucide-react";

/* Dashboard: the "am I in flow?" screen. A big clock (time blindness), the day's remaining hours, what's on now and next,
   Top 3, focus minutes, private streak rings (no habit names), and body tiles that later threads fill from Apple Health,
   Screen Time and the morning selfie. */

const useNow = () => { const [n, setN] = React.useState(() => new Date()); React.useEffect(() => { const i = setInterval(() => setN(new Date()), 1000); return () => clearInterval(i); }, []); return n; };
const greet = (h: number) => (h < 5 ? "Late night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Wind down");
const fmt12 = (min: number) => { const h = Math.floor(min / 60) % 24, m = min % 60; return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? "AM" : "PM"}`; };

type Slot = { id: string; title: string; start: number; end: number; kind: "task" | "meeting"; sub?: string; taskId?: string };
function slotsToday(d: string): Slot[] {
  const t = S.tasks.filter((x) => x.date === d && x.start && !x.done).map((x) => { const s = timeToMin(x.start!)!; return { id: x.id, title: x.t, start: s, end: s + (x.est || 30), kind: "task" as const, taskId: x.id }; });
  const m = S.net.meetings.filter((x) => x.date === d && x.start && x.status !== "cancelled").map((x) => { const s = timeToMin(x.start!)!; return { id: x.id, title: x.title, start: s, end: s + (x.mins || 60), kind: "meeting" as const, sub: [x.who, x.place].filter(Boolean).join(" · ") }; });
  return [...t, ...m].sort((a, b) => a.start - b.start);
}

function ClockCard({ now }: { now: Date }) {
  const wake = timeToMin(S.settings.wake || "07:00")!, sleep = timeToMin(S.settings.sleep || "23:00")!;
  const nm = now.getHours() * 60 + now.getMinutes();
  const span = sleep - wake, into = Math.min(Math.max(nm - wake, 0), span), pct = span > 0 ? (into / span) * 100 : 0;
  const left = sleep - nm;
  const h = now.getHours(), h12 = ((h + 11) % 12) + 1;
  const slots = slotsToday(todayStr());
  const curr = slots.find((s) => s.start <= nm && nm < s.end), next = slots.find((s) => s.start > nm);
  return (
    <Card className="overflow-hidden border-brand/50 bg-gradient-to-br from-brand/15 via-card to-card">
      <CardContent className="p-5 sm:p-7">
        <div className="text-sm font-medium text-muted-foreground">{greet(h)}, Vignesh</div>
        <div className="mt-1 flex items-end gap-3" aria-live="off">
          <div className="font-mono text-[64px] font-bold leading-none tracking-tighter num sm:text-[96px]" data-testid="clock">{h12}:{pad(now.getMinutes())}</div>
          <div className="mb-1.5 flex flex-col font-mono leading-tight sm:mb-3"><span className="text-xl font-semibold text-muted-foreground num sm:text-3xl">{pad(now.getSeconds())}</span><span className="text-xs font-semibold text-muted-foreground sm:text-sm">{h < 12 ? "AM" : "PM"}</span></div>
        </div>
        <div className="mt-2 text-base font-semibold sm:text-lg">{DOWL[now.getDay()]}, {now.getDate()} {MONL[now.getMonth()]}</div>
        <div className="mt-5">
          <div className="relative h-3 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand transition-all" style={{ width: pct + "%" }} />
            {slots.map((s) => <i key={s.id} title={s.title} className={cn("absolute top-0 h-full opacity-70", s.kind === "meeting" ? "bg-fam" : "bg-fin")} style={{ left: Math.max(0, ((s.start - wake) / span) * 100) + "%", width: Math.max(0.6, ((s.end - s.start) / span) * 100) + "%" }} />)}
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-muted-foreground"><span>Up {fmt12(wake)}</span><span className="font-semibold text-foreground">{nm < wake ? `Day starts in ${hm(wake - nm)}` : left > 0 ? `${hm(left)} of your day left` : "Past bedtime. Sleep is the best focus tool."}</span><span>Bed {fmt12(sleep)}</span></div>
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <NowSlot label="Now" s={curr} nm={nm} empty="Nothing booked right now. Pick one Top 3 task and start a focus block." />
          <NowSlot label="Next" s={next} nm={nm} empty="Nothing else timed today." />
        </div>
      </CardContent>
    </Card>);
}
function NowSlot({ label, s, nm, empty }: { label: string; s?: Slot; nm: number; empty: string }) {
  return (
    <button disabled={!s} onClick={() => s && (s.kind === "task" ? setUI({ taskSheet: s.taskId }) : setUI({ meeting: { id: s.id } }))} className="rounded-lg border bg-card/80 p-3 text-left disabled:cursor-default">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />{label}{s && <span className="ml-auto normal-case tracking-normal">{label === "Now" ? `${hm(s.end - nm)} left` : `in ${hm(s.start - nm)}`}</span>}</div>
      {s ? <><div className="mt-1 truncate font-semibold">{s.title}</div><div className="truncate text-xs text-muted-foreground">{fmt12(s.start)} to {fmt12(s.end)}{s.kind === "meeting" ? " · Meeting" : ""}{s.sub ? ` · ${s.sub}` : ""}</div></> : <div className="mt-1 text-sm text-muted-foreground">{empty}</div>}
    </button>);
}

function FocusCard() {
  const d = todayStr(), top = topOf(S, d);
  const mins = S.focus.filter((f) => ymd(new Date(f.at)) === d && f.kind !== "meeting").reduce((a, f) => a + (+f.mins || 0), 0);
  const blocks = S.focus.filter((f) => ymd(new Date(f.at)) === d && f.kind === "focus").length;
  const firstOpen = top.find((t) => !t.done);
  const goFocus = (id?: string) => { try { if (id) localStorage.setItem("lp2-focus-task", id); } catch {} location.hash = "focus"; };
  return (
    <Card>
      <CardHeader className="flex-row items-start space-y-0 pb-3"><div className="mr-auto"><CardTitle>Today's Top 3</CardTitle><CardDescription>If only these get done, the day counts.</CardDescription></div><a href="#today" className="text-sm font-medium text-muted-foreground hover:text-foreground">Today <ArrowRight className="inline h-3.5 w-3.5" /></a></CardHeader>
      <CardContent className="space-y-2">
        {[0, 1, 2].map((i) => { const t = top[i]; return t ? (
          <div key={t.id} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2.5", t.done && "opacity-60")}>
            <span className="w-4 text-center font-bold text-brand num">{i + 1}</span>
            <Checkbox checked={t.done} onCheckedChange={(v) => update(() => { setDone(t, !!v); if (v && topOf(S, d).length === 3 && topOf(S, d).every((x) => x.done)) toast("Top 3 done. The day already counts."); })} />
            <button className="min-w-0 flex-1 text-left" onClick={() => setUI({ taskSheet: t.id })}><div className={cn("truncate font-medium", t.done && "line-through text-muted-foreground")}>{t.t}</div>{t.company && <div className="mt-0.5"><CompanyBadge id={t.company} /></div>}</button>
            {!t.done && <Button variant="ghost" size="icon-sm" onClick={() => goFocus(t.id)} title="Focus on this"><Play /></Button>}
          </div>) : <a key={i} href="#today" className="flex items-center gap-3 rounded-lg border border-dashed px-3 py-2.5 text-sm text-muted-foreground hover:bg-accent"><span className="w-4 text-center font-bold num">{i + 1}</span>Pick a task in Today</a>; })}
        <div className="flex items-center gap-3 rounded-lg bg-muted/60 px-3 py-2.5">
          <div className="mr-auto"><div className="text-xs text-muted-foreground">Focused today</div><div className="text-xl font-bold num">{hm(mins)}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{blocks} block{blocks === 1 ? "" : "s"}</span></div></div>
          <Button variant="brand" onClick={() => goFocus(firstOpen?.id)}><Play />{firstOpen ? "Focus on #" + (top.indexOf(firstOpen) + 1) : "Start focus"}</Button>
        </div>
      </CardContent>
    </Card>);
}

/* Private streak rings, Apple Fitness style: one concentric ring per habit, no names or reasons on screen.
   Each ring closes at the habit's next milestone (1, 3, 7, 14, 30... days); the legend shows only colour and days. */
const RING_COLORS = ["#fa114f", "#7ed321", "#12c6d6", "#ff9f0a", "#a259ff", "#ff5e3a"];
function StreakRings({ vices, now }: { vices: any[]; now: Date }) {
  void now; // re-render every second with the clock
  const L = vices.slice(0, 6).map((v, i) => {
    const st = stats(v), color = RING_COLORS[i % RING_COLORS.length];
    if (!st) return { id: v.id, color, days: null as number | null, nx: null as number | null, pct: 0 };
    const days = Math.floor(st.cur / 864e5), nx = MILESTONES.find((m) => m * 864e5 > st.cur) || null;
    return { id: v.id, color, days, nx, pct: nx ? st.cur / (nx * 864e5) : 1 };
  });
  const W = 10, gap = 2.5, R0 = 56;
  return (
    <a href="#quit" aria-label="Streaks" className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-accent/40" data-testid="rings">
      <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0 -rotate-90">
        {L.map((x, i) => { const r = R0 - W / 2 - i * (W + gap); if (r < W) return null; const C = 2 * Math.PI * r;
          return <g key={x.id}><circle cx="60" cy="60" r={r} fill="none" stroke={x.color} strokeOpacity={0.18} strokeWidth={W} />
            {x.pct > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke={x.color} strokeWidth={W} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, Math.max(0.02, x.pct)))} className="transition-all duration-700" />}</g>; })}
      </svg>
      <div className="min-w-0 space-y-1.5">
        <div className="font-semibold">Streaks</div>
        {L.length ? L.map((x) => <div key={x.id} className="flex items-baseline gap-2 text-sm"><i className="h-2.5 w-2.5 shrink-0 translate-y-[1px] rounded-full" style={{ background: x.color }} />{x.days == null ? <span className="text-muted-foreground">not started</span> : <><b className="num">{x.days}d</b><span className="text-xs text-muted-foreground num">{x.nx ? `of ${x.nx}` : "1y+"}</span></>}</div>)
          : <div className="text-sm text-muted-foreground">Set up in Quit</div>}
      </div>
    </a>);
}


const toSleepTab = () => { try { localStorage.setItem("lp2-fittab", "sleep"); } catch {} };
function Strip({ cls }: { cls: (d: string) => string }) {
  return <div className="mt-2 grid grid-cols-7 gap-1">{[...Array(7)].map((_, i) => { const d = addDays(todayStr(), i - 6); return <div key={i} className="text-center"><i className={cn("block h-6 rounded-md", cls(d) || "border border-dashed")} /><span className="text-[10px] text-muted-foreground">{fmtDay(d).slice(0, 2)}</span></div>; })}</div>;
}
/** Wake-up vs target, from Apple Health sleep the iPhone Shortcut posts (lib/health.ts). */
function WakeTile() {
  const cfg = sleepCfg(S), ns = nights(S.hlog, cfg), t = todayStr(), by = new Map(ns.map((n) => [n.date, n])), n = by.get(t);
  const streak = wakeStreak(ns, t), has = (S.hlog.sleep || []).length > 0;
  const late = (x: number) => (x > 0 ? `${hm(x)} late` : `${hm(-x)} early`);
  return (
    <a href="#fitness" onClick={toSleepTab} className="block rounded-xl border bg-card p-4 transition-colors hover:border-foreground/30" data-testid="wake-tile">
      <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-brand"><AlarmClock className="h-4 w-4" /></span><div className="mr-auto font-semibold">Wake-up</div><span className="text-xs text-muted-foreground">Target {fmt12(timeToMin(cfg.wake)!)}</span></div>
      {n ? <div className="mt-3 flex items-baseline gap-1.5"><span className={cn("text-2xl font-bold tracking-tight num", n.wakeOk ? "text-emerald-600 dark:text-emerald-400" : n.wakeDiff > 0 ? "text-destructive" : "")}>{fmt12(Math.round((n.wake - new Date(t + "T00:00").getTime()) / 60e3))}</span><span className="text-sm text-muted-foreground">{n.wakeOk ? "on time" : late(n.wakeDiff)} · slept {hm(n.asleep)}</span></div>
        : <div className="mt-3 flex items-baseline gap-1.5"><span className="text-2xl font-bold tracking-tight num">{streak}</span><span className="text-sm text-muted-foreground">day on-time streak</span></div>}
      <Strip cls={(d) => { const x = by.get(d); return x ? (x.wakeOk ? "bg-emerald-500" : x.wakeDiff > 0 ? "bg-destructive" : "bg-brand") : ""; }} />
      <p className="mt-2 text-xs text-muted-foreground">{!has ? "Connect the iPhone sleep Shortcut (Fitness › Sleep) to fill this in." : n ? `${streak} day on-time streak. ${n.sleepOk ? "Sleep goal met." : `${hm(-n.sleepDiff)} short of your sleep goal.`}` : "Today's sleep isn't in yet. Open Ultrahuman to sync it."}</p>
    </a>);
}
/** Phone opens during workouts, from the app-open and Focus Shortcuts (lib/health.ts). */
function PhoneTile() {
  const fs = flows(S).filter((f) => !f.live), streak = freeStreak(flows(S)), on = phoneTracking(S);
  const day = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const last = fs[0];
  return (
    <a href="#fitness" onClick={toSleepTab} className="block rounded-xl border bg-card p-4 transition-colors hover:border-foreground/30" data-testid="phone-tile">
      <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fit/15 text-fit"><Smartphone className="h-4 w-4" /></span><div className="mr-auto font-semibold">Phone-free workouts</div></div>
      <div className="mt-3 flex items-baseline gap-1.5"><span className="text-2xl font-bold tracking-tight num">{streak}</span><span className="text-sm text-muted-foreground">in a row</span></div>
      <Strip cls={(d) => { const x = fs.filter((f) => day(f.start) === d); return !x.length ? "" : x.every((f) => f.free) ? "bg-emerald-500" : "bg-destructive"; }} />
      <p className="mt-2 text-xs text-muted-foreground">{!on ? "Connect the app-open Shortcut (Fitness › Sleep) so phone checks during workouts count." : last ? (last.free ? `Last workout: phone-free.` : `Last workout: ${last.checks} phone ${last.checks === 1 ? "check" : "checks"}, ${hm(last.screenMin)}.`) : "No workouts yet."}</p>
    </a>);
}

function LooksTile() {
  const t = todayStr(), shots = new Set(S.looks?.shots || []), streak = shotStreak(shots), took = shots.has(t);
  const reps = looksRepeats(S).filter((r) => !r.paused);
  const doneT = (id: string) => S.tasks.some((x) => x.ref?.rep === id && x.done && (x.doneAt || "").slice(0, 10) === t);
  const today = reps.filter((r) => r.next <= t || doneT(r.id)), nDone = today.filter((r) => doneT(r.id)).length;
  return (
    <a href="#looks" className="block rounded-xl border bg-card p-4 transition-colors hover:border-foreground/30" data-testid="looks-tile">
      <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-fam/15 text-fam"><Camera className="h-4 w-4" /></span><div className="mr-auto font-semibold">Looks routine</div><ArrowRight className="h-4 w-4 text-muted-foreground" /></div>
      <div className="mt-3 flex items-baseline gap-1.5"><span className="text-2xl font-bold tracking-tight num">{streak}</span><span className="text-sm text-muted-foreground">day selfie streak</span></div>
      <div className="mt-2 grid grid-cols-7 gap-1">{[...Array(7)].map((_, i) => { const d = addDays(t, i - 6); return <div key={i} className="text-center"><i className={cn("block h-6 rounded-md", shots.has(d) ? "bg-fam" : "border border-dashed")} /><span className="text-[10px] text-muted-foreground">{fmtDay(d).slice(0, 2)}</span></div>; })}</div>
      <p className="mt-2 text-xs text-muted-foreground">{took ? "Today's selfie is done." : "Today's selfie: not yet."} {reps.length ? `Routines today: ${nDone} of ${today.length} done.` : "Add your routines on the Looks page."}</p>
    </a>);
}

export function Dashboard() {
  useStore(); const now = useNow();
  const vices = S.vices.list;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <ClockCard now={now} />
        <FocusCard />
      </div>
      <section>
        <div className="mb-2 flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" /><h2 className="font-semibold">Streaks and routine</h2></div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <StreakRings vices={vices} now={now} />
          <WakeTile />
          <PhoneTile />
          <LooksTile />
        </div>
      </section>
    </div>);
}
