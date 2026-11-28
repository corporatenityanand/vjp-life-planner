// Workouts: build workout and stretching routines (with the 3D muscle map), log a live workout, the exercise library,
// progress and history. Body data (weight, sleep, scale, Apple Health) stays on the Fitness page.
import * as React from "react";
import { S, useStore } from "@/lib/store";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHead } from "@/components/bits";
import { ExDetailHost, LibraryTab } from "./ExLibrary";
import { ActiveWorkout, HistoryTab, ProgressTab, RestBar, WorkoutHome, startWorkout } from "./Fitness";
import { RoutinesTab } from "./Routines";
import { BookOpen } from "lucide-react";

const TABS = ["routines", "log", "library", "progress", "history"];
export function Workouts() {
  useStore();
  const active = S.gym.active;
  const [tab, setTab0] = React.useState(() => { if (S.gym.active) return "log"; try { const t = localStorage.getItem("lp2-wotab") || ""; return TABS.includes(t) ? t : "routines"; } catch { return "routines"; } });
  const setTab = (v: string) => { setTab0(v); try { localStorage.setItem("lp2-wotab", v); } catch {} };
  React.useEffect(() => {
    const toLog = () => setTab("log"), toR = () => setTab("routines");
    window.addEventListener("lp-fittab", toLog); window.addEventListener("lp-wotab-routines", toR);
    return () => { window.removeEventListener("lp-fittab", toLog); window.removeEventListener("lp-wotab-routines", toR); };
  }, []);
  const t = "px-0 text-[12.5px] sm:px-3 sm:text-sm";
  return (
    <div>
      <PageHead title="Workouts" sub="Build workout and stretching routines, see what they work, then log every set." />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-1 grid w-full grid-cols-5 sm:inline-flex sm:w-auto">
          <TabsTrigger className={t} value="routines">Routines</TabsTrigger>
          <TabsTrigger className={t} value="log">{active ? <span className="h-2 w-2 animate-pulse rounded-full bg-brand" /> : null}Log</TabsTrigger>
          <TabsTrigger className={t} value="library"><BookOpen className="hidden h-3.5 w-3.5 sm:block" />Library</TabsTrigger>
          <TabsTrigger className={t} value="progress">Progress</TabsTrigger>
          <TabsTrigger className={t} value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="routines"><RoutinesTab onStartWorkout={(r) => { startWorkout(r); setTab("log"); }} /></TabsContent>
        <TabsContent value="log">{active ? <ActiveWorkout w={active} /> : <WorkoutHome compact />}</TabsContent>
        <TabsContent value="library"><LibraryTab /></TabsContent>
        <TabsContent value="progress"><ProgressTab /></TabsContent>
        <TabsContent value="history"><HistoryTab /></TabsContent>
      </Tabs>
      <RestBar />
      <ExDetailHost />
    </div>);
}
