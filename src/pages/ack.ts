import { t } from "../i18n";
import { appStore } from "../state/store";

export function renderAck(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title font-bengali">${s.ackTitle}</h1>
          <p class="page-subtitle">${s.ackSubtitle}</p>
        </div>
        <div class="content-box glass">
          <p class="font-bengali" style="margin-bottom: var(--space-6); color: var(--color-text-muted); font-size: 1rem; line-height: 1.7;">${s.ackIntro}</p>
          <div class="ack-card">
            <h3 class="ack-card-title font-bengali">${s.ackIf}</h3>
            <p class="ack-card-desc font-bengali">${s.ackIfDesc}</p>
          </div>
          <div class="ack-card">
            <h3 class="ack-card-title font-bengali">${s.ackTech}</h3>
            <p class="ack-card-desc font-bengali">${s.ackTechDesc}</p>
          </div>
        </div>
      </div>
    </div>
  `;
}
