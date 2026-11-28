/* Wake-up selfies. Kept only in this browser (IndexedDB): never sent to the Google Sheet or the GitHub repo.
   Only the dates you took one are synced (S.looks.shots), so the streak shows on every device. */
import * as React from "react";
import { ymd } from "./date";

export type Photo = { id: string; at: string; date: string; w: number; h: number; blob: Blob; thumb: Blob };
const DB = "lp-looks", ST = "photos";
let dbp: Promise<IDBDatabase> | null = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore(ST, { keyPath: "id" }); s.createIndex("date", "date"); };
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
  });
  return dbp;
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((res, rej) => { const t = d.transaction(ST, mode); const q = fn(t.objectStore(ST)); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
}
const subs = new Set<() => void>();
let ver = 0;
const changed = () => { ver++; subs.forEach((f) => f()); };
export const listPhotos = async () => ((await tx("readonly", (s) => s.getAll())) as Photo[]).sort((a, b) => a.at.localeCompare(b.at));
export async function savePhoto(p: Omit<Photo, "id">) {
  const ph: Photo = { ...p, id: p.at.replace(/\D/g, "").slice(0, 14) + Math.random().toString(36).slice(2, 6) };
  await tx("readwrite", (s) => s.put(ph));
  try { await navigator.storage?.persist?.(); } catch {}
  changed(); return ph;
}
export async function deletePhoto(id: string) { await tx("readwrite", (s) => s.delete(id)); changed(); }

/** All photos, oldest first, with object URLs for their thumbnails. */
export function usePhotos() {
  const v = React.useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => ver);
  const [st, setSt] = React.useState<{ list: (Photo & { thumbUrl: string })[]; ready: boolean; err?: string }>({ list: [], ready: false });
  React.useEffect(() => {
    let urls: string[] = [], live = true;
    listPhotos().then((ps) => { if (!live) return; const list = ps.map((p) => { const u = URL.createObjectURL(p.thumb); urls.push(u); return { ...p, thumbUrl: u }; }); setSt({ list, ready: true }); })
      .catch((e) => live && setSt({ list: [], ready: true, err: String(e?.message || e) }));
    return () => { live = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [v]);
  return st;
}
/** An object URL for a blob that lives as long as the component. */
export function useBlobUrl(b?: Blob | null) {
  const [u, setU] = React.useState<string | null>(null);
  React.useEffect(() => { if (!b) { setU(null); return; } const x = URL.createObjectURL(b); setU(x); return () => URL.revokeObjectURL(x); }, [b]);
  return u;
}

/* ---------- turning a camera frame or an imported file into a 3:4 portrait ---------- */
export const OUT_W = 960, OUT_H = 1280, TH_W = 240, TH_H = 320;
const toBlob = (c: HTMLCanvasElement, q = 0.86) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode the photo"))), "image/jpeg", q));
async function render(src: CanvasImageSource, sw: number, sh: number, mirror: boolean) {
  const A = OUT_W / OUT_H; let cw = sw, ch = sh;
  if (sw / sh > A) cw = sh * A; else ch = sw / A;
  const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
  const draw = (w: number, h: number) => {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d")!;
    if (mirror) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(src, sx, sy, cw, ch, 0, 0, w, h); return c;
  };
  return { blob: await toBlob(draw(OUT_W, OUT_H)), thumb: await toBlob(draw(TH_W, TH_H), 0.8), w: OUT_W, h: OUT_H };
}
/** A frame from the front camera, mirrored so it looks like the preview (and like a mirror). */
export const fromVideo = (v: HTMLVideoElement) => render(v, v.videoWidth, v.videoHeight, true);
export async function fromFile(f: File) {
  const url = URL.createObjectURL(f);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const out = await render(img, img.naturalWidth, img.naturalHeight, false);
    const at = new Date(f.lastModified || Date.now());
    return { ...out, at: at.toISOString(), date: ymd(at) };
  } finally { URL.revokeObjectURL(url); }
}

/** Save copies out of the browser: the share sheet on a phone (Save to Photos / Files), downloads elsewhere. */
export async function exportPhotos(ps: Photo[]) {
  const files = ps.map((p) => new File([p.blob], `face-${p.date}-${p.at.slice(11, 16).replace(":", "")}.jpg`, { type: "image/jpeg" }));
  const nav: any = navigator;
  if (nav.canShare && nav.canShare({ files })) { try { await nav.share({ files }); return "shared"; } catch (e: any) { if (e?.name === "AbortError") return "cancelled"; } }
  for (const f of files) { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  return "downloaded";
}
