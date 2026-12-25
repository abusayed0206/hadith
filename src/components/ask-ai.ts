import { t } from "../i18n";
import { appStore } from "../state/store";
import { esc } from "./hadith-card";
import { icon } from "./icons";

const SITE = "https://hadith.sayed.app/ai";

export const AI_PAGE = `${SITE}?assistant`;

/** The AI page of the website, or one hadith there. `?assistant` opens the assistant if the website has it switched on. */
function askAddress(question = "", page = SITE): string {
  const address = new URL(page);
  address.search = question ? `?assistant=${encodeURIComponent(question)}` : "?assistant";
  return address.href;
}

export const askLink = (question = "", page = SITE) =>
  `<a class="quiet ask-ai" href="${esc(askAddress(question, page))}" target="_blank" rel="noopener">${icon("ai")}<span>${t(appStore.get().ui_language).askAi}</span></a>`;
