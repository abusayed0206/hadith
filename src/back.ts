import { router } from "./router";

declare global {
  interface Window { goBack?: () => boolean }
}

/**
 * Android's Back button: MainActivity (scripts/android-init.sh) calls this, and leaves the app on false.
 * The WebView's own "can go back" is no help. It forgets pages that it believes were opened without a tap.
 */
export function answerBack() {
  window.goBack = () => {
    const inside = router.canGoBack || document.querySelector("dialog[open]") !== null;
    if (inside) history.back();
    return inside;
  };
}
