import type { Hadith } from "../api/hadith";
import { appStore } from "../state/store";
import { t } from "../i18n";
import { bindHadiths, renderHadith } from "./hadith-card";

const PAGE_SIZE = 20;

/** Hadiths from `load`, one page at a time. */
export function renderHadithList(
  container: HTMLElement,
  empty: string,
  load: (limit: number, offset: number) => Promise<Hadith[]>
): Promise<void> {
  const s = t(appStore.get().ui_language);
  const list = document.createElement("div");
  list.className = "hadith-list";
  const more = document.createElement("button");
  more.className = "btn btn-ghost load-more";
  container.replaceChildren(list, more);
  bindHadiths(list);

  let offset = 0;
  const next = async () => {
    more.disabled = true;
    more.textContent = s.loading;
    try {
      const page = await load(PAGE_SIZE, offset);
      if (!list.isConnected) return; // a newer search took over
      list.insertAdjacentHTML("beforeend", page.map(h => renderHadith(h, false)).join(""));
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
  return next();
}
