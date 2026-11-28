// A rotatable 3D body that lights up the muscles and joints a routine works.
// Model: BodyParts3D + Z-Anatomy (CC BY-SA), 393 named muscles and a merged skeleton, ~4 MB (public/anatomy/NOTICE.md).
// Renders only when something changes, so it stays light on an iPhone.
import * as React from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { cn } from "@/lib/utils";
import { JOINT_POS, JKey, jLabel, meshInfo, mLabel } from "@/lib/anatomy";
import { Loader2, RotateCcw, Bone } from "lucide-react";

const BASE = "./anatomy/"; // the app is served from the repo root (vite base "./")
let models: Promise<{ muscles: THREE.Group; bones: THREE.Group }> | null = null;
function loadModels(onProgress?: (f: number) => void) {
  if (models) return models;
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
  const got: Record<string, [number, number]> = { m: [0, 3.1e6], b: [0, 1.0e6] };
  const prog = (k: string) => (e: ProgressEvent) => { got[k] = [e.loaded, e.total || got[k][1]]; onProgress?.((got.m[0] + got.b[0]) / (got.m[1] + got.b[1])); };
  models = Promise.all([loader.loadAsync(BASE + "muscles.glb", prog("m")), loader.loadAsync(BASE + "bones.glb", prog("b"))])
    .then(([m, b]) => ({ muscles: m.scene, bones: b.scene }))
    .catch((e) => { models = null; throw e; });
  return models;
}

export type Pick = { name: string; key: string | null };
type Props = { heat: Record<string, number>; joints?: string[]; back?: boolean; className?: string; onPick?: (p: Pick | null) => void };
type View = "front" | "back" | "side";

const COOL = new THREE.Color("#f6b73c"), HOT = new THREE.Color("#e5361f");
const isDark = () => document.documentElement.classList.contains("dark");

