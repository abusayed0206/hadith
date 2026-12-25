import { invoke } from "@tauri-apps/api/core";
import { appStore, type AppState } from "../state/store";

/** Changes settings now and on disk. */
export function changeSettings(patch: Partial<AppState>) {
  appStore.set(patch);
  invoke("set_settings", { settings: appStore.get() }).catch(console.error);
}

export function keep(id: string, on: boolean) {
  const others = appStore.get().saved.filter(x => x !== id);
  changeSettings({ saved: on ? [id, ...others] : others });
}
