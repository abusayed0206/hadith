import { getHadithDetail } from "../api/hadith";
import { getBookName, listBooks } from "../api/catalog";
import { appStore } from "../state/store";
import { renderHadithDetailHTML, attachCopyButtons } from "../components/hadith-card";
import { router } from "../router";
import { t, formatNumber } from "../i18n";

export async function renderHadithDetail(container: HTMLElement, bookId: number, hadithId: number) {
  const state = appStore.get();
  const s = t(state.ui_language);

  // Ensure books cache is populated so getBookName works
  try { await listBooks(); } catch {}

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <div style="margin-bottom: var(--space-6); display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: var(--space-4);">
        <button id="back-to-book-btn" class="btn btn-ghost" style="display: flex; align-items: center; gap: var(--space-2);">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18"/>
          </svg>
          ${s.backBook}
        </button>
        <div style="display: flex; gap: var(--space-2);">
          <span style="font-size: 0.85rem; color: var(--color-text-muted); background: var(--color-surface-2); padding: var(--space-1) var(--space-3); border-radius: var(--radius-full);">
            ${getBookName(bookId, state.ui_language)}
          </span>
          <span style="font-size: 0.85rem; font-weight: bold; color: var(--color-gold); background: var(--color-gold-dim); padding: var(--space-1) var(--space-3); border-radius: var(--radius-full);">
            ${s.hadith} ${formatNumber(hadithId, state.ui_language)}
          </span>
        </div>
      </div>
      
      <div id="hadith-detail-content">
        <div class="glass-strong" style="border-radius: var(--radius); padding: var(--space-6); border: 1px solid var(--color-border);">
          <div style="display: flex; flex-direction: column; gap: var(--space-4);">
            <div style="height: 20px; background: var(--color-surface-2); border-radius: var(--radius-sm); width: 30%;"></div>
            <div style="height: 60px; background: var(--color-surface-2); border-radius: var(--radius-sm);"></div>
            <div style="height: 16px; background: var(--color-surface-2); border-radius: var(--radius-sm); width: 85%;"></div>
            <div style="height: 16px; background: var(--color-surface-2); border-radius: var(--radius-sm); width: 70%;"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("back-to-book-btn")?.addEventListener("click", () => {
    router.navigate("/book", { id: bookId.toString() });
  });

  const contentContainer = container.querySelector<HTMLElement>("#hadith-detail-content");
  if (!contentContainer) return;

  let unsubscribe: (() => void) | null = null;

  const loadData = async () => {
    try {
      const detail = await getHadithDetail(bookId, hadithId);
      contentContainer.innerHTML = renderHadithDetailHTML(detail);
      attachCopyButtons(contentContainer);
    } catch (err) {
      console.error(err);
      contentContainer.innerHTML = `
        <div class="glass-strong" style="border-radius: var(--radius); padding: var(--space-6); border: 1px solid var(--color-error); text-align: center;">
          <p style="color: var(--color-error); font-size: 1.1rem; font-weight: bold; margin-bottom: var(--space-2);">
            ${s.loadError}
          </p>
          <p style="color: var(--color-text-muted);">${getBookName(bookId, state.ui_language)} • ${s.hadith} ${formatNumber(hadithId, state.ui_language)}</p>
        </div>
      `;
    }
  };

  // Subscribe to state changes (bangla_source, content_languages) to re-render
  // Use a flag to avoid re-rendering on ui_language or theme changes (those don't need a new fetch)
  let prevBanglaSource = appStore.get().bangla_source;
  let prevContentLangs = JSON.stringify(appStore.get().content_languages);

  unsubscribe = appStore.subscribe((st) => {
    const newSource = st.bangla_source;
    const newLangs = JSON.stringify(st.content_languages);
    if (newSource !== prevBanglaSource || newLangs !== prevContentLangs) {
      prevBanglaSource = newSource;
      prevContentLangs = newLangs;
      loadData();
    }
  });

  // Cleanup subscription when navigating away
  router.subscribe(() => {
    if (unsubscribe) {
      unsubscribe();
      unsubscribe = null;
    }
  });

  await loadData();
}
