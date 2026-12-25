import type { Hadith } from "../api/hadith";
import { appStore } from "../state/store";
import { t } from "../i18n";
import { bindHadiths, renderHadith } from "./hadith-card";

const PAGE_SIZE = 20;
let rows = 0;

/** How many hadiths the next list shows at once: as many as the reader had opened before going away. */
export function showRows(count: number) { rows = count; }

/** Hadiths from `load`, one page at a time. */
export function renderHadithList(
  container: HTMLElement,
  empty: string,
  load: (limit: number, offset: number) => Promise<Hadith[]>,
  withBook = false
): Promise<void> {
  const s = t(appStore.get().ui_language);
  const list = document.createElement("div");
  list.className = "hadith-list";
  const more = document.createElement("button");
  more.className = "button plain load-more";
  container.replaceChildren(list, more);
  bindHadiths(list);

  let offset = 0;
  const next = async () => {
    more.disabled = true;
    more.textContent = s.loading;
    try {
      const page = await load(PAGE_SIZE, offset);
      if (!list.isConnected) return; // a newer search took over
      list.insertAdjacentHTML("beforeend", page.map(h => renderHadith(h, false, withBook)).join(""));
      offset += page.length;
      if (!offset) list.innerHTML = `<p class="empty">${empty}</p>`;
      more.hidden = page.length < PAGE_SIZE;
      more.textContent = s.loadMore;
    } catch (err) {
      console.error(err);
      more.textContent = s.loadError;
    }
    more.disabled = false;
  };
  more.addEventListener("click", next);
  const wanted = rows;
  return next().then(async () => {
    while (offset < wanted && !more.hidden && list.isConnected) {
      const before = offset;
      await next();
      if (offset === before) break;
    }
  });
}
