// After a new version is published, a page that was already open asks for old build files that no longer exist,
// and the view it was opening fails to load (the page went blank). Save, then reload once a minute at most.
import * as React from "react";
import { beaconSave } from "./store";
export function staleReload() {
  try { const k = String(Math.floor(Date.now() / 60000)); if (sessionStorage.getItem("lp-stale") === k) return; sessionStorage.setItem("lp-stale", k); } catch {}
  try { beaconSave(); } catch {}
  location.reload();
}
/** React.lazy that reloads the page when the chunk is gone. */
export const lazyR = <T extends React.ComponentType<any>>(f: () => Promise<{ default: T }>) => React.lazy(() => f().catch((e) => { staleReload(); throw e; }));
