import { invoke } from "@tauri-apps/api/core";
import { formatNumber, type UILang } from "../i18n";
import { boot } from "./boot";
import type { Hadith } from "./hadith";

export interface Book {
  id:           string;
  name_bn:      string;
  name_en:      string;
  name_ar:      string;
  hadith_count: number;
}

let books: Book[] = boot?.books ?? [];

export async function listBooks(): Promise<Book[]> {
  if (!books.length) books = await invoke<Book[]>("list_books");
  return books;
}

export function getBookName(bookId: string, lang: UILang): string {
  const book = books.find(b => b.id === bookId);
  return (lang === "Bn" ? book?.name_bn : book?.name_en) ?? bookId;
}

/** "bukhari-52" as people write it */
export function hadithLabel(id: string, lang: UILang): string {
  const [book, number] = id.split("-");
  return `${getBookName(book, lang)} ${formatNumber(number, lang)}`;
}

export function hadithAddress(id: string): string {
  const [bookId, number] = id.split("-");
  return `#/hadith?${new URLSearchParams({ bookId, number })}`;
}

export interface Chapter {
  /** null: the book has no chapters */
  number:       number | null;
  name_bn:      string | null;
  name_en:      string | null;
  first:        string;
  last:         string;
  hadith_count: number;
}

const chapters = new Map<string, Chapter[]>();

export async function getBookChapters(bookId: string): Promise<Chapter[]> {
  if (!chapters.has(bookId)) chapters.set(bookId, await invoke<Chapter[]>("get_book_chapters", { bookId }));
  return chapters.get(bookId)!;
}

export const getChapterHadiths = (bookId: string, chapter: number | null, limit: number, offset: number) =>
  invoke<Hadith[]>("get_chapter_hadiths", { bookId, chapter, limit, offset });

export const listGrades = () => invoke<string[]>("list_grades");
