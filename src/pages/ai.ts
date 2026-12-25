import { AI_PAGE } from "../components/ask-ai";
import { icon } from "../components/icons";
import { t } from "../i18n";
import { showTitle } from "../shell";
import { appStore } from "../state/store";

const MCP = "https://hadith.sayed.app/mcp";

export function renderAi(container: HTMLElement) {
  const s = t(appStore.get().ui_language);
  showTitle(s.aiTitle);
  const copy = (text: string) => `
    <div class="copy-line"><code>${text}</code>
      <button class="quiet" data-copy="${text}">${icon("copy")}<span>${s.copyBtn}</span></button></div>`;
  container.innerHTML = `
    <div class="page about">
      <h1 class="in-bar">${s.aiTitle}</h1>
      <section>
        <h2>${s.askAi}</h2>
        <p>${s.askAiDesc}</p>
        <p><a class="button" href="${AI_PAGE}" target="_blank" rel="noopener">${s.openPage}</a></p>
        <p class="hadith-note">${s.askAiNote}</p>
      </section>
      <section id="mcp">
        <h2>${s.mcpTitle}</h2>
        <p>${s.mcpDesc}</p>
        ${copy(MCP)}
        <h3>Claude</h3><p>${s.mcpClaude}</p>
        <h3>ChatGPT</h3><p>${s.mcpChatGpt}</p>
        <h3>Cursor, VS Code</h3><p>${s.mcpEditors}</p>
        ${copy(`npx add-mcp ${MCP}`)}
      </section>
    </div>`;
  container.querySelector("#mcp")!.addEventListener("click", async e => {
    const button = (e.target as HTMLElement).closest<HTMLElement>("[data-copy]");
    if (!button) return;
    const words = button.querySelector("span")!;
    words.textContent = await navigator.clipboard.writeText(button.dataset.copy!).then(() => s.copied, () => s.copyFailed);
    setTimeout(() => { words.textContent = s.copyBtn; }, 2000);
  });
}
