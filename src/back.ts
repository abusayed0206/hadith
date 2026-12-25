import { onBackButtonPress } from "@tauri-apps/api/app";
import type { PluginListener } from "@tauri-apps/api/core";
import { isPhone } from "./platform";

let listener: Promise<PluginListener> | undefined;

/**
 * Android's Back button. While there is something to go back to, we do it ourselves: the WebView forgets
 * pages that it believes were opened without a tap, says it cannot go back, and Android closes the app.
 * On the first page Android decides, and leaves the app.
 */
export function followBack(inside: boolean) {
  if (!isPhone) return;
  if (inside) {
    listener ??= onBackButtonPress(() => { history.back(); });
  } else {
    listener?.then(l => l.unregister()).catch(console.error);
    listener = undefined;
  }
}
