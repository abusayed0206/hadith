import { getBookChapters, getBookName, getChapterHadiths } from "../api/catalog";
import { esc } from "../components/hadith-card";
import { renderHadithList } from "../components/hadith-list";
import { appStore } from "../state/store";
import { router } from "../router";
import { t } from "../i18n";

/** `chapter` is null for a book without chapters. */
export async function renderChapter(container: HTMLElement, bookId: string, chapter: number | null) {
  const lang = appStore.get().ui_language;
  const s = t(lang);
  container.innerHTML = `
    <div class="container page">
      <div class="page-top">
        <button id="back-btn" class="btn btn-ghost">← ${s.backToChapters}</button>
        <h1 class="page-title">
          <span class="page-over">${esc(getBookName(bookId, lang))}</span>
          <span id="chapter-name"></span>
        </h1>
      </div>
      <div id="hadiths"></div>
    </div>`;
  container.querySelector("#back-btn")!.addEventListener("click", () => router.navigate("/book", { id: bookId }));

  const name = container.querySelector("#chapter-name")!;
  getBookChapters(bookId).then(chapters => {
    const found = chapters.find(c => c.number === chapter);
    name.textContent = (lang === "Bn" ? found?.name_bn : found?.name_en) ?? "";
  }, console.error);
  await renderHadithList(container.querySelector("#hadiths")!, s.noHadiths, (limit, offset) =>
    getChapterHadiths(bookId, chapter, limit, offset));
}
