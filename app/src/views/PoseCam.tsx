// On-device pose check for the guided session: is he on the mat (in frame), and how many reps has he done.
// MediaPipe Pose Landmarker (lite, Apache-2.0) runs in the browser from files in public/mediapipe/ (see NOTICE.md there).
// Video frames never leave the phone and nothing is stored.
import * as React from "react";
import { FilesetResolver, PoseLandmarker, type NormalizedLandmark } from "@mediapipe/tasks-vision";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

const BASE = "./mediapipe/";
let landmarker: Promise<PoseLandmarker> | null = null;
function getLandmarker() {
  return (landmarker ||= (async () => {
    const files = await FilesetResolver.forVisionTasks(BASE);
    const opts = (delegate: "GPU" | "CPU") => ({ baseOptions: { modelAssetPath: BASE + "pose_landmarker_lite.task", delegate }, runningMode: "VIDEO" as const, numPoses: 1, minPoseDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { return await PoseLandmarker.createFromOptions(files, opts("GPU")); } catch { return await PoseLandmarker.createFromOptions(files, opts("CPU")); }
  })().catch((e) => { landmarker = null; throw e; }));
}

/** How a rep is measured. "squat": hips drop towards the ankles. "hinge": shoulders fold down towards the hips.
 *  Both work from the front, where a phone propped on the floor sees him. "elbow": elbow angle (curls, push-ups, rows). */
export type RepRule = { kind: "squat" | "hinge" | "elbow" };
export function repRule(muscles: string[]): RepRule | null {
  const has = (m: string) => muscles.includes(m);
  if (has("quadriceps")) return { kind: "squat" };
  if (has("hamstrings") || has("glutes") || has("lower back")) return { kind: "hinge" };
  if (has("chest") || has("triceps") || has("biceps") || has("lats") || has("middle back")) return { kind: "elbow" };
  return null;
}
// landmark indices (BlazePose): shoulder 11/12, elbow 13/14, wrist 15/16, hip 23/24, knee 25/26, ankle 27/28
const angle = (a: NormalizedLandmark, b: NormalizedLandmark, c: NormalizedLandmark) => {
  const v1 = [a.x - b.x, a.y - b.y], v2 = [c.x - b.x, c.y - b.y];
  const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]) || 1);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
};
const mid = (lm: NormalizedLandmark[], a: number, b: number) => { const A = lm[a], B = lm[b]; const wa = vis(A) > 0.5, wb = vis(B) > 0.5; if (!wa && !wb) return null; if (!wa) return B; if (!wb) return A; return { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 } as NormalizedLandmark; };
/** A number that is high when standing / arms straight and low at the bottom of a rep. */
function metric(lm: NormalizedLandmark[], R: RepRule): number | null {
  if (R.kind === "elbow") {
    const a = [[11, 13, 15], [12, 14, 16]].filter(([x, y, z]) => vis(lm[x]) > 0.5 && vis(lm[y]) > 0.5 && vis(lm[z]) > 0.5).map(([x, y, z]) => angle(lm[x], lm[y], lm[z]));
    return a.length ? Math.min(...a) : null;
  }
  const sh = mid(lm, 11, 12), hip = mid(lm, 23, 24), ank = mid(lm, 27, 28); if (!sh || !hip) return null;
  const torso = Math.hypot(hip.x - sh.x, hip.y - sh.y) || 1e-3;
  if (R.kind === "squat") return ank ? (ank.y - hip.y) / torso : null;
  return (hip.y - sh.y) / torso; // hinge: 1 upright, near 0 folded
}
const vis = (l?: NormalizedLandmark) => (l?.visibility ?? 0);
/** On the mat = shoulders and hips are seen. */
const present = (lm: NormalizedLandmark[]) => [11, 12, 23, 24].filter((i) => vis(lm[i]) > 0.5).length >= 3;

const BONES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

type Props = { rule: RepRule | null; countKey: string; onPresence: (inFrame: boolean) => void; onRep: (n: number) => void; className?: string };
export default function PoseCam({ rule, countKey, onPresence, onRep, className }: Props) {
  const video = React.useRef<HTMLVideoElement>(null); const canvas = React.useRef<HTMLCanvasElement>(null);
  const [state, setState] = React.useState<"loading" | "on" | "error" | "denied">("loading");
  const live = React.useRef({ rule, onPresence, onRep }); live.current = { rule, onPresence, onRep };
  const reps = React.useRef({ n: 0, down: false, top: 0 }); const seen = React.useRef<boolean | null>(null);
  React.useEffect(() => { reps.current = { n: 0, down: false, top: 0 }; }, [countKey]);

  React.useEffect(() => {
    let stop = false, raf = 0, stream: MediaStream | null = null, last = 0;
    (async () => {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 480 }, height: { ideal: 640 } }, audio: false }); }
      catch { if (!stop) setState("denied"); return; }
      if (stop) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current!; v.srcObject = stream; v.muted = true; v.playsInline = true; await v.play().catch(() => {});
      let lmk: PoseLandmarker;
      try { lmk = await getLandmarker(); } catch { if (!stop) setState("error"); return; }
      if (stop) return; setState("on");
      const loop = (t: number) => {
        if (stop) return; raf = requestAnimationFrame(loop);
        if (t - last < 100 || v.readyState < 2) return; // about 10 checks a second is plenty and saves battery
        last = t;
        const res = lmk.detectForVideo(v, performance.now());
        const lm = res.landmarks[0];
        const inFrame = !!lm && present(lm);
        if (seen.current !== inFrame) { seen.current = inFrame; live.current.onPresence(inFrame); }
        const R = live.current.rule;
        if (lm && inFrame && R) {
          const m = metric(lm, R);
          if (m != null) {
            const c = reps.current;
            if (R.kind === "elbow") { if (!c.down && m < 95) c.down = true; else if (c.down && m > 150) { c.down = false; c.n++; live.current.onRep(c.n); } }
            else {
              c.top = Math.max(m, c.top * 0.995); // standing height, slowly forgetting
              if (!c.down && m < c.top * (R.kind === "squat" ? 0.72 : 0.6)) c.down = true;
              else if (c.down && m > c.top * 0.88) { c.down = false; c.n++; live.current.onRep(c.n); }
            }
          }
        }
        const c = canvas.current; if (!c) return;
        const w = (c.width = v.videoWidth), h = (c.height = v.videoHeight); const g = c.getContext("2d")!; g.clearRect(0, 0, w, h);
        if (!lm) return;
        g.lineWidth = Math.max(2, w / 120); g.strokeStyle = inFrame ? "#22c55e" : "#f59e0b";
        for (const [a, b] of BONES) if (vis(lm[a]) > 0.5 && vis(lm[b]) > 0.5) { g.beginPath(); g.moveTo(lm[a].x * w, lm[a].y * h); g.lineTo(lm[b].x * w, lm[b].y * h); g.stroke(); }
      };
      raf = requestAnimationFrame(loop);
    })();
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); if (seen.current === false) live.current.onPresence(true); };
  }, []);

  return (
    <div className={cn("relative overflow-hidden rounded-lg bg-black", className)} data-testid="posecam">
      <video ref={video} className="h-full w-full -scale-x-100 object-cover" playsInline muted />
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full -scale-x-100 object-cover" />
      {state !== "on" && <div className="absolute inset-0 grid place-items-center p-1 text-center text-[10px] leading-tight text-white/90">
        {state === "loading" ? <Loader2 className="h-4 w-4 animate-spin" /> : state === "denied" ? "Camera blocked. Allow it in Safari settings." : "Pose model couldn't start."}</div>}
    </div>);
}
