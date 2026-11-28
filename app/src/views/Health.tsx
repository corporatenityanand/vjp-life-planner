import * as React from "react";
import { cn } from "@/lib/utils";
import { CFG, S, refresh, toast, update, useStore } from "@/lib/store";
import { Night, Flow, flows, freeStreak, nights, phoneTracking, sleepCfg, wakeStreak } from "@/lib/health";
import { addDays, fmtDay, fmtDT, hm, minToTime, pad, todayStr, timeToMin } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, Stat } from "@/components/bits";
import { AlarmClock, BedDouble, Copy, ExternalLink, PhoneOff, RefreshCw, Smartphone } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ReferenceLine, Cell, LineChart, Line } from "recharts";

const GUIDE = "https://github.com/corporatenityanand/vjp-life-planner/blob/main/HEALTH-SETUP.md";
const clockOf = (ms: number) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const signed = (m: number) => (m > 0 ? "+" : m < 0 ? "−" : "") + hm(Math.abs(m));
const tip = { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 };
const ax = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };

export function wakeText(n: Night, tol: number) {
  if (Math.abs(n.wakeDiff) <= tol) return "on time";
  return n.wakeDiff > 0 ? `${hm(n.wakeDiff)} late` : `${hm(-n.wakeDiff)} early`;
}
export function sleepText(n: Night, goal: number, tol: number) {
  const d = n.sleepDiff;
  if (d < -tol) return `${hm(-d)} short of ${hm(goal * 60)}`;
  if (d > 90) return `${hm(d)} over ${hm(goal * 60)}`;
  return `goal met`;
}

