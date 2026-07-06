import { t } from "../i18n";
import { appStore } from "../state/store";

export function renderAbout(container: HTMLElement) {
  const state = appStore.get();
  const s = t(state.ui_language);

  container.innerHTML = `
    <div class="container" style="padding-top: var(--space-8); padding-bottom: var(--space-12);">
      <div class="page-container">
        <div class="page-header">
          <h1 class="page-title font-bengali">${s.aboutTitle}</h1>
          <p class="page-subtitle">${s.aboutSubtitle}</p>
        </div>
        <div class="content-box glass">
          <div style="display: flex; flex-direction: column; align-items: center; text-align: center;">
            <div style="width: 100px; height: 100px; border-radius: 50%; background: var(--color-gold-dim); display: flex; align-items: center; justify-content: center; margin-bottom: var(--space-4); border: 2px solid var(--color-gold); overflow: hidden; box-shadow: var(--shadow-glow);">
              <img src="/images/sayed.avif" alt="Sayed" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\\'http://www.w3.org/2000/svg\\' viewBox=\\'0 0 24 24\\' fill=\\'none\\' stroke=\\'%23c9a227\\' stroke-width=\\'2\\'><path d=\\'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2\\'/><circle cx=\\'12\\' cy=\\'7\\' r=\\'4\\'/></svg>'">
            </div>
            <h2 style="font-size: 1.15rem; font-weight: 700; color: var(--color-text);">${s.devName}</h2>
            <p style="font-size: 0.85rem; color: var(--color-text-muted); margin-bottom: var(--space-6);">${s.devRole}</p>
            <p class="font-bengali" style="font-size: 1rem; line-height: 1.8; color: var(--color-text); margin-bottom: var(--space-8); max-width: 90%;">${s.devBio}</p>
            <div style="display: grid; grid-template-columns: 1fr; gap: var(--space-4); width: 100%;">
              <a href="https://sayed.page" target="_blank" rel="noopener noreferrer" class="dev-link glass">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path><path d="M2 12h20"></path></svg>
                ${s.personalWebsite}
              </a>
              <a href="https://sayed.app" target="_blank" rel="noopener noreferrer" class="dev-link glass">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"></rect><rect width="7" height="7" x="14" y="3" rx="1"></rect><rect width="7" height="7" x="14" y="14" rx="1"></rect><rect width="7" height="7" x="3" y="14" rx="1"></rect></svg>
                ${s.appCatalog}
              </a>
              <a href="https://link.sayed.app/linkedin" target="_blank" rel="noopener noreferrer" class="dev-link glass">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"></path><rect width="4" height="12" x="2" y="9"></rect><circle cx="4" cy="4" r="2"></circle></svg>
                ${s.linkedin}
              </a>
              <a href="https://link.sayed.app/github" target="_blank" rel="noopener noreferrer" class="dev-link glass">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.2c3-.3 6-1.5 6-6.5 0-1.4-.5-2.5-1.5-3.4.1-.4.5-1.6-.1-3.4 0 0-1.2-.4-3.8 1.4a12.8 12.8 0 0 0-7 0C6.2 1.2 5 1.6 5 1.6c-.6 1.8-.2 3-.1 3.4-1 .9-1.5 2-1.5 3.4 0 5 3 6.2 6 6.5-.4.4-.8 1-.9 1.9-.9.4-3.2 1.2-4.5-1.2 0 0-.8-1.5-2.2-1.6 0 0-1.3 0-1.8.7.6.1 1.2.5 1.6 1.3 0 0 .9 2.6 3 1.9V22"></path></svg>
                ${s.github}
              </a>
              <a href="https://sayed.page/contact" target="_blank" rel="noopener noreferrer" class="dev-link glass">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                ${s.contact}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
