/* Fitness = the hub for measured body data: Overview, Body (composition), Heart, Activity. Sleep lives in Health.tsx.
   Data: lib/body.ts. Workout creation and logging live in the Workouts page. */
import * as React from "react";
import { cn } from "@/lib/utils";
import { CFG, S, refresh, toast, update, useStore } from "@/lib/store";
import { DEVICES, Group, Latest, MET, METRICS, Metric, Point, Reading, fmtV, isToday, latest, series, sources, unknownSlugs } from "@/lib/body";
import { addDays, fmtDay, fmtDT, todayStr, uid, weekStart, daysBetween } from "@/lib/date";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty } from "@/components/bits";
import { SleepCard } from "./Health";
import { Activity, Copy, ExternalLink, Footprints, HeartPulse, RefreshCw, Scale, Trash2, Watch } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, ReferenceLine, Cell, Area, ComposedChart } from "recharts";

const GUIDE = "https://github.com/corporatenityanand/vjp-life-planner/blob/main/HEALTH-SETUP.md#4-body-data-heart-activity-and-the-scale";
const tip = { background: "hsl(var(--popover))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 };
const ax = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };
const short = (d: string) => { const [, m, day] = d.split("-"); return `${+day}/${+m}`; };
const tickF = (m?: Metric) => (v: number) => (m && m.dp === 0 ? String(Math.round(v)) : (Math.round(v * 10) / 10).toString());
const unitOf = (m: Metric) => (m.unit ? (m.unit === "%" ? "%" : " " + m.unit) : "");
const when = (d: string) => (d === todayStr() ? "today" : d === addDays(todayStr(), -1) ? "yesterday" : fmtDay(d));

