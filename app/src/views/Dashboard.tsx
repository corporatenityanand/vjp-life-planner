import * as React from "react";
import { cn } from "@/lib/utils";
import { S, update, useStore, toast } from "@/lib/store";
import { MILESTONES, setDone, topOf } from "@/lib/model";
import { addDays, DOWL, MONL, dur, durText, fmtDay, hm, pad, timeToMin, todayStr, ymd } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { CompanyBadge } from "@/components/bits";
import { setUI } from "@/components/ui-state";
import { reasonsOf, stats } from "@/views/Quit";
import { AlarmClock, ArrowRight, Camera, Clock3, Play, ShieldCheck, Smartphone, Sparkles } from "lucide-react";

/* Dashboard: the "am I in flow?" screen. A big clock (time blindness), the day's remaining hours, what's on now and next,
   Top 3, focus minutes, quit streaks with a reason to stay clean, and body tiles that later threads fill from Apple Health,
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

function StreakTile({ v, now }: { v: any; now: Date }) {
  const st = stats(v);
  const R = reasonsOf(v);
  if (!st) return <a href="#quit" className="flex flex-col justify-between rounded-xl border border-dashed p-4 text-sm text-muted-foreground hover:bg-accent"><b className="text-foreground">{v.name}</b>Set your quit date to start the clock <ArrowRight className="mt-1 h-4 w-4" /></a>;
  const x = dur(st.cur), nx = MILESTONES.find((m) => m * 864e5 > st.cur), prev = [...MILESTONES].reverse().find((m) => m * 864e5 <= st.cur) || 0;
  const pctv = nx ? ((st.cur - prev * 864e5) / ((nx - prev) * 864e5)) * 100 : 100;
  const reason = R.length ? R[Math.floor(now.getTime() / 30000) % R.length] : null; // a new reason every 30 s
  const quitDay = ymd(new Date(v.quitAt)), t = todayStr();
  // ring: progress to the next milestone
  const C = 2 * Math.PI * 26;
  return (
    <a href="#quit" className="block rounded-xl border bg-card p-4 transition-colors hover:border-emerald-600/50" data-testid="streak">
      <div className="flex items-center gap-3">
        <svg viewBox="0 0 60 60" className="h-16 w-16 shrink-0 -rotate-90"><circle cx="30" cy="30" r="26" fill="none" strokeWidth="6" className="stroke-muted" /><circle cx="30" cy="30" r="26" fill="none" strokeWidth="6" strokeLinecap="round" className="stroke-emerald-600 transition-all" strokeDasharray={C} strokeDashoffset={C * (1 - pctv / 100)} /><text x="30" y="30" transform="rotate(90 30 30)" textAnchor="middle" dominantBaseline="central" className="fill-foreground text-[17px] font-bold">{x.d}</text></svg>
        <div className="min-w-0">
          <div className="truncate font-semibold">{v.name}</div>
          <div className="font-mono text-sm text-muted-foreground num">{x.d}d {pad(x.h)}:{pad(x.m)}:{pad(x.s)}</div>
          <div className="text-xs text-muted-foreground">{nx ? `${durText(nx * 864e5 - st.cur)} to ${nx}-day mark` : "Over a year clean"}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[repeat(14,minmax(0,1fr))] gap-[2px]">{[...Array(14)].map((_, i) => { const d = addDays(t, i - 13); const rel = (v.relapses || []).some((y: any) => ymd(new Date(y.at)) === d); return <i key={i} title={fmtDay(d)} className={cn("h-2.5 rounded-[2px] bg-muted", rel ? "bg-destructive" : d >= quitDay && "bg-emerald-600/80")} />; })}</div>
      <div className="mt-2.5 min-h-[2.5rem] text-sm leading-snug">{reason ? <><span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Why: </span>{reason.t}</> : <span className="text-muted-foreground">Add your reasons in Quit. They show here.</span>}</div>
      <div className="mt-1 text-[11px] text-muted-foreground">Best {durText(st.longest)} · {st.relapses} relapse{st.relapses === 1 ? "" : "s"}</div>
    </a>);
}

function SoonTile({ icon: I, title, target, body, tone }: { icon: any; title: string; target: string; body: string; tone: string }) {
  return (
    <div className="rounded-xl border bg-card p-4" data-testid="soon">
      <div className="flex items-center gap-2"><span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", tone)}><I className="h-4 w-4" /></span><div className="mr-auto font-semibold">{title}</div><Badge variant="outline" className="text-[10px]">Coming next</Badge></div>
      <div className="mt-3 text-2xl font-bold tracking-tight text-muted-foreground/70 num">{target}</div>
      <div className="mt-2 grid grid-cols-7 gap-1">{[...Array(7)].map((_, i) => { const d = addDays(todayStr(), i - 6); return <div key={i} className="text-center"><i className="block h-6 rounded-md border border-dashed" /><span className="text-[10px] text-muted-foreground">{fmtDay(d).slice(0, 2)}</span></div>; })}</div>
      <p className="mt-2 text-xs text-muted-foreground">{body}</p>
    </div>);
}

export function Dashboard() {
  useStore(); const now = useNow();
  const vices = S.vices.list;
  const wake = fmt12(timeToMin(S.settings.wake || "07:00")!);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <ClockCard now={now} />
        <FocusCard />
      </div>
      <section>
        <div className="mb-2 flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" /><h2 className="mr-auto font-semibold">Quit streaks</h2><a href="#quit" className="text-sm font-medium text-muted-foreground hover:text-foreground">Quit tracker <ArrowRight className="inline h-3.5 w-3.5" /></a></div>
        {vices.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{vices.map((v) => <StreakTile key={v.id} v={v} now={now} />)}</div>
          : <a href="#quit" className="block rounded-xl border border-dashed p-4 text-sm text-muted-foreground hover:bg-accent">No habits set up yet. Open the Quit tracker to add them.</a>}
      </section>
      <section>
        <div className="mb-2 flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand" /><h2 className="font-semibold">Body and routine</h2></div>
        <div className="grid gap-3 md:grid-cols-3">
          <SoonTile icon={AlarmClock} title="Wake-up" target={`Target ${wake}`} tone="bg-brand/15 text-brand" body="Will show each morning whether you woke on time, and if you under- or overslept, from Apple Health sleep data." />
          <SoonTile icon={Smartphone} title="Phone-free workouts" target="0 min on phone" tone="bg-fit/15 text-fit" body="Will show screen time during each workout from iPhone Screen Time, so training stays in flow." />
          <SoonTile icon={Camera} title="Looks routine" target="Morning selfie" tone="bg-fam/15 text-fam" body="Will show your morning routine checklist and the daily face photo, taken with a face outline for matching shots." />
        </div>
      </section>
    </div>);
}
