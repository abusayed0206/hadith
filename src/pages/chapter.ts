import { getBookChapters, getBookName, getChapterHadiths, type Chapter } from "../api/catalog";
import { esc } from "../components/hadith-card";
import { renderHadithList } from "../components/hadith-list";
import { t, formatNumber } from "../i18n";
import { chapterAddress, pager, showContents, showTitle } from "../shell";
import { appStore } from "../state/store";

/** `chapter` is null for a book without chapters. */
export async function renderChapter(container: HTMLElement, bookId: string, chapter: number | null) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  const chapters = await getBookChapters(bookId).catch(err => { console.error(err); return [] as Chapter[]; });
  if (!container.isConnected) return; // the reader went on
  const at = chapters.findIndex(c => c.number === chapter);
  const name = (c?: Chapter) => (lang === "Bn" ? c?.name_bn : c?.name_en) ?? s.allHadiths;
  const book = getBookName(bookId, lang);
  container.innerHTML = `
    <div class="page">
      ${showTitle(name(chapters[at]), [{ name: s.booksHeading, href: "#/" }, { name: book, href: `#/book?id=${bookId}` }])}
      <h1 class="chapter-title in-bar">${chapter ? `<span class="number">${formatNumber(chapter, lang)}</span> ` : ""}${esc(name(chapters[at]))}</h1>
      <div id="hadiths"></div>
      <div id="around"></div>
    </div>`;
  showContents(bookId, chapter).catch(console.error);
  await renderHadithList(container.querySelector("#hadiths")!, s.noHadiths, (limit, offset) =>
    getChapterHadiths(bookId, chapter, limit, offset));
  const around = [
    { c: chapters[at - 1], rel: "prev" as const, label: s.previousChapter },
    { c: chapters[at + 1], rel: "next" as const, label: s.nextChapter },
  ].filter(x => at >= 0 && x.c);
  const box = container.querySelector("#around");
  if (box) box.innerHTML = pager(around.map(({ c, rel, label }) => ({ rel, label, name: name(c), href: chapterAddress(bookId, c.number) })));
}