/* ---------- sleep ---------- */
export function SleepCard({ compact, targets = true }: { compact?: boolean; targets?: boolean }) {
  useStore();
  const cfg = sleepCfg(S), ns = nights(S.hlog, cfg), today = todayStr();
  const last = ns[ns.length - 1], isToday = last?.date === today;
  const streak = wakeStreak(ns, today);
  const bedBy = minToTime(((timeToMin(cfg.wake) ?? 420) - Math.round(cfg.goal * 60) + 1440) % 1440);
  const recent = ns.filter((n) => n.date > addDays(today, -14));
  const week = ns.filter((n) => n.date > addDays(today, -7));
  const avg = week.length ? Math.round(week.reduce((a, n) => a + n.asleep, 0) / week.length) : 0;
  const onTime = week.filter((n) => n.wakeOk).length;
  if (!S.hlog.sleep?.length) return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><AlarmClock className="h-4 w-4 text-fit" />Wake at {cfg.wake}</CardTitle>
      <CardDescription>No sleep data yet. Set up the iPhone Shortcut once and your Ultrahuman sleep shows up here every morning.</CardDescription></CardHeader>
      <CardContent><Button size="sm" variant="outline" onClick={() => { try { localStorage.setItem("lp2-fittab", "sleep"); } catch {} location.hash = "fitness"; window.dispatchEvent(new Event("lp-fittab-sleep")); }}>How to connect</Button></CardContent></Card>);
  const Big = last && (
    <div className="grid grid-cols-3 gap-3 sm:flex sm:flex-wrap sm:items-end sm:gap-x-8">
      <div><div className="text-xs font-medium text-muted-foreground">{isToday ? "Woke today" : `Woke ${fmtDay(last.date)}`}</div>
        <div className={cn("text-2xl font-bold num sm:text-3xl", last.wakeOk ? "text-emerald-600 dark:text-emerald-400" : last.wakeDiff > 0 ? "text-destructive" : "text-q2")}>{clockOf(last.wake)}</div>
        <div className="text-xs text-muted-foreground">{wakeText(last, cfg.tol)} vs {cfg.wake}</div></div>
      <div><div className="text-xs font-medium text-muted-foreground">Asleep</div>
        <div className={cn("text-2xl font-bold num sm:text-3xl", last.sleepOk ? "" : "text-destructive")}>{hm(last.asleep)}</div>
        <div className="text-xs text-muted-foreground">{sleepText(last, cfg.goal, cfg.tol)} · bed {clockOf(last.bed)}</div></div>
      <div><div className="text-xs font-medium text-muted-foreground">On-time streak</div><div className="text-2xl font-bold num sm:text-3xl">{streak}<span className="text-base font-medium text-muted-foreground"> {streak === 1 ? "day" : "days"}</span></div><div className="text-xs text-muted-foreground">Bed by {bedBy} tonight</div></div>
    </div>);
  if (compact) return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><AlarmClock className="h-4 w-4 text-fit" />Sleep</CardTitle></CardHeader>
      <CardContent>{Big}{!isToday && <p className="mt-2 text-xs text-muted-foreground">Last night isn't in yet. It arrives when the morning Shortcut runs.</p>}</CardContent></Card>);
  const chart = recent.map((n) => ({ d: fmtDay(n.date).slice(0, 6), h: +(n.asleep / 60).toFixed(2), ok: n.sleepOk, wake: (n.wakeDiff + (timeToMin(cfg.wake) ?? 420)), wakeOk: n.wakeOk }));
  const tgt = timeToMin(cfg.wake) ?? 420, ws = [tgt, ...chart.map((c) => c.wake)];
  const step = Math.max(...ws) - Math.min(...ws) > 150 ? 60 : 30;
  const wDom = [Math.floor(Math.min(...ws) / step) * step, Math.ceil(Math.max(...ws) / step) * step];
  const wTicks: number[] = []; for (let t = wDom[0]; t <= wDom[1]; t += step) wTicks.push(t);
  return (
    <div className="space-y-4">
      <Card><CardHeader className="flex-row items-start space-y-0 pb-3"><div className="mr-auto"><CardTitle className="flex items-center gap-2 text-base"><AlarmClock className="h-4 w-4 text-fit" />Wake at {cfg.wake}, sleep {hm(cfg.goal * 60)}</CardTitle>
        <CardDescription>From Apple Health. Data last arrived {S.hlog.sleepAt ? fmtDT(S.hlog.sleepAt) : "never"}.</CardDescription></div>
        <Button size="sm" variant="ghost" onClick={() => refresh(true)}><RefreshCw />Refresh</Button></CardHeader>
        <CardContent>{Big}{!isToday && <p className="mt-3 text-sm text-muted-foreground">Last night isn't in yet. It arrives when the morning Shortcut runs (or run it now from the Shortcuts app).</p>}</CardContent></Card>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Average asleep, 7 days" value={avg ? hm(avg) : "—"} sub={avg ? signed(avg - Math.round(cfg.goal * 60)) + " vs goal" : undefined} />
        <Stat label="On-time wakes, 7 days" value={`${onTime}/${week.length}`} sub={`within ${cfg.tol} min of ${cfg.wake}`} />
        <Stat label="Overslept, 7 days" value={week.filter((n) => n.wakeDiff > cfg.tol).length} sub="woke late" />
        <Stat label="Short nights, 7 days" value={week.filter((n) => !n.sleepOk).length} sub="under the sleep goal" />
      </div>
      {chart.length > 1 && <div className="grid gap-4 lg:grid-cols-2">
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Wake time, 14 days</CardTitle><CardDescription>Dashed line is {cfg.wake}. Dots below it are late; green dots are on time.</CardDescription></CardHeader>
          <CardContent className="h-[220px] pl-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={chart} margin={{ left: 0, right: 12, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="d" tick={ax} /><YAxis width={44} tick={ax} reversed domain={wDom} ticks={wTicks} tickFormatter={(v) => minToTime(Math.round(v))} /><Tooltip contentStyle={tip} formatter={(v: any) => [minToTime(Math.round(v)), "woke"]} />
            <ReferenceLine y={timeToMin(cfg.wake) ?? 420} stroke="hsl(var(--fin))" strokeDasharray="4 4" />
            <Line isAnimationActive={false} dataKey="wake" stroke="hsl(var(--muted-foreground))" strokeWidth={1.5} dot={(p: any) => <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill={p.payload.wakeOk ? "rgb(16 185 129)" : "hsl(var(--destructive))"} />} /></LineChart></ResponsiveContainer></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Hours asleep, 14 days</CardTitle><CardDescription>Dashed line is your goal of {hm(cfg.goal * 60)}.</CardDescription></CardHeader>
          <CardContent className="h-[220px] pl-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={chart} margin={{ left: 0, right: 12, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="d" tick={ax} /><YAxis width={30} tick={ax} /><Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={tip} formatter={(v: any) => [hm(v * 60), "asleep"]} />
            <ReferenceLine y={cfg.goal} stroke="hsl(var(--fin))" strokeDasharray="4 4" /><Bar isAnimationActive={false} dataKey="h" radius={[4, 4, 0, 0]}>{chart.map((c, i) => <Cell key={i} fill={c.ok ? "rgb(16 185 129)" : "hsl(var(--destructive))"} />)}</Bar></BarChart></ResponsiveContainer></CardContent></Card>
      </div>}
      {targets && <SleepSettings />}
    </div>);
}
function SleepSettings() {
  const cfg = sleepCfg(S);
  const set = (p: Partial<typeof cfg>) => update((S) => { const { wake, ...rest } = p; if (wake) S.settings.wake = wake; if (Object.keys(rest).length) S.settings.sleepCfg = { ...(S.settings.sleepCfg || {}), ...rest }; });
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="text-base">Targets</CardTitle></CardHeader>
      <CardContent className="grid grid-cols-3 gap-3 sm:max-w-md">
        <div><Label className="text-xs">Wake at</Label><Input type="time" value={cfg.wake} onChange={(e) => e.target.value && set({ wake: e.target.value })} /></div>
        <div><Label className="text-xs">Sleep goal (h)</Label><Input type="number" step="0.25" min={4} max={11} value={cfg.goal} onChange={(e) => +e.target.value && set({ goal: +e.target.value })} /></div>
        <div><Label className="text-xs">Leeway (min)</Label><Input type="number" min={0} max={90} value={cfg.tol} onChange={(e) => e.target.value !== "" && set({ tol: Math.max(0, +e.target.value) })} /></div>
      </CardContent></Card>);
}