/* ---------- shared bits ---------- */
const MetricCtx = React.createContext<(k: string) => void>(() => {});
function Delta({ l }: { l: Latest }) {
  if (l.m.agg === "sum") { const w = l.series.filter((p) => p.d < todayStr() && p.d >= addDays(todayStr(), -30)); return w.length ? <span className="text-xs text-muted-foreground num">avg {fmtV(l.m, w.reduce((n, p) => n + p.v, 0) / w.length)}/day</span> : null; }
  if (l.delta == null || !l.prev || Math.abs(l.delta) < Math.pow(10, -l.m.dp) / 2) return null;
  const up = l.delta > 0, good = l.m.good ? (up ? l.m.good > 0 : l.m.good < 0) : null;
  return <span className={cn("text-xs num", good == null ? "text-muted-foreground" : good ? "text-emerald-600 dark:text-emerald-400" : "text-destructive")}>{up ? "▲" : "▼"} {fmtV(l.m, Math.abs(l.delta))}{l.m.unit === "%" ? " pts" : ""} <span className="text-muted-foreground">since {short(l.prev.d)}</span></span>;
}
function Spark({ s, m }: { s: Point[]; m: Metric }) {
  const d = s.slice(-30); if (d.length < 2) return <div className="h-8" />;
  return <div className="h-8"><ResponsiveContainer width="100%" height="100%">{m.agg === "sum"
    ? <BarChart data={d} margin={{ top: 2, bottom: 0, left: 0, right: 0 }}><Bar isAnimationActive={false} dataKey="v" fill="hsl(var(--fit))" radius={[2, 2, 0, 0]} /></BarChart>
    : <LineChart data={d} margin={{ top: 4, bottom: 4, left: 2, right: 2 }}><YAxis hide domain={["dataMin", "dataMax"]} /><Line isAnimationActive={false} dataKey="v" stroke="hsl(var(--fit))" strokeWidth={2} dot={false} /></LineChart>}
  </ResponsiveContainer></div>;
}
/** One number with its trend. Tap for the full chart. */
export function MetricTile({ k, className }: { k: string; className?: string }) {
  const open = React.useContext(MetricCtx); const m = MET[k]; const l = latest(S, k);
  return (
    <button onClick={() => open(k)} className={cn("min-w-0 rounded-xl border bg-card p-3 text-left transition hover:border-fit/50 hover:bg-accent/40", !l && "opacity-60", className)}>
      <div className="truncate text-xs font-medium text-muted-foreground">{m.short || m.label}</div>
      {l ? <>
        <div className="mt-0.5 text-2xl font-bold tracking-tight num">{fmtV(m, l.p.v)}<span className="text-sm font-normal text-muted-foreground">{unitOf(m)}</span></div>
        <div className="flex min-h-[16px] flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">{(!isToday(l.p.d) || l.m.agg === "sum") && <span>{when(l.p.d)}</span>}<Delta l={l} /></div>
        <Spark s={l.series} m={m} />
      </> : <div className="mt-1 text-sm text-muted-foreground">No data yet</div>}
    </button>);
}
function MetricDialog({ k, onClose }: { k: string | null; onClose: () => void }) {
  useStore(); const [range, setRange] = React.useState(90);
  const m = k ? MET[k] : null; const s = k ? series(S, k) : [];
  const from = addDays(todayStr(), -range + 1); const d = s.filter((p) => p.d >= from).map((p) => ({ ...p, band: p.min != null && p.max != null && p.max > p.min ? [p.min, p.max] : undefined }));
  const target = k === "weight" ? +S.goals.fitness.targetKg : k === "lean" ? +S.goals.fitness.targetLean : k === "steps" ? stepGoal() : null;
  const avg = d.length ? d.reduce((n, p) => n + p.v, 0) / d.length : 0;
  const srcs = [...new Set(d.flatMap((p) => p.src))];
  return (
    <Dialog open={!!k} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">{m && <>
        <DialogHeader><DialogTitle>{m.label}</DialogTitle><DialogDescription>{m.hint || (srcs.length ? `From ${srcs.join(", ")}.` : "No readings in this range.")}</DialogDescription></DialogHeader>
        <div className="flex flex-wrap items-center gap-2">{[30, 90, 365].map((r) => <Button key={r} size="sm" variant={range === r ? "brand" : "outline"} onClick={() => setRange(r)}>{r === 365 ? "1 year" : `${r} days`}</Button>)}
          {d.length > 0 && <span className="ml-auto text-sm text-muted-foreground">{m.agg === "sum" ? "Daily average" : "Average"} <b className="text-foreground num">{fmtV(m, avg)}{unitOf(m)}</b></span>}</div>
        {d.length ? <div className="h-[260px]"><ResponsiveContainer width="100%" height="100%">{m.agg === "sum"
          ? <BarChart data={d} margin={{ left: 0, right: 8, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="d" tick={ax} tickFormatter={short} /><YAxis width={44} tick={ax} /><Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={tip} labelFormatter={fmtDay} formatter={(v: any) => [fmtV(m, v) + unitOf(m), m.short || m.label]} />
              {target ? <ReferenceLine y={target} stroke="hsl(var(--fin))" strokeDasharray="4 4" /> : null}<Bar isAnimationActive={false} dataKey="v" radius={[3, 3, 0, 0]}>{d.map((p, i) => <Cell key={i} fill={target && p.v >= target ? "rgb(16 185 129)" : "hsl(var(--fit))"} />)}</Bar></BarChart>
          : <ComposedChart data={d} margin={{ left: 0, right: 8, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="d" tick={ax} tickFormatter={short} /><YAxis width={44} tick={ax} domain={["auto", "auto"]} tickFormatter={tickF(m)} /><Tooltip contentStyle={tip} labelFormatter={fmtDay} formatter={(v: any, n: any) => [Array.isArray(v) ? `${fmtV(m, v[0])}–${fmtV(m, v[1])}${unitOf(m)}` : fmtV(m, v) + unitOf(m), n === "band" ? "low–high" : m.short || m.label]} />
              {target ? <ReferenceLine y={target} stroke="hsl(var(--fin))" strokeDasharray="4 4" /> : null}
              {k === "hr" && <Area isAnimationActive={false} dataKey="band" stroke="none" fill="hsl(var(--fit))" fillOpacity={0.15} />}
              <Line isAnimationActive={false} dataKey="v" stroke="hsl(var(--fit))" strokeWidth={2.5} dot={d.length < 40 ? { r: 3 } : false} connectNulls /></ComposedChart>}
        </ResponsiveContainer></div> : <Empty>{m.manual && !m.hk ? "Type a reading in Fitness › Body after you step on the scale." : "Nothing has arrived for this yet. Check that the Body data Shortcut includes it."}</Empty>}
        {d.length > 0 && <div className="max-h-40 overflow-auto rounded-md border text-sm">{[...d].reverse().slice(0, 30).map((p) => <div key={p.d} className="flex gap-3 border-b px-3 py-1.5 last:border-0"><span className="w-28 text-muted-foreground">{fmtDay(p.d)}</span><b className="num">{fmtV(m, p.v)}{unitOf(m)}</b>{k === "hr" && p.min != null && <span className="text-xs text-muted-foreground num">{fmtV(m, p.min)}–{fmtV(m, p.max!)}</span>}<span className="ml-auto truncate text-xs text-muted-foreground">{p.src.join(", ")}</span></div>)}</div>}
      </>}</DialogContent>
    </Dialog>);
}
/** Wraps the Fitness tabs so any tile can open its chart. */
export function MetricHost({ children }: { children: React.ReactNode }) {
  const [k, setK] = React.useState<string | null>(null);
  return <MetricCtx.Provider value={setK}>{children}<MetricDialog k={k} onClose={() => setK(null)} /></MetricCtx.Provider>;
}
const stepGoal = () => +S.goals.fitness.steps || 10000;
const Grid = ({ keys, className }: { keys: string[]; className?: string }) => <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4", className)}>{keys.map((k) => <MetricTile key={k} k={k} />)}</div>;
const keysOf = (g: Group, all = false) => METRICS.filter((m) => m.group === g && (all || series(S, m.key).length)).map((m) => m.key);
const has = (k: string) => series(S, k).length > 0;

/* ---------- Overview ---------- */
export function OverviewTab() {
  useStore();
  const body = ["weight", "fat", "lean", "muscle"].filter((k, i) => i < 2 || has(k));
  const heart = ["rhr", "hrv", ...["vo2", "spo2"].filter(has)];
  const act = ["steps", "active", ...["exmin", "dist"].filter(has)];
  const sec = (title: string, icon: React.ReactNode, keys: string[]) => (
    <div><div className="mb-2 flex items-center gap-2 text-sm font-semibold">{icon}{title}</div><Grid keys={keys} /></div>);
  return (
    <div className="space-y-5">
      {/* Phone: sleep leads, with its 7-day numbers and 14-day wake-time and hours-asleep charts. Desktop keeps the compact card in the grid. */}
      <div className="lg:hidden"><SleepCard targets={false} /></div>
      <TodayStrip />
      <div className="grid gap-5 xl:grid-cols-2 [&>*]:min-w-0">
        {sec("Body", <Scale className="h-4 w-4 text-fit" />, body)}
        {sec("Heart", <HeartPulse className="h-4 w-4 text-fit" />, heart)}
        {sec("Activity", <Footprints className="h-4 w-4 text-fit" />, act)}
        <div className="hidden lg:block"><div className="mb-2 h-5" /><SleepCard compact /></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0"><DevicesCard /><MetricsSetup /></div>
    </div>);
}
/** Today's steps toward the goal, plus the morning numbers that tell you how recovered you are. */
function TodayStrip() {
  const steps = series(S, "steps").find((p) => isToday(p.d))?.v || 0, g = stepGoal();
  const rhr = latest(S, "rhr"), hrv = latest(S, "hrv");
  const base = (s: Point[], d: string) => { const w = s.filter((p) => p.d < d && p.d >= addDays(d, -30)); return w.length >= 5 ? w.reduce((n, p) => n + p.v, 0) / w.length : null; };
  const hb = hrv ? base(hrv.series, hrv.p.d) : null, rb = rhr ? base(rhr.series, rhr.p.d) : null;
  const rec = hrv && hb && rhr && rb ? (hrv.p.v >= hb * 0.95 && rhr.p.v <= rb + 2 ? "good" : hrv.p.v < hb * 0.85 || rhr.p.v > rb + 5 ? "low" : "ok") : null;
  return (
    <Card><CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <div className="min-w-[200px] flex-1"><div className="flex items-baseline gap-2"><Footprints className="h-4 w-4 self-center text-fit" /><span className="text-2xl font-bold num">{Math.round(steps).toLocaleString("en-IN")}</span><span className="text-sm text-muted-foreground">/ {g.toLocaleString("en-IN")} steps today</span></div>
        <Progress value={Math.min(100, (steps / g) * 100)} className="mt-2 h-2" indicatorClassName={steps >= g ? "bg-emerald-500" : "bg-fit"} /></div>
      {rec && <div className={cn("rounded-lg px-3 py-2 text-sm", rec === "good" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : rec === "low" ? "bg-destructive/10 text-destructive" : "bg-muted")}>
        <b>{rec === "good" ? "Recovered" : rec === "low" ? "Under-recovered" : "Normal"}</b> · HRV {fmtV(hrv!.m, hrv!.p.v)} ms vs {Math.round(hb!)} usual, resting HR {Math.round(rhr!.p.v)} vs {Math.round(rb!)}
        <div className="text-xs opacity-80">{rec === "good" ? "Good day to push hard." : rec === "low" ? "Go lighter today: mobility, a walk, an early night." : "Train as planned."}</div></div>}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">Last health data {S.hlog.qAt ? fmtDT(S.hlog.qAt) : "never"}<Button size="sm" variant="ghost" onClick={() => refresh(true)}><RefreshCw />Refresh</Button></div>
    </CardContent></Card>);
}
function DevicesCard() {
  useStore(); const src = sources(S); const today = todayStr();
  const sleepSrc = S.hlog.sleep?.length ? S.hlog.sleepAt?.slice(0, 10) : undefined;
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Watch className="h-4 w-4 text-fit" />Devices</CardTitle>
      <CardDescription>Everything reaches the planner through Apple Health. The source names below are what Apple Health reports.</CardDescription></CardHeader>
      <CardContent className="space-y-1 text-sm">
        {DEVICES.map((dv) => { const hit = src.find((s) => dv.match.test(s.name)); const last = hit?.last || (dv.id === "ultrahuman" ? sleepSrc : undefined); const age = last ? daysBetween(last, today) : null; return (
          <div key={dv.id} className="flex items-center gap-3 border-b py-2 last:border-0">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", age == null ? "bg-muted-foreground/30" : age <= 1 ? "bg-emerald-500" : age <= 7 ? "bg-amber-500" : "bg-destructive")} />
            <div className="min-w-0 flex-1"><div className="font-medium">{dv.name}{dv.planned && !hit && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">planned</span>}</div><div className="truncate text-xs text-muted-foreground">{dv.sends}</div></div>
            <span className="shrink-0 text-xs text-muted-foreground">{last ? `last ${when(last)}` : dv.planned ? "not yet" : "nothing yet"}</span>
          </div>); })}
        {src.filter((s) => !DEVICES.some((d) => d.match.test(s.name))).map((s) => <div key={s.name} className="flex items-center gap-3 border-b py-2 text-xs text-muted-foreground last:border-0"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/40" /><span className="flex-1 truncate">{s.name}: {[...s.metrics].map((k) => MET[k]?.short || MET[k]?.label || S.hlog.qn?.[k] || k).join(", ")}</span><span>last {when(s.last)}</span></div>)}
      </CardContent></Card>);
}
function MetricsSetup() {
  useStore();
  const copy = (t: string, what: string) => { navigator.clipboard?.writeText(t).then(() => toast(`${what} copied.`), () => toast("Couldn't copy. Long-press to copy instead.")); };
  const n = Object.values(S.hlog.q || {}).reduce((x, m) => x + Object.keys(m).length, 0); const other = unknownSlugs(S);
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Activity className="h-4 w-4 text-fit" />Connect Apple Health</CardTitle>
      <CardDescription>One iPhone Shortcut reads heart, activity and body numbers from Apple Health and posts them to your Sheet. It runs after your ring and scale sync. About 10 minutes, once.</CardDescription></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Update the Sheet script and deploy a new version.</li>
          <li>In FitDays, turn on Apple Health. In Ultrahuman, allow heart rate, HRV and steps too.</li>
          <li>Build the <b>Planner: body data</b> Shortcut and add it to your morning automation.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="brand" asChild><a href={GUIDE} target="_blank" rel="noreferrer"><ExternalLink />Step-by-step guide</a></Button>
          {CFG ? <><Button size="sm" variant="outline" onClick={() => copy(CFG!.url, "Web app URL")}><Copy />Copy URL</Button><Button size="sm" variant="outline" onClick={() => copy(CFG!.token, "Token")}><Copy />Copy token</Button></>
            : <span className="self-center text-xs text-muted-foreground">Connect the Sheet in Review first.</span>}
        </div>
        <div className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Received so far: {n} metric-days across {Object.keys(S.hlog.q || {}).length} kinds of data{S.hlog.qAt ? `, last ${fmtDT(S.hlog.qAt)}` : ""}.{other.length ? ` Also received, not shown yet: ${other.map((s) => S.hlog.qn?.[s] || s).join(", ")}.` : ""}</div>
      </CardContent></Card>);
}

/* ---------- Body composition ---------- */
const SCALE_FIELDS: [string, string, string][] = [["kg", "Weight", "kg"], ["bmi", "BMI", ""], ["fat", "Body fat", "%"], ["muscle", "Muscle mass", "kg"], ["skm", "Skeletal muscle", "%"], ["bone", "Bone mass", "kg"], ["water", "Body water", "%"], ["visceral", "Visceral fat", ""], ["subfat", "Subcutaneous fat", "%"], ["protein", "Protein", "%"], ["bmr", "BMR", "kcal"], ["age", "Metabolic age", "yr"], ["lean", "Lean mass", "%"]];
export function BodyCompTab() {
  useStore(); const F = S.goals.fitness;
  const w = series(S, "weight").filter((p) => p.d >= addDays(todayStr(), -180));
  const lw = w[w.length - 1], lean = latest(S, "lean");
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card><CardHeader className="pb-2"><CardTitle className="text-base">Weight</CardTitle><CardDescription>Target {F.targetKg} kg at {F.targetLean}% lean mass. Last 6 months.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-6"><div><div className="text-xs text-muted-foreground">Weight</div><div className="text-3xl font-bold num">{lw ? lw.v.toFixed(1) : "–"}<span className="text-sm font-normal text-muted-foreground"> / {F.targetKg} kg</span></div>{lw && <div className="text-xs text-muted-foreground">{when(lw.d)}{lw.v > F.targetKg ? ` · ${(lw.v - F.targetKg).toFixed(1)} kg to go` : " · at target"}</div>}</div>
              <div><div className="text-xs text-muted-foreground">Lean mass</div><div className="text-3xl font-bold num">{lean ? lean.p.v.toFixed(1) + "%" : "–"}<span className="text-sm font-normal text-muted-foreground"> / {F.targetLean}%</span></div></div></div>
            {w.length > 1 ? <div className="h-[200px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={w} margin={{ left: 0, right: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="d" tick={ax} tickFormatter={short} /><YAxis width={36} domain={["auto", "auto"]} tick={ax} tickFormatter={tickF(MET.weight)} /><ReferenceLine y={+F.targetKg} stroke="hsl(var(--fin))" strokeDasharray="4 4" /><Tooltip contentStyle={tip} labelFormatter={fmtDay} formatter={(v: any) => [(+v).toFixed(1) + " kg", "Weight"]} /><Line isAnimationActive={false} dataKey="v" stroke="hsl(var(--fit))" strokeWidth={2.5} dot={w.length < 40 ? { r: 3 } : false} /></LineChart></ResponsiveContainer></div>
              : <Empty>Weigh in on the FitDays scale (with Apple Health turned on) or type a reading below to see the trend.</Empty>}
            <details><summary className="cursor-pointer text-xs text-muted-foreground">Targets</summary><div className="mt-2 flex flex-wrap gap-3 text-xs">
              <label className="flex items-center gap-1.5">Weight (kg)<Input type="number" step="0.5" className="h-8 w-20" defaultValue={F.targetKg} onBlur={(e) => +e.target.value && update((S) => (S.goals.fitness.targetKg = +e.target.value))} /></label>
              <label className="flex items-center gap-1.5">Lean mass (%)<Input type="number" step="0.5" className="h-8 w-20" defaultValue={F.targetLean} onBlur={(e) => +e.target.value && update((S) => (S.goals.fitness.targetLean = +e.target.value))} /></label></div></details>
          </CardContent></Card>
        <ScaleLog />
      </div>
      <Grid keys={keysOf("body", true)} />
    </div>);
}
/** For the FitDays numbers Apple Health can't hold (muscle, bone, water, visceral fat…). Weight, BMI and fat usually arrive by themselves. */
function ScaleLog() {
  useStore();
  const blankF = () => Object.fromEntries(SCALE_FIELDS.map(([k]) => [k, ""])) as Record<string, string>;
  const [d, setD] = React.useState(todayStr()); const [f, setF] = React.useState(blankF);
  const rows = [...((S.fitlog.body || []) as Reading[])].sort((a, b) => b.date.localeCompare(a.date));
  const fromHealth = (k: string) => { const m = METRICS.find((x) => x.manual === k); return m?.hk ? series(S, m.key).find((p) => p.d === d && !p.src.includes("Typed in")) : undefined; };
  const save = (e: React.FormEvent) => {
    e.preventDefault(); const vals = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && isFinite(+v)).map(([k, v]) => [k, +v]));
    if (!Object.keys(vals).length) return toast("Enter at least one number from the scale.");
    update((S) => { const old = S.fitlog.body.find((b: Reading) => b.date === d); if (old) Object.assign(old, vals); else S.fitlog.body.push({ id: uid(), date: d || todayStr(), ...vals }); });
    setF(blankF()); toast("Reading saved.");
  };
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Scale className="h-4 w-4 text-fit" />Scale reading</CardTitle>
      <CardDescription>Weight, BMI and body fat come in from FitDays through Apple Health. Copy the rest from the FitDays result screen. Leave a box empty to skip it.</CardDescription></CardHeader>
      <CardContent><form onSubmit={save} className="space-y-3">
        <Input type="date" value={d} onChange={(e) => setD(e.target.value)} className="w-auto" />
        <div className="grid grid-cols-3 gap-2">{SCALE_FIELDS.map(([k, lab, u]) => { const h = fromHealth(k); return (
          <label key={k} className="min-w-0 text-[11px] text-muted-foreground"><span className="block truncate">{lab}{u && ` (${u})`}</span>
            <Input inputMode="decimal" type="number" step="0.1" className="h-8" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} placeholder={h ? `${h.v.toFixed(1)} ✓` : ""} /></label>); })}</div>
        <Button type="submit" variant="brand" size="sm">Save reading</Button>
      </form>
        {rows.length > 0 && <div className="mt-3 max-h-40 overflow-auto rounded-md border text-xs">{rows.slice(0, 20).map((r) => (
          <div key={r.id} className="flex items-center gap-2 border-b px-2.5 py-1.5 last:border-0"><span className="w-24 shrink-0 text-muted-foreground">{fmtDay(r.date)}</span>
            <span className="min-w-0 flex-1 truncate num">{SCALE_FIELDS.filter(([k]) => r[k] != null && r[k] !== "").map(([k, lab, u]) => `${lab} ${r[k]}${u === "%" ? "%" : u ? " " + u : ""}`).join(" · ")}</span>
            <button className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive" title="Delete this reading" onClick={() => update((S) => { S.fitlog.body = S.fitlog.body.filter((b: Reading) => b.id !== r.id); })}><Trash2 className="h-3.5 w-3.5" /></button></div>))}</div>}
      </CardContent></Card>);
}

/* ---------- Heart ---------- */
function TrendCard({ k, days = 60, note }: { k: string; days?: number; note?: string }) {
  const open = React.useContext(MetricCtx); const m = MET[k]; const s = series(S, k).filter((p) => p.d >= addDays(todayStr(), -days + 1));
  if (!s.length) return null;
  return (
    <Card className="cursor-pointer transition hover:border-fit/50" onClick={() => open(k)}><CardHeader className="pb-1"><CardTitle className="text-base">{m.label}</CardTitle><CardDescription>{note || `Last ${days} days. Tap for more.`}</CardDescription></CardHeader>
      <CardContent className="h-[180px] pl-0"><ResponsiveContainer width="100%" height="100%">{m.agg === "sum"
        ? <BarChart data={s} margin={{ left: 0, right: 12, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="d" tick={ax} tickFormatter={short} /><YAxis width={44} tick={ax} /><Tooltip cursor={{ fill: "hsl(var(--muted))" }} contentStyle={tip} labelFormatter={fmtDay} formatter={(v: any) => [fmtV(m, v) + unitOf(m), m.short || m.label]} />{k === "steps" && <ReferenceLine y={stepGoal()} stroke="hsl(var(--fin))" strokeDasharray="4 4" />}<Bar isAnimationActive={false} dataKey="v" radius={[3, 3, 0, 0]}>{s.map((p, i) => <Cell key={i} fill={k === "steps" && p.v >= stepGoal() ? "rgb(16 185 129)" : "hsl(var(--fit))"} />)}</Bar></BarChart>
        : <LineChart data={s} margin={{ left: 0, right: 12, top: 8 }}><CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" /><XAxis dataKey="d" tick={ax} tickFormatter={short} /><YAxis width={44} tick={ax} domain={["auto", "auto"]} tickFormatter={tickF(m)} /><Tooltip contentStyle={tip} labelFormatter={fmtDay} formatter={(v: any) => [fmtV(m, v) + unitOf(m), m.short || m.label]} /><Line isAnimationActive={false} dataKey="v" stroke="hsl(var(--fit))" strokeWidth={2.5} dot={s.length < 40 ? { r: 3 } : false} /></LineChart>}
      </ResponsiveContainer></CardContent></Card>);
}
export function HeartTab() {
  useStore(); const keys = keysOf("heart");
  if (!keys.length) return <div className="space-y-4"><Empty>No heart data yet. Your Ultrahuman ring writes resting heart rate and HRV to Apple Health; the Body data Shortcut brings them here.</Empty><Grid keys={keysOf("heart", true)} /><MetricsSetup /></div>;
  return (
    <div className="space-y-4">
      <Grid keys={keys} />
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendCard k="rhr" note="Lower is fitter. A jump of 5+ bpm over your usual often means poor sleep, illness or overtraining." />
        <TrendCard k="hrv" note="Higher is better recovered. Compare with your own usual, not other people's." />
        <TrendCard k="hr" note="Daily average. Tap for the daily low–high range." />
        <TrendCard k="vo2" days={365} note="Cardio fitness over the last year." />
      </div>
    </div>);
}

/* ---------- Activity ---------- */
export function ActivityTab() {
  useStore(); const keys = keysOf("activity");
  return (
    <div className="space-y-4">
      {keys.length ? <Grid keys={keys} /> : <Empty>No activity data yet. Steps and active energy come from your iPhone and ring through the Body data Shortcut.</Empty>}
      <div className="grid gap-4 lg:grid-cols-2">
        <TrendCard k="steps" days={30} note={`Last 30 days. Green days hit ${stepGoal().toLocaleString("en-IN")} steps.`} />
        <TrendCard k="active" days={30} />
      </div>
      <SessionsCard />
    </div>);
}
const FIT_TYPES: [string, string][] = [["strength", "Strength"], ["cardio", "Cardio"], ["mobility", "Mobility"], ["swim", "Swim"], ["surf", "Surf"], ["mma", "MMA"]];
/** Sessions per week by type, and skills to learn. (Moved here from the old Body tab.) */
function SessionsCard() {
  const F = S.goals.fitness;
  const ws = weekStart(todayStr()), we = addDays(ws, 6);
  const sess = S.fitlog.sessions.filter((s: any) => s.date >= ws && s.date <= we);
  const gymN = S.workouts.filter((x) => x.end && x.start.slice(0, 10) >= ws && x.start.slice(0, 10) <= we).length;
  return (
    <Card><CardHeader className="pb-2"><CardTitle className="text-base">This week's sessions</CardTitle><CardDescription>Gym workouts count as strength automatically. Tap + to log the rest.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{FIT_TYPES.map(([k, lab]) => { const n = sess.filter((s: any) => s.type === k).length + (k === "strength" ? gymN : 0), tg = +F.weekly[k] || 0; return (
          <div key={k} className={cn("rounded-lg border p-2.5", tg && n >= tg && "border-transparent bg-emerald-600/15")}><div className="flex items-center text-xs">{lab}<button className="ml-auto rounded px-1.5 text-base leading-none hover:bg-accent" onClick={() => update((S) => S.fitlog.sessions.push({ id: uid(), date: todayStr(), type: k }))} title={`Log a ${lab} session`}>+</button></div><div className="font-mono text-lg font-bold num">{n}<span className="text-muted-foreground">/{tg}</span></div></div>); })}</div>
        <details><summary className="cursor-pointer text-sm text-muted-foreground">Weekly targets</summary><div className="mt-2 flex flex-wrap gap-2">{FIT_TYPES.map(([k, lab]) => <label key={k} className="flex items-center gap-1.5 text-xs">{lab}<Input type="number" min={0} className="h-8 w-14" defaultValue={+F.weekly[k] || 0} onBlur={(e) => update((S) => (S.goals.fitness.weekly[k] = +e.target.value || 0))} /></label>)}
          <label className="flex items-center gap-1.5 text-xs">Steps a day<Input type="number" min={0} step={500} className="h-8 w-20" defaultValue={stepGoal()} onBlur={(e) => update((S) => (S.goals.fitness.steps = +e.target.value || 10000))} /></label></div></details>
        {(F.skills || []).length > 0 && <div><div className="mb-2 text-sm font-semibold">Skills to learn</div>
          {(F.skills || []).map((sk: any, i: number) => { const done = (sk.steps || []).filter((x: any) => x.d).length, all = (sk.steps || []).length; return (
            <details key={i} className="border-t py-2"><summary className="flex cursor-pointer items-center gap-2 text-sm"><b>{sk.name}</b><span className="text-xs text-muted-foreground num">{done}/{all}</span><Progress value={all ? (done / all) * 100 : 0} className="ml-auto h-1.5 w-24" indicatorClassName="bg-fit" /></summary>
              <div className="mt-2 space-y-1.5">{(sk.steps || []).map((st: any, j: number) => <label key={j} className="flex items-center gap-2 text-sm"><Checkbox checked={!!st.d} onCheckedChange={(v) => update(() => (st.d = !!v))} /><span className={cn(st.d && "text-muted-foreground line-through")}>{st.t}</span></label>)}</div></details>); })}</div>}
      </CardContent></Card>);
}
