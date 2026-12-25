import { Channel, invoke } from "@tauri-apps/api/core";
import { boot } from "./boot";

/** The second Bangla translation, with its own numbers */
export interface IslamicFoundation {
  number:   string;
  /** null: the same text as Hadith.bangla */
  text:     string | null;
  heading:  string | null;
  narrator: string | null;
  grade:    string | null;
  note:     string | null;
}

export interface Hadith {
  id:           string;
  book_id:      string;
  number:       string;
  cited_as:     string | null;
  chapter:      number | null;
  chapter_bn:   string | null;
  chapter_en:   string | null;
  arabic:       string | null;
  english:      string | null;
  bangla:       string | null;
  bangla_grade: string | null;
  islamic_foundation: IslamicFoundation | null;
  grades:       { scholar: string; grade: string }[];
  notes:        { layer: "arabic" | "english" | "bangla"; bn: string; en: string; other: string }[];
  related:      string[];
  link:         string;
}

export interface SearchParams {
  query?:    string;
  book_id?:  string;
  narrator?: string;
  grade?:    string;
  chapter?:  string;
  limit:     number;
  offset:    number;
}

function withProgress(command: string, onProgress: (percent: number) => void): Promise<void> {
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke(command, { progress });
}

/** Unpacks the database if needed. Must finish before any other database call. */
export const prepareDatabase = (onProgress: (percent: number) => void) => withProgress("prepare_database", onProgress);

let searchReady: Promise<void> | undefined;
const watchers = new Set<(percent: number) => void>();

/** Makes the search index if needed, once. Reading works meanwhile. */
export function prepareSearch(onProgress?: (percent: number) => void): Promise<void> {
  if (onProgress) watchers.add(onProgress);
  searchReady ??= withProgress("prepare_search", percent => watchers.forEach(w => w(percent)))
    .catch(err => { searchReady = undefined; throw err; });
  return searchReady.finally(() => { if (onProgress) watchers.delete(onProgress); });
}

export const getHadith = (bookId: string, number: string) => invoke<Hadith>("get_hadith", { bookId, number });

/** IDs of the hadiths before and after this one in the same book */
export const getAround = (id: string) => invoke<[string | null, string | null]>("get_around", { id });

export const getHadiths = (ids: string[], limit: number, offset: number) =>
  invoke<Hadith[]>("get_hadiths", { ids, limit, offset });

let today = boot?.today;
export const getToday = async () => (today ??= await invoke<Hadith | null>("get_today"));

/** The ID, if the reader typed a reference such as "bukhari 52" */
export const findReference = (query: string) => invoke<string | null>("find_reference", { query });

export async function searchHadiths(params: SearchParams): Promise<Hadith[]> {
  await prepareSearch();
  return invoke<Hadith[]>("search_hadiths", { params });
}