export default function Anatomy3D({ heat, joints = [], back, className, onPick }: Props) {
  const box = React.useRef<HTMLDivElement>(null);
  const api = React.useRef<{ paint: () => void; view: (v: View, animate?: boolean) => void; setXray: (x: boolean) => void } | null>(null);
  const live = React.useRef({ heat, joints, onPick });
  live.current = { heat, joints, onPick };
  const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
  const [pct, setPct] = React.useState(0);
  const [xray, setXray] = React.useState(false);
  const [picked, setPicked] = React.useState<Pick | null>(null);

  React.useEffect(() => {
    const el = box.current!; let disposed = false;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); }
    catch { setState("error"); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 50);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f7a, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(1.5, 2.5, 3); camera.add(key); scene.add(camera);
    const fill = new THREE.DirectionalLight(0xffffff, 0.6); fill.position.set(-2, 1, -2); camera.add(fill);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.8, 0); controls.enablePan = false; controls.minDistance = 0.6; controls.maxDistance = 8; controls.rotateSpeed = 0.8;
    const render = () => { if (!disposed) renderer.render(scene, camera); };
    controls.addEventListener("change", render);

    // The model is in millimetres, z up, facing -y. Turn it to three.js metres, y up, facing the camera.
    const root = new THREE.Group(); root.rotation.x = -Math.PI / 2; root.scale.setScalar(0.001); root.position.set(0, 0, -0.09); scene.add(root);
    const muscles: { mesh: THREE.Mesh; key: string | null; mat: THREE.MeshStandardMaterial }[] = [];
    let bones: THREE.Object3D | null = null; let xr = false;
    const jointGroup = new THREE.Group(); root.add(jointGroup);
    const jointMat = new THREE.MeshBasicMaterial({ color: "#1d8cff", transparent: true, opacity: 0.9, depthTest: false });
    const haloMat = new THREE.MeshBasicMaterial({ color: "#1d8cff", transparent: true, opacity: 0.22, depthTest: false });
    const dot = new THREE.SphereGeometry(16, 20, 14), halo = new THREE.SphereGeometry(34, 20, 14);
    let selected: THREE.Mesh | null = null;

    const paint = () => {
      const { heat: h, joints: js } = live.current; const dark = isDark();
      const base = new THREE.Color(dark ? "#6f6462" : "#d9cfcc");
      for (const m of muscles) {
        const v = (m.key && h[m.key]) || 0;
        if (v) m.mat.color.copy(COOL).lerp(HOT, Math.min(1, (v - 0.25) / 0.75)); else m.mat.color.copy(base);
        const faded = xr && !v; if (m.mat.transparent !== faded) { m.mat.transparent = faded; m.mat.needsUpdate = true; } m.mat.opacity = faded ? 0.08 : 1; m.mat.depthWrite = !faded;
        m.mat.emissive.set(m.mesh === selected ? (dark ? "#444" : "#333") : "#000");
      }
      if (bones) bones.visible = xr;
      jointGroup.clear();
      for (const j of js) {
        const jp = JOINT_POS[j as JKey]; if (!jp) continue;
        for (const sx of jp.both ? [1, -1] : [1]) {
          const at = new THREE.Vector3(jp.p[0] * sx, jp.p[1], jp.p[2]);
          const a = new THREE.Mesh(dot, jointMat), b = new THREE.Mesh(halo, haloMat); a.position.copy(at); b.position.copy(at); a.renderOrder = 11; b.renderOrder = 10; jointGroup.add(b, a);
        }
      }
      render();
    };
    let anim = 0;
    // distance that fits the whole body (1.95 m tall with room for the buttons, 0.8 m wide) in the current box
    const fit = () => { const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); return Math.max(1.0 / t, 0.42 / (t * camera.aspect)); };
    const view = (v: View, animate = true) => {
      const dist = fit();
      const to = new THREE.Vector3(v === "side" ? dist : 0, 0.84, v === "front" ? dist : v === "back" ? -dist : 0.0001);
      const from = camera.position.clone(); const t0 = performance.now(); cancelAnimationFrame(anim);
      controls.target.set(0, 0.8, 0);
      if (!animate) { camera.position.copy(to); controls.update(); render(); return; }
      const step = () => { const k = Math.min(1, (performance.now() - t0) / 450); const e = 1 - Math.pow(1 - k, 3);
        // swing around the body rather than through it
        const a0 = Math.atan2(from.x, from.z), a1 = Math.atan2(to.x, to.z); let da = a1 - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
        const r0 = Math.hypot(from.x, from.z), r1 = Math.hypot(to.x, to.z), a = a0 + da * e, r = r0 + (r1 - r0) * e;
        camera.position.set(Math.sin(a) * r, from.y + (to.y - from.y) * e, Math.cos(a) * r); controls.update(); render(); if (k < 1) anim = requestAnimationFrame(step); };
      anim = requestAnimationFrame(step);
    };
    api.current = { paint, view, setXray: (x) => { xr = x; paint(); } };

    const size = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h;
      // keep the whole body in frame on narrow screens
      camera.fov = w / h < 0.55 ? 34 : 28; camera.updateProjectionMatrix(); if (!framed) { framed = true; view(back ? "back" : "front", false); } render(); };
    let framed = false;
    const ro = new ResizeObserver(size); ro.observe(el); size();

    // tap (not drag) a muscle to name it
    const ray = new THREE.Raycaster(); let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; down = null;
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      // in skeleton view, faded muscles can't be tapped
      const hits = ray.intersectObjects(muscles.filter((m) => m.mat.opacity > 0.5).map((m) => m.mesh), false);
      const hit = hits[0]?.object as THREE.Mesh | undefined;
      selected = hit && hit !== selected ? hit : null;
      const p = selected ? (() => { const i = meshInfo(selected.name); return { name: i.name, key: i.key }; })() : null;
      setPicked(p); live.current.onPick?.(p); paint();
    };
    renderer.domElement.addEventListener("pointerdown", onDown); renderer.domElement.addEventListener("pointerup", onUp);
    const mo = new MutationObserver(paint); mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

    loadModels((f) => !disposed && setPct(f)).then(({ muscles: M, bones: B }) => {
      if (disposed) return;
      const m = M.clone(true); root.add(m);
      m.traverse((o) => { const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
        const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, side: THREE.FrontSide }); mesh.material = mat;
        muscles.push({ mesh, key: meshInfo(mesh.name).key, mat }); });
      bones = B.clone(true); bones.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.material = new THREE.MeshStandardMaterial({ color: "#efe7d8", roughness: 0.7 }); });
      root.add(bones); setState("ready"); paint();
    }).catch(() => !disposed && setState("error"));

    return () => { disposed = true; cancelAnimationFrame(anim); ro.disconnect(); mo.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown); renderer.domElement.removeEventListener("pointerup", onUp);
      muscles.forEach((x) => x.mat.dispose()); jointMat.dispose(); haloMat.dispose(); dot.dispose(); halo.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); api.current = null; };
  }, []);

  React.useEffect(() => { api.current?.paint(); }, [heat, joints]);
  React.useEffect(() => { if (state === "ready") api.current?.view(back ? "back" : "front"); }, [back, state]);

  const btn = "rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-background hover:text-foreground";
  return (
    <div className={cn("relative overflow-hidden rounded-xl border bg-gradient-to-b from-muted/40 to-muted/80", className)} data-testid="anatomy-3d">
      <div ref={box} className="absolute inset-0" />
      {state === "loading" && <div className="absolute inset-0 grid place-items-center text-sm text-muted-foreground"><span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />Loading 3D body{pct > 0.02 ? ` ${Math.round(pct * 100)}%` : "…"}</span></div>}
      {state === "error" && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">The 3D body couldn't load on this device. The muscle list below still shows what this works.</div>}
      {state === "ready" && <>
        <div className="absolute left-2 top-2 flex rounded-lg bg-muted/90 p-0.5 shadow-sm backdrop-blur">
          <button className={btn} onClick={() => api.current?.view("front")}>Front</button>
          <button className={btn} onClick={() => api.current?.view("back")}>Back</button>
          <button className={btn} onClick={() => api.current?.view("side")}>Side</button>
        </div>
        <div className="absolute right-2 top-2 flex gap-1">
          <button aria-pressed={xray} title="Show the skeleton and joints" onClick={() => { const x = !xray; setXray(x); api.current?.setXray(x); }} className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-sm backdrop-blur", xray ? "bg-foreground text-background" : "bg-muted/90 text-muted-foreground")}><Bone className="h-3.5 w-3.5" />Skeleton</button>
          <button aria-label="Reset view" onClick={() => api.current?.view(back ? "back" : "front")} className="rounded-lg bg-muted/90 px-2 py-1.5 text-muted-foreground shadow-sm backdrop-blur"><RotateCcw className="h-3.5 w-3.5" /></button>
        </div>
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap items-end gap-2 text-[11px]">
          {picked ? <span className="pointer-events-auto rounded-md bg-background/90 px-2 py-1 shadow-sm"><b className="font-semibold">{picked.name.charAt(0).toUpperCase() + picked.name.slice(1)}</b>{picked.key ? <span className="text-muted-foreground"> · {mLabel(picked.key)}{heat[picked.key] ? " · worked" : ""}</span> : null}</span>
            : <span className="rounded-md bg-background/80 px-2 py-1 text-muted-foreground">Drag to turn · pinch to zoom · tap a muscle</span>}
          <span className="ml-auto flex items-center gap-2 rounded-md bg-background/80 px-2 py-1"><i className="h-2 w-6 rounded-full" style={{ background: "linear-gradient(90deg,#f6b73c,#e5361f)" }} />worked{joints.length > 0 && <><i className="ml-1 h-2.5 w-2.5 rounded-full bg-[#1d8cff]" />joints</>}</span>
        </div>
      </>}
      <span className="sr-only">{joints.map(jLabel).join(", ")}</span>
    </div>);
}
