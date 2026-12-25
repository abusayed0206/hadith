import { version } from "../package.json";
import { boot } from "./api/boot";
import { icon } from "./components/icons";
import { formatNumber, t } from "./i18n";
import { appStore } from "./state/store";

/** The day this version is published. Not the day of the build: F-Droid needs two builds of the same code to be identical. */
const RELEASED = "2026-12-26";
const MONTHS = 6;
const LATEST = "https://github.com/abusayed0206/hadith/releases/latest";

/** The app never goes online, so it cannot know about a new version. This opens the page that does, in the browser. */
const updateLink = (words: string) => `<a class="quiet" href="${LATEST}" target="_blank" rel="noopener">${icon("save")}<span>${words}</span></a>`;

export function versionLine(): string {
  const lang = appStore.get().ui_language, s = t(lang);
  // The store updates its own version
  return `<p id="version"><span>${s.version} ${formatNumber(version, lang)}</span>${boot?.store ? "" : updateLink(s.seeUpdate)}</p>`;
}

export function isOld(today: Date, released = RELEASED): boolean {
  const due = new Date(released);
  due.setMonth(due.getMonth() + MONTHS);
  return today >= due;
}

/** After half a year, until the reader closes it for this version. */
export function updateReminder(): string {
  const { ui_language, reminder_closed } = appStore.get();
  if (boot?.store || reminder_closed === version || !isOld(new Date())) return "";
  const s = t(ui_language);
  return `<div id="reminder"><p>${s.oldVersion}</p>${updateLink(s.seeUpdate)}
    <button class="tool" aria-label="${s.close}">${icon("close")}</button></div>`;
}

export { version };
