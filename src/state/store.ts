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
}

export const appStore = createStore<AppState>({
  ui_language:       "Bn",
  content_languages: ["Ar", "Bn"],
  theme:             "Dark",
});
