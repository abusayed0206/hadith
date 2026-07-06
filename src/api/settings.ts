import { invoke } from "@tauri-apps/api/core";
import { AppState, appStore } from "../state/store";

export async function fetchSettings(): Promise<void> {
  const settings = await invoke<AppState>("get_settings");
  appStore.set(settings);
}

export async function saveSettings(settings: AppState): Promise<void> {
  await invoke("set_settings", { settings });
}
