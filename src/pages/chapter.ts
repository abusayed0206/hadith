import { getChapterHadiths, listBooks, getBookName } from "../api/catalog";
import type { SearchResult } from "../api/hadith";
import { appStore } from "../state/store";
import { router } from "../router";
import { t, formatNumber } from "../i18n";

const PAGE_SIZE = 20;

let chapterHadithsCache: { bookId: number; chapterBn: string; hadiths: SearchResult[]; allLoaded: boolean } | null = null;

interface ChapterDisplay {
  text: string;
  cls: string;
  isArabic: boolean;
}

function getDisplayedChapter(
  r: SearchResult,
  showAr: boolean,
  showBn: boolean,
  showEn: boolean
): ChapterDisplay | null {
  if (showBn && r.chapter_bn) {
    return { text: r.chapter_bn, cls: "font-bengali-body", isArabic: false };
  }
  if (showEn && r.chapter_en) {
    return { text: r.chapter_en, cls: "", isArabic: false };
  }
  if (showAr && r.chapter_ar) {
    return { text: r.chapter_ar, cls: "font-arabic", isArabic: true };
  }
  return null;
}

export async function renderChapter(container: HTMLElement, bookId: number, chapterBn: string) {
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
          ${s.backToChapters}
        </button>
        <h1 class="page-title font-bengali" style="text-align: right;">
          <span style="color: var(--color-text-muted); font-size: 0.85rem; display: block; margin-bottom: var(--space-1);">${bookTitle}</span>
          <span id="chapter-header-name">${chapterBn}</span>
        </h1>
      </div>
      
      <div id="hadith-list" style="display: flex; flex-direction: column; gap: var(--space-4);"></div>
      
      <div style="text-align: center; margin-top: var(--space-8);">
        <button id="load-more-btn" class="btn btn-ghost" style="display: none; min-width: 200px;">
          ${s.loadMore}
        </button>
      </div>
    </div>
  `;

  document.getElementById("back-btn")?.addEventListener("click", () => {
    router.navigate("/book", { id: bookId.toString() });
  });

  const listContainer = container.querySelector<HTMLElement>("#hadith-list");
  const loadMoreBtn = container.querySelector<HTMLButtonElement>("#load-more-btn");
  const chapterHeaderName = container.querySelector<HTMLElement>("#chapter-header-name");
  if (!listContainer || !loadMoreBtn) return;

  const isCached = chapterHadithsCache && chapterHadithsCache.bookId === bookId && chapterHadithsCache.chapterBn === chapterBn;

  let offset = 0;
  let loading = false;
  let chapterNameSet = false;

  const renderHadiths = (results: SearchResult[], append: boolean) => {
    const st = appStore.get();
    const cur = t(st.ui_language);
    const showAr = st.content_languages.includes("Ar");
    const showBn = st.content_languages.includes("Bn");
    const showEn = st.content_languages.includes("En");

    // Set chapter header from first result if available
    if (!chapterNameSet && chapterHeaderName && results.length > 0) {
      const chapter = getDisplayedChapter(results[0], showAr, showBn, showEn);
      if (chapter) {
        chapterHeaderName.className = chapter.cls;
        chapterHeaderName.textContent = chapter.text;
        if (chapter.isArabic) {
          chapterHeaderName.style.direction = "rtl";
          chapterHeaderName.style.fontSize = "1.35rem";
        }
      }
      chapterNameSet = true;
    }

    const html = results.map(r => {
      return `
        <div class="glass-strong card-hover" data-hadith-id="${r.hadith_id}">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--space-4); padding-bottom: var(--space-3); border-bottom: 1px solid var(--color-border);">
            <span style="font-size: 0.85rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 1px;">${getBookName(r.book_id, st.ui_language)}</span>
            <div style="display: flex; gap: var(--space-2); align-items: center;">
              ${r.status_bn ? `<span style="display: inline-block; background: var(--color-green-dim); color: var(--color-green-light); font-size: 0.72rem; padding: var(--space-1) var(--space-3); border-radius: var(--radius-full); font-weight: bold;">${r.status_bn}</span>` : ""}
              <span style="font-size: 0.85rem; font-weight: bold; color: var(--color-gold); background: var(--color-gold-dim); padding: var(--space-1) var(--space-3); border-radius: var(--radius-full);">${cur.hadith} ${formatNumber(r.hadith_id, st.ui_language)}</span>
            </div>
          </div>
          ${showAr && r.arabic_text ? `<p class="font-arabic" style="font-size: 1.4rem; text-align: right; line-height: 2.2; margin-bottom: var(--space-4); color: var(--color-text);">${r.arabic_text}</p>` : ""}
          ${r.narrator_bn ? `<p class="font-bengali-body" style="color: var(--color-text-muted); font-style: italic; margin-bottom: var(--space-3); font-size: 0.85rem;">${r.narrator_bn} ${cur.narrator}:</p>` : ""}
          ${showBn && r.bangla_text ? `<p class="font-bengali-body" style="color: var(--color-text); line-height: 1.9; margin-bottom: var(--space-2); font-size: 1rem;">${r.bangla_text}</p>` : ""}
          ${showEn && r.english_text ? `<p style="color: var(--color-text-muted); font-size: 1rem; line-height: 1.7;">${r.english_text}</p>` : ""}
          ${showBn && !r.bangla_text ? `
            <div style="margin-top: var(--space-4); padding: var(--space-3); background: var(--color-gold-dim); border-radius: var(--radius-sm); text-align: center;">
              <p style="font-size: 0.85rem; color: var(--color-gold);">${cur.noBangla}</p>
            </div>
          ` : ""}
        </div>
      `;
    }).join("");

    if (append) {
      listContainer.insertAdjacentHTML("beforeend", html);
    } else {
      listContainer.innerHTML = html;
    }

    listContainer.querySelectorAll("div[data-hadith-id]").forEach(c => {
      c.addEventListener("click", () => {
        const hId = c.getAttribute("data-hadith-id");
        if (hId) router.navigate("/hadith", { bookId: bookId.toString(), hadithId: hId });
      });
    });
  };

  const loadPage = async () => {
    if (loading) return;
    loading = true;
    loadMoreBtn.textContent = s.loading;

    try {
      const results = await getChapterHadiths(bookId, chapterBn, PAGE_SIZE, offset);

      if (results.length === 0) {
        loadMoreBtn.style.display = "none";
        if (offset === 0) {
          listContainer.innerHTML = `<p style="color: var(--color-text-muted); text-align: center; padding: var(--space-8);">${s.noHadiths}</p>`;
        }
        loading = false;
        return;
      }

      if (chapterHadithsCache) {
        chapterHadithsCache.hadiths.push(...results);
        if (results.length < PAGE_SIZE) {
          chapterHadithsCache.allLoaded = true;
        }
      }

      renderHadiths(results, offset > 0);

      offset += results.length;
      if (results.length < PAGE_SIZE) {
        loadMoreBtn.style.display = "none";
      } else {
        loadMoreBtn.style.display = "inline-flex";
        loadMoreBtn.textContent = s.loadMore;
      }
    } catch (err) {
      console.error(err);
      loadMoreBtn.textContent = s.loadError;
    } finally {
      loading = false;
    }
  };

  loadMoreBtn.addEventListener("click", loadPage);

  if (isCached && chapterHadithsCache) {
    renderHadiths(chapterHadithsCache.hadiths, false);
    offset = chapterHadithsCache.hadiths.length;
    if (chapterHadithsCache.allLoaded) {
      loadMoreBtn.style.display = "none";
    } else {
      loadMoreBtn.style.display = "inline-flex";
      loadMoreBtn.textContent = s.loadMore;
    }
  } else {
    chapterHadithsCache = { bookId, chapterBn, hadiths: [], allLoaded: false };
    loadPage();
  }
}
