type Listener<T> = (state: T) => void;

export function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<Listener<T>>();

  return {
    get: () => state,
    set: (patch: Partial<T>) => {
      state = { ...state, ...patch };
      listeners.forEach((l) => l(state));
    },
    subscribe: (fn: Listener<T>) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export type Language = "En" | "Bn";
export type Theme = "Light" | "Dark";

export interface AppState {
  ui_language:       Language;
  content_languages: string[];
  theme:             Theme;
  /** Percent */
  text_size:         number;
  /** IDs of the kept hadiths, the newest first */
  saved:             string[];
  /** ID of the hadith that was read last */
  last:              string | null;
  /** The version whose update reminder the reader closed */
  reminder_closed:   string | null;
}

export const appStore = createStore<AppState>({
  ui_language:       "Bn",
  content_languages: ["Ar", "Bn"],
  theme:             "Dark",
  text_size:         100,
  saved:             [],
  last:              null,
  reminder_closed:   null,
});
