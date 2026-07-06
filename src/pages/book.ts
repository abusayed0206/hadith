import { getBookChapters, listBooks, getBookName, getBookHadithIds } from "../api/catalog";
import type { ChapterIndex } from "../api/catalog";
import { appStore } from "../state/store";
import { router } from "../router";
import { t, formatNumber } from "../i18n";

let bookChaptersCache: { bookId: number; chapters: ChapterIndex[] } | null = null;

interface ChapterDisplay {
  text: string;
  cls: string;
  isArabic: boolean;
}

function getDisplayedChapter(
  chapter: ChapterIndex,
  showAr: boolean,
  showBn: boolean,
  showEn: boolean
): ChapterDisplay | null {
  if (showBn && chapter.chapter_bn) {
    return { text: chapter.chapter_bn, cls: "font-bengali-body", isArabic: false };
  }
  if (showEn && chapter.chapter_en) {
    return { text: chapter.chapter_en, cls: "", isArabic: false };
  }
  if (showAr && chapter.chapter_ar) {
    return { text: chapter.chapter_ar, cls: "font-arabic", isArabic: true };
  }
  return null;
}

export async function renderBook(container: HTMLElement, bookId: number) {
  const state = appStore.get();
  const s = t(state.ui_language);

  // Try to get the book name from cache / API
  let bookTitle = getBookName(bookId, state.ui_language);
  try {
    await listBooks();
    bookTitle = getBookName(bookId, state.ui_language);
  } catch {}

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <div style="margin-bottom: var(--space-8); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-4);">
        <button id="back-btn" class="btn btn-ghost" style="display: flex; align-items: center; gap: var(--space-2);">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
          </svg>
          ${s.backCollections}
        </button>
        <h1 class="page-title font-bengali" style="text-align: right;">${bookTitle}</h1>
      </div>

      <div class="glass-strong" style="border-radius: var(--radius); padding: var(--space-6); border: 1px solid var(--color-border); margin-bottom: var(--space-8);">
        <div style="display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-3); justify-content: center;">
          <span style="font-size: 0.85rem; color: var(--color-text-muted);">${s.jumpToHadith}:</span>
          <span style="font-size: 0.85rem; color: var(--color-text); background: var(--color-surface-2); padding: var(--space-2) var(--space-3); border-radius: var(--radius-sm);">
            ${bookTitle}
          </span>
          <input 
            id="jump-hadith-id" 
            type="text" 
            list="jump-hadith-list"
            placeholder="${s.hadithNumberPH}" 
            class="input"
            style="max-width: 200px;"
          />
          <datalist id="jump-hadith-list"></datalist>
          <button id="jump-btn" class="btn btn-gold">
            ${s.goBtn}
          </button>
        </div>
      </div>

      <h2 class="section-heading">${s.chaptersHeading}</h2>
      
      <div id="chapters-list" style="display: flex; flex-direction: column; gap: var(--space-4);"></div>

      <div style="text-align: center; margin-top: var(--space-8);">
        <button id="chapters-load-more" class="btn btn-ghost" style="display: none; min-width: 200px;">${s.loadMore}</button>
      </div>
    </div>
  `;

  document.getElementById("back-btn")?.addEventListener("click", () => router.navigate("/"));

  // Populate hadith ID datalist for this book
  try {
    const ids = await getBookHadithIds(bookId);
    const datalist = container.querySelector<HTMLDataListElement>("#jump-hadith-list");
    if (datalist) {
      datalist.innerHTML = ids.map(id => `<option value="${id}">`).join("");
    }
  } catch {}

  const jumpInput = container.querySelector<HTMLInputElement>("#jump-hadith-id");
  const jumpBtn = container.querySelector<HTMLButtonElement>("#jump-btn");

  const doJump = () => {
    const hadithId = jumpInput?.value.trim();
    if (hadithId) {
      router.navigate("/hadith", { bookId: bookId.toString(), hadithId });
    }
  };

  jumpBtn?.addEventListener("click", doJump);
  jumpInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") doJump();
  });

  const listContainer = container.querySelector<HTMLElement>("#chapters-list");
  if (!listContainer) return;

  try {
    let chapters: ChapterIndex[];
    if (bookChaptersCache && bookChaptersCache.bookId === bookId) {
      chapters = bookChaptersCache.chapters;
    } else {
      chapters = await getBookChapters(bookId);
      bookChaptersCache = { bookId, chapters };
    }

    const validChapters = chapters.filter(ch => ch.chapter_bn !== null);

    const st = appStore.get();
    const cur = t(st.ui_language);

    if (chapters.length === 0) {
      listContainer.innerHTML = `<p style="color: var(--color-text-muted); text-align: center; padding: var(--space-8);">${cur.noHadiths}</p>`;
      return;
    }

    const CHAPTER_PAGE_SIZE = 50;
    let chapterOffset = 0;

    const renderChapterPage = () => {
      const st2 = appStore.get();
      const cur2 = t(st2.ui_language);
      const showAr2 = st2.content_languages.includes("Ar");
      const showBn2 = st2.content_languages.includes("Bn");
      const showEn2 = st2.content_languages.includes("En");

      const page = validChapters.slice(chapterOffset, chapterOffset + CHAPTER_PAGE_SIZE);
      const html = page.map((ch, idx) => {
        const actualIdx = chapterOffset + idx;
        const display = getDisplayedChapter(ch, showAr2, showBn2, showEn2);
        const name = display?.text ?? ch.chapter_bn ?? "";
        const cls = display?.cls ?? "font-bengali-body";
        const isArabic = display?.isArabic ?? false;

        return `
          <div class="glass-strong chapter-card card-hover" data-idx="${actualIdx}">
            <div style="display: flex; align-items: flex-start; gap: var(--space-4);">
              <span class="chapter-number">${formatNumber(actualIdx + 1, st2.ui_language)}</span>
              <div style="flex: 1; min-width: 0;">
                <p class="${cls}" style="color: var(--color-text); font-size: 1.15rem; line-height: 1.6; ${isArabic ? 'text-align: right; font-size: 1.35rem;' : ''}">${name}</p>
                <div style="margin-top: var(--space-3); display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); font-size: 0.85rem; color: var(--color-text-muted);">
                  <span>${cur2.hadithRange} ${formatNumber(ch.hadith_start, st2.ui_language)}-${formatNumber(ch.hadith_end, st2.ui_language)}</span>
                  <span style="color: var(--color-border);">·</span>
                  <span>${formatNumber(ch.hadith_count, st2.ui_language)} ${cur2.hadithCount}</span>
                </div>
              </div>
            </div>
          </div>
        `;
      }).join("");

      if (chapterOffset === 0) {
        listContainer.innerHTML = html;
      } else {
        listContainer.insertAdjacentHTML("beforeend", html);
      }

      listContainer.querySelectorAll<HTMLElement>(".chapter-card").forEach(card => {
        if (card.getAttribute("data-bound")) return;
        card.setAttribute("data-bound", "true");
        const idxAttr = card.getAttribute("data-idx");
        const idx = idxAttr ? parseInt(idxAttr, 10) : -1;
        const ch = validChapters[idx];
        if (!ch || !ch.chapter_bn) return;

        card.addEventListener("click", () => {
          router.navigate("/chapter", { bookId: bookId.toString(), chapter: ch.chapter_bn! });
        });
      });

      chapterOffset += page.length;

      const chaptersLoadMore = container.querySelector<HTMLButtonElement>("#chapters-load-more");
      if (chaptersLoadMore) {
        if (chapterOffset < validChapters.length) {
          chaptersLoadMore.style.display = "inline-flex";
          chaptersLoadMore.textContent = cur2.loadMore;
        } else {
          chaptersLoadMore.style.display = "none";
        }
      }
    };

    renderChapterPage();

    const chaptersLoadMore = container.querySelector<HTMLButtonElement>("#chapters-load-more");
    chaptersLoadMore?.addEventListener("click", renderChapterPage);
  } catch (err) {
    console.error(err);
    listContainer.innerHTML = `<p style="color: var(--color-error); text-align: center; padding: var(--space-8);">${s.loadError}</p>`;
  }
}
