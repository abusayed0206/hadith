import type { Book } from "../api/catalog";
import { esc } from "./hadith-card";

/** A bound book in its own cloth, with the star of the app's logo. The colours are in styles.css. */
export const bookCover = (book: Book) => `
  <span class="binding" data-binding="${book.id}" aria-hidden="true">
    <svg viewBox="0 0 100 100"><path d="M50 6 81 19 94 50 81 81 50 94 19 81 6 50 19 19Z"/><path d="M50 6 62.800 19H81V37.200L94 50 81 62.800V81H62.800L50 94 37.200 81H19V62.800L6 50 19 37.200V19H37.200Z"/></svg>
    <span lang="ar">${esc(book.name_ar)}</span>
  </span>`;
