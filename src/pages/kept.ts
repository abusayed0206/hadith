import { getHadiths } from "../api/hadith";
import { renderHadithList } from "../components/hadith-list";
import { t } from "../i18n";
import { showTitle } from "../shell";
import { appStore } from "../state/store";

export async function renderKept(container: HTMLElement) {
  const { ui_language, saved } = appStore.get();
  const s = t(ui_language);
  showTitle(s.appTitle);
  container.innerHTML = `<div class="page"><h1 class="sr-only">${s.keptHadiths}</h1><div id="kept"></div></div>`;
  await renderHadithList(container.querySelector("#kept")!, s.noKept, (limit, offset) => getHadiths(saved, limit, offset), true);
}
