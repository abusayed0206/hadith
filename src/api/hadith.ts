import { Channel, invoke } from "@tauri-apps/api/core";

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

/** Unpacks the database if needed. Must finish before any other database call. */
export function prepareDatabase(onProgress: (percent: number) => void): Promise<void> {
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke("prepare_database", { progress });
}

export const getHadith = (bookId: string, number: string) => invoke<Hadith>("get_hadith", { bookId, number });

/** IDs of the hadiths before and after this one in the same book */
export const getAround = (id: string) => invoke<[string | null, string | null]>("get_around", { id });

export const searchHadiths = (params: SearchParams) => invoke<Hadith[]>("search_hadiths", { params });
