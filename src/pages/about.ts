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
  const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  container.innerHTML = `
    <div class="page about">
      <h1>${s.aboutTitle}</h1>
      <section><h2>${s.aboutData}</h2><p>${s.aboutDataDesc}</p><p>${link("https://hadith.sayed.app/data", "hadith.sayed.app/data")}</p></section>
      <section id="credits"><h2>${s.credits}</h2>
        <p><strong>${s.ackIf}</strong><br />${s.ackIfDesc}</p>
        <p><strong>GitHub</strong><br />${repositories.map(r => link(`https://github.com/${r}`, r)).join("<br />")}</p></section>
      <section><h2>${s.developer}</h2>
        <div class="developer"><img src="/images/sayed.avif" alt="" width="72" height="72" /><p><strong>${s.devName}</strong><br />${s.devRole}</p></div>
        <p>${s.devBio}</p>
        <p class="links">${[
          ["https://sayed.dev", s.personalWebsite], ["https://sayed.app", s.appCatalog], ["https://link.sayed.app/linkedin", s.linkedin],
          ["https://link.sayed.app/github", s.github], ["https://sayed.dev/contact", s.contact],
        ].map(([href, text]) => link(href, text)).join("")}</p></section>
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
