import type { AppState } from "../state/store";
import type { Book } from "./catalog";
import type { Hadith } from "./hadith";

declare global {
  interface Window {
    /** Put there by src-tauri/src/boot.rs before the page loads */
    __BOOT__?: { settings: AppState; books: Book[]; today: Hadith | null; store: boolean };
  }
}

export const boot = window.__BOOT__;
