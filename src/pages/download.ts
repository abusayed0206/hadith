import { invoke } from "@tauri-apps/api/core";
import { t } from "../i18n";
import { appStore } from "../state/store";

export async function renderDownload(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <div class="page-container" style="max-width: 600px; margin: 0 auto;">
        <div class="page-header" style="text-align: center; margin-bottom: var(--space-8);">
          <h1 class="page-title font-bengali" style="font-size: 2.5rem; font-weight: 700; color: var(--color-gold); margin-bottom: var(--space-2);">${s.downloadTitle}</h1>
          <p class="page-subtitle" style="font-size: 1.1rem; color: var(--color-text-muted);">${s.downloadSubtitle}</p>
        </div>
        <div class="content-box glass" style="padding: var(--space-8); border-radius: var(--radius-xl);">
          <p class="font-bengali" style="font-size: 1.05rem; line-height: 1.8; color: var(--color-text); margin-bottom: var(--space-6);">${s.downloadDesc}</p>
          <div style="display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-6); padding: var(--space-4); background: var(--color-surface-2); border-radius: var(--radius);">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color: var(--color-gold); flex-shrink: 0;">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            <span style="color: var(--color-text-muted); font-size: 0.9rem;">${s.downloadSize}</span>
          </div>
          <button id="download-btn" class="btn btn-gold" style="width: 100%; justify-content: center; padding: var(--space-4); font-size: 1rem;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
              <polyline points="7 10 12 15 17 10"></polyline>
              <line x1="12" y1="15" x2="12" y2="3"></line>
            </svg>
            ${s.downloadBtn}
          </button>
          <div id="download-status" style="text-align: center; margin-top: var(--space-4); display: none;"></div>
        </div>
        <div class="content-box glass" style="padding: var(--space-6); border-radius: var(--radius-xl); margin-top: var(--space-6); border-left: 3px solid var(--color-gold);">
          <h3 class="font-bengali" style="font-size: 1.2rem; color: var(--color-gold); margin-bottom: var(--space-3);">${s.downloadThanks}</h3>
          <p class="font-bengali" style="color: var(--color-text-muted); line-height: 1.7; font-size: 0.95rem;">${s.downloadThanksDesc}</p>
        </div>
      </div>
    </div>
  `;

  const downloadBtn = container.querySelector<HTMLButtonElement>("#download-btn");
  const statusDiv = container.querySelector<HTMLElement>("#download-status");

  downloadBtn?.addEventListener("click", async () => {
    if (downloadBtn) downloadBtn.disabled = true;
    if (statusDiv) {
      statusDiv.style.display = "block";
      statusDiv.innerHTML = `<span style="color: var(--color-text-muted);">${s.loading}</span>`;
    }
    try {
      const saved = await invoke<boolean>("download_database");
      if (statusDiv) {
        statusDiv.innerHTML = saved
          ? `<span style="color: var(--color-success); font-weight: bold;">${s.downloadSuccess}</span>`
          : s.downloadCancelled;
      }
    } catch (err) {
      console.error(err);
      if (statusDiv) {
        statusDiv.innerHTML = `<span style="color: var(--color-error);">${s.downloadError}</span>`;
      }
    } finally {
      if (downloadBtn) downloadBtn.disabled = false;
    }
  });
}
