import { invoke } from "@tauri-apps/api/core";
import { icon } from "../components/icons";
import { t } from "../i18n";
import { isPhone } from "../platform";
import { showTitle } from "../shell";
import { appStore } from "../state/store";

const repositories = ["fawazahmed0/hadith-api", "AhmedBaset/hadith-json", "mhashim6/Open-Hadith-Data"];

export function renderAbout(container: HTMLElement) {
  const s = t(appStore.get().ui_language);
  showTitle(s.aboutTitle);
  const link = (address: string) => `<a href="https://${address}" target="_blank" rel="noopener">${address.replace("github.com/", "")}</a>`;
  container.innerHTML = `
    <div class="page about">
      <h1 class="in-bar">${s.aboutTitle}</h1>
      <dl id="made-by">
        <div><dt>${s.madeBy}</dt><dd><strong>Sayed</strong> ${link("sayed.app")}</dd></div>
        <div><dt>${s.sourceCode}</dt><dd>${link("github.com/abusayed0206/hadith")}</dd></div>
        <div><dt>${s.privacy}</dt><dd>${link("hadith.sayed.app/privacy")}</dd></div>
      </dl>
      <section><h2>${s.aboutData}</h2><p>${s.aboutDataDesc}</p><p>${link("hadith.sayed.app/data")}</p></section>
      <section id="credits"><h2>${s.credits}</h2>
        <p><strong>${s.ackIf}</strong><br />${s.ackIfDesc}</p>
        <p><strong>GitHub</strong><br />${repositories.map(r => link(`github.com/${r}`)).join("<br />")}</p></section>
      ${isPhone ? "" : `<section id="download"><h2>${s.downloadTitle}</h2><p>${s.downloadDesc} ${s.downloadSize}</p>
        <button class="button">${icon("save")}<span>${s.downloadBtn}</span></button><p role="status"></p></section>`}
    </div>`;

  // The save window needs a normal file path, which phones do not give
  const button = container.querySelector<HTMLButtonElement>("#download button");
  const status = container.querySelector("#download [role=status]");
  button?.addEventListener("click", async () => {
    button.disabled = true;
    status!.textContent = s.loading;
    try {
      status!.textContent = (await invoke<boolean>("download_database")) ? s.downloadSuccess : s.downloadCancelled;
    } catch (err) {
      console.error(err);
      status!.textContent = s.downloadError;
    }
    button.disabled = false;
  });
}
