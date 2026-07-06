import { invoke } from "@tauri-apps/api/core";
import { appStore } from "../state/store";

export interface SearchResult {
  book_id:      number;
  hadith_id:    number;
  arabic_text:  string | null;
  english_text: string | null;
  bangla_text:  string | null;
  chapter_bn:  string | null;
  chapter_ar:  string | null;
  chapter_en:  string | null;
  status_bn:    string | null;
  narrator_bn:  string | null;
  note:         string | null;
}

export interface HadithCore {
  book_id:          number;
  hadith_id:        number;
  arabic_text:      string | null;
  english_text:     string | null;
  english_narrator: string | null;
}

/** Islamic Foundation translation + chapter metadata */
export interface BanglaIslamicFoundation {
  chapter_bn:  string | null;
  chapter_ar:  string | null;
  chapter_en:  string | null;
  bangla_text: string | null;
  narrator_bn: string | null;
  status_bn:   string | null;
  note:        string | null;
}

/** Full hadith detail — bangla_if is null when IF has no entry for this hadith */
export interface HadithDetail {
  core:      HadithCore;
  bangla_if: BanglaIslamicFoundation | null;
}

export async function getHadithDetail(
  bookId: number,
  hadithId: number
): Promise<HadithDetail> {
  const state = appStore.get();
  return invoke<HadithDetail>("get_hadith_detail", {
    bookId,
    hadithId,
    banglaSource: state.bangla_source,
  });
}

export interface AdvancedSearchParams {
  query?:    string;
  book_id?:  number;
  narrator?: string;
  status?:   string;
  chapter?:  string;
  limit?:    number;
  offset?:   number;
}

export async function searchHadiths(params: AdvancedSearchParams): Promise<SearchResult[]> {
  const state = appStore.get();
  return invoke<SearchResult[]>("search_hadiths", {
    params,
    banglaSource: state.bangla_source,
  });
}