/* ---------- phone-free workouts ---------- */
function FlowRow({ f }: { f: Flow }) {
  return (
    <div className="flex items-center gap-3 border-b py-2.5 text-sm last:border-0">
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", f.free ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-destructive/10 text-destructive")}>{f.free ? <PhoneOff className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}</span>
      <div className="min-w-0 flex-1"><div className="truncate font-medium">{f.name}{f.live && <span className="ml-2 text-xs font-normal text-brand">now</span>}</div>
        <div className="text-xs text-muted-foreground">{fmtDay(fmtLocalDay(f.start))} · {clockOf(f.start)}–{clockOf(f.end)} · {hm((f.end - f.start) / 60e3)}</div></div>
      <div className="text-right"><div className={cn("font-semibold num", !f.free && "text-destructive")}>{f.free ? "Phone-free" : `${f.checks} ${f.checks === 1 ? "check" : "checks"} · ${hm(f.screenMin)}`}</div>
        {!f.free && <div className="max-w-[160px] truncate text-xs text-muted-foreground">{f.apps.join(", ")}</div>}</div>
    </div>);
}
const fmtLocalDay = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

export function FlowCard({ compact }: { compact?: boolean }) {
  useStore();
  const fs = flows(S), tracking = phoneTracking(S);
  const done = fs.filter((f) => !f.live), live = fs.find((f) => f.live);
  const month = done.filter((f) => f.start > Date.now() - 30 * 864e5);
  const streak = freeStreak(fs);
  const pct = month.length ? Math.round(month.reduce((a, f) => a + f.pct, 0) / month.length) : 0;
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><PhoneOff className="h-4 w-4 text-fit" />Phone-free workouts</CardTitle>
      <CardDescription>{tracking ? `Distracting apps opened during a workout count as a check. Last phone signal ${S.hlog.evAt ? fmtDT(S.hlog.evAt) : "—"}.` : "Phone tracking isn't set up yet, so every workout looks phone-free. Set up the app-open Shortcut below."}</CardDescription></CardHeader>
      <CardContent>
        {live && <div className={cn("mb-3 rounded-lg border px-3 py-2.5 text-sm", live.free ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/10")}>
          <b>{live.free ? "In flow." : `Phone picked up ${live.checks}×.`}</b> {live.free ? `No distracting apps for ${hm((live.end - live.start) / 60e3)} of this workout. Keep it down.` : `${hm(live.screenMin)} in ${live.apps.join(", ")}. Put it away until the last set.`}</div>}
        <div className="mb-3 grid grid-cols-3 gap-2">
          <div><div className="text-xs text-muted-foreground">Phone-free streak</div><div className="text-2xl font-bold num">{streak}</div></div>
          <div><div className="text-xs text-muted-foreground">Off-screen, 30 days</div><div className="text-2xl font-bold num">{month.length ? pct + "%" : "—"}</div></div>
          <div><div className="text-xs text-muted-foreground">Workouts, 30 days</div><div className="text-2xl font-bold num">{month.length}</div></div>
        </div>
        {done.length ? <div>{done.slice(0, compact ? 3 : 12).map((f) => <FlowRow key={f.id} f={f} />)}</div> : <Empty>No workouts yet. Start one in Fitness, or turn on your Fitness Focus on the iPhone.</Empty>}
      </CardContent></Card>);
}

/** Shown on the live workout: are you still off the phone? Only when app tracking is set up. */
export function FlowBanner() {
  useStore();
  if (!phoneTracking(S)) return null;
  const live = flows(S).find((f) => f.live); if (!live) return null;
  return <div className={cn("rounded-lg border px-3 py-2 text-sm", live.free ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/10")}>
    <PhoneOff className="mr-1.5 inline h-4 w-4 align-[-3px]" />{live.free ? "Phone-free so far. Lock the screen between sets." : `${live.checks} phone ${live.checks === 1 ? "check" : "checks"} this workout (${live.apps.join(", ")}). Lock it and go again.`}</div>;
}

/* ---------- setup ---------- */
export function HealthSetup() {
  useStore();
  const copy = (t: string, what: string) => { navigator.clipboard?.writeText(t).then(() => toast(`${what} copied.`), () => toast("Couldn't copy. Long-press to copy instead.")); };
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><BedDouble className="h-4 w-4 text-fit" />Connect your iPhone</CardTitle>
      <CardDescription>A web app can't read Apple Health or Screen Time directly, and Apple gives Screen Time no export at all. So three iPhone Shortcuts send the data to your Sheet instead. About 10 minutes, once.</CardDescription></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li><b>Update the Sheet script</b> with the new <code>Code.gs</code> and deploy a new version (same URL).</li>
          <li><b>Morning sleep:</b> a daily 9:00 AM automation reads last night's sleep from Health and posts it.</li>
          <li><b>App opens:</b> an automation for your distracting apps (Instagram, YouTube, WhatsApp…) posts each open and close.</li>
          <li><b>Workout Focus:</b> an automation posts when your Fitness Focus turns on and off, so workouts you don't log here still count.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="brand" asChild><a href={GUIDE} target="_blank" rel="noreferrer"><ExternalLink />Step-by-step guide</a></Button>
          {CFG ? <><Button size="sm" variant="outline" onClick={() => copy(CFG!.url, "Web app URL")}><Copy />Copy URL</Button><Button size="sm" variant="outline" onClick={() => copy(CFG!.token, "Token")}><Copy />Copy token</Button></>
            : <span className="self-center text-xs text-muted-foreground">Connect the Sheet in Review first. The Shortcuts use the same URL and token.</span>}
        </div>
        <p className="text-xs text-muted-foreground">What this can't see: phone unlocks, notifications you only glance at, and apps you didn't add to the automation. It counts app opens and time in those apps, not Screen Time's full total.</p>
        <div className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Received so far: {S.hlog.sleep?.length || 0} sleep samples{S.hlog.sleepAt ? ` (last ${fmtDT(S.hlog.sleepAt)})` : ""}, {S.hlog.ev?.length || 0} phone events{S.hlog.evAt ? ` (last ${fmtDT(S.hlog.evAt)})` : ""}.</div>
      </CardContent></Card>);
}

export function SleepTab() {
  return <div className="space-y-4"><SleepCard /><FlowCard /><HealthSetup /></div>;
}
