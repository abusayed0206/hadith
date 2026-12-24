import { t } from "../i18n";
import { appStore } from "../state/store";

const repositories = ["fawazahmed0/hadith-api", "AhmedBaset/hadith-json", "mhashim6/Open-Hadith-Data"];

export function renderAck(container: HTMLElement) {
  const s = t(appStore.get().ui_language);
  const card = (title: string, text: string) =>
    `<div class="ack-card"><h3 class="ack-card-title">${title}</h3><p class="ack-card-desc">${text}</p></div>`;
  container.innerHTML = `
    <div class="container page">
      <div class="page-container">
        <div class="page-header"><h1 class="page-title">${s.ackTitle}</h1></div>
        <div class="content-box glass">
          ${card(s.ackIf, s.ackIfDesc)}
          ${card("GitHub", repositories.map(r => `<a href="https://github.com/${r}" target="_blank">${r}</a>`).join("<br />"))}
          ${card(s.aboutData, `${s.aboutDataDesc} <a href="https://hadith.sayed.app/data" target="_blank">hadith.sayed.app/data</a>`)}
        </div>
      </div>
    </div>`;
}
