import { invoke } from "@tauri-apps/api/core";
import type { SearchResult } from "./hadith";

export interface BookSummary {
  id:             number;
  title:          string;   // Bangla title
  slug:           string;
  name_en:        string;
  name_ar:        string;
  has_bangla_if:  boolean;  // always true after DB redesign
  has_english:    boolean;
}

let booksCache: BookSummary[] | null = null;

export async function listBooks(): Promise<BookSummary[]> {
  if (booksCache) return booksCache;
  booksCache = await invoke<BookSummary[]>("list_books");
  return booksCache;
}

export function getBookName(bookId: number, uiLang: "En" | "Bn"): string {
  if (!booksCache) return `${uiLang === "Bn" ? "বই" : "Book"} ${bookId}`;
  const book = booksCache.find(b => b.id === bookId);
  if (!book) return `${uiLang === "Bn" ? "বই" : "Book"} ${bookId}`;
  return uiLang === "Bn" ? (book.title || book.name_en) : (book.name_en || book.title);
}

export async function getBookHadiths(
  bookId: number,
  banglaSource: string,
  limit: number,
  offset: number
): Promise<SearchResult[]> {
  return invoke<SearchResult[]>("get_book_hadiths", {
    bookId,
    banglaSource,
    limit,
    offset,
  });
}

export interface ChapterIndex {
  chapter_bn:   string | null;
  chapter_ar:   string | null;
  chapter_en:   string | null;
  hadith_start: number;
  hadith_end:   number;
  hadith_count: number;
}

export async function getBookChapters(bookId: number): Promise<ChapterIndex[]> {
  return invoke<ChapterIndex[]>("get_book_chapters", { bookId });
}

export async function getChapterHadiths(
  bookId: number,
  chapterBn: string,
  limit: number,
  offset: number
): Promise<SearchResult[]> {
  return invoke<SearchResult[]>("get_chapter_hadiths", {
    bookId,
    chapterBn,
    limit,
    offset,
  });
}

export async function getDistinctStatuses(): Promise<string[]> {
  return invoke<string[]>("get_distinct_statuses");
}

export async function getBookHadithIds(bookId: number): Promise<number[]> {
  return invoke<number[]>("get_book_hadith_ids", { bookId });
}
