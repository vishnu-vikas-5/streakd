import { Channel, invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { inApp, isAndroid } from "./api";
import { bullets, newer } from "./version";

export interface Available { version: string; notes: string[] }

/** Throws when it can't tell, for example offline. */
export async function check(): Promise<Available | null> {
  if (!inApp) return null;
  if (!isAndroid) {
    const found = await invoke<{ version: string; notes: string } | null>("check_update");
    return found && { version: found.version, notes: bullets(found.notes) };
  }
  const r = await fetch("https://api.github.com/repos/vishnu-vikas-5/streakd/releases/latest");
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const latest: { tag_name: string; body: string | null; assets: { name: string }[] } = await r.json();
  const ready = latest.assets.some((a) => a.name === "Streakd-android.apk");
  return ready && newer(latest.tag_name, await getVersion()) ? { version: latest.tag_name.replace(/^v/, ""), notes: bullets(latest.body ?? "") } : null;
}

/** Resolves only if it fails to restart; on success the app is replaced and reopened. */
export function install(onProgress: (percent: number) => void) {
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke("install_update", { progress });
}

export const openDownload = () => invoke("open_download");
