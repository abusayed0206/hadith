import { HadithDetail, BanglaIslamicFoundation } from "../api/hadith";
import { getBookName } from "../api/catalog";
import { appStore } from "../state/store";
import { t, formatNumber, UILang } from "../i18n";

function renderContentLanguageFallback(msg: string): string {
  return `
    <div style="margin-top: var(--space-4); padding: var(--space-4); border: 1px dashed var(--color-border-gold); border-radius: var(--radius-sm); text-align: center;">
      <p style="color: var(--color-text-muted); font-size: 0.9rem;">${msg}</p>
    </div>
  `;
}

function renderArabicBlock(arabic_text: string | null | undefined, uiLang: UILang): string {
  if (!arabic_text) return "";
  return `
    <div style="position: relative; margin-bottom: var(--space-4);">
      <button class="copy-btn" data-copy-text="${arabic_text.replace(/"/g, '&quot;')}" style="position: absolute; top: 0; right: 0; background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 4px 8px; cursor: pointer; color: var(--color-text-muted); font-size: 0.75rem; display: flex; align-items: center; gap: 4px; transition: all 0.2s;" onmouseover="this.style.borderColor='var(--color-gold)'; this.style.color='var(--color-gold)';" onmouseout="this.style.borderColor='var(--color-border)'; this.style.color='var(--color-text-muted)';">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
        <span class="copy-label">${t(uiLang).copyBtn}</span>
      </button>
      <p class="font-arabic" style="font-size: 1.5rem; text-align: right; line-height: 2.4; color: var(--color-text); margin-bottom: var(--space-4); padding-top: 28px;">${arabic_text}</p>
    </div>
  `;
}

function renderIfBlock(
  bi: BanglaIslamicFoundation,
  s: ReturnType<typeof t>
): string {
  let content = "";

  // Chapter badge — always present in IF (all 3 languages)
  if (bi.chapter_bn || bi.chapter_ar || bi.chapter_en) {
    const chapterLabel = bi.chapter_bn ?? bi.chapter_en ?? bi.chapter_ar ?? "";
    content += `
      <div style="margin-bottom: var(--space-4); padding: var(--space-3) var(--space-4); background: var(--color-gold-dim); border-radius: var(--radius-sm);">
        <span style="font-size: 0.72rem; color: var(--color-gold); font-weight: bold; text-transform: uppercase; letter-spacing: 1px;">${s.chapter}</span>
        <p class="font-bengali-body" style="color: var(--color-text); margin-top: 4px; line-height: 1.5;">${chapterLabel}</p>
      </div>
    `;
  }

  // Narrator
  if (bi.narrator_bn) {
    content += `<p class="font-bengali-body" style="color: var(--color-text-muted); font-style: italic; margin-bottom: var(--space-3);">${bi.narrator_bn} ${s.narrator}:</p>`;
  }

  // Bangla text
  if (bi.bangla_text) {
    content += `
      <div style="position: relative;">
        <button class="copy-btn" data-copy-text="${bi.bangla_text.replace(/"/g, '&quot;')}" style="position: absolute; top: -4px; right: 0; background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 4px 8px; cursor: pointer; color: var(--color-text-muted); font-size: 0.75rem; display: flex; align-items: center; gap: 4px; transition: all 0.2s;" onmouseover="this.style.borderColor='var(--color-gold)'; this.style.color='var(--color-gold)';" onmouseout="this.style.borderColor='var(--color-border)'; this.style.color='var(--color-text-muted)';">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
          <span class="copy-label">${s.copyBtn}</span>
        </button>
        <p class="font-bengali-body" style="font-size: 1.1rem; line-height: 2.1; color: var(--color-text); margin-bottom: var(--space-4); padding-top: 24px;">${bi.bangla_text}</p>
      </div>
    `;
  } else {
    content += renderContentLanguageFallback(s.noBangla);
  }

  // Note
  if (bi.note) {
    content += `
      <div style="margin-top: var(--space-4); padding: var(--space-4); background: rgba(201,162,39,0.08); border-left: 3px solid var(--color-gold); border-radius: 0 var(--radius-sm) var(--radius-sm) 0;">
        <strong style="color: var(--color-gold); font-size: 0.82rem;">${s.note}:</strong>
        <p class="font-bengali-body" style="color: var(--color-text-muted); margin-top: 4px;">${bi.note}</p>
      </div>
    `;
  }

  return content;
}

function renderEnglishBlock(
  core: { english_text?: string | null; english_narrator?: string | null },
  noEnglishMsg: string,
  copyLabel: string
): string {
  if (!core.english_text) return renderContentLanguageFallback(noEnglishMsg);
  let content = "";
  if (core.english_narrator) {
    content += `<p style="color: var(--color-text-muted); font-style: italic; margin-bottom: var(--space-3); font-size: 0.95rem;">Narrated by <strong>${core.english_narrator}</strong>:</p>`;
  }
  content += `
    <div style="position: relative;">
      <button class="copy-btn" data-copy-text="${core.english_text.replace(/"/g, '&quot;')}" style="position: absolute; top: -4px; right: 0; background: var(--color-surface-2); border: 1px solid var(--color-border); border-radius: var(--radius-sm); padding: 4px 8px; cursor: pointer; color: var(--color-text-muted); font-size: 0.75rem; display: flex; align-items: center; gap: 4px; transition: all 0.2s;" onmouseover="this.style.borderColor='var(--color-gold)'; this.style.color='var(--color-gold)';" onmouseout="this.style.borderColor='var(--color-border)'; this.style.color='var(--color-text-muted)';">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
        <span class="copy-label">${copyLabel}</span>
      </button>
      <p style="font-size: 1.05rem; line-height: 1.9; color: var(--color-text); padding-top: 24px;">${core.english_text}</p>
    </div>
  `;
  return content;
}

function sectionDivider(label: string): string {
  return `
    <div style="margin-bottom: var(--space-4); display: flex; align-items: center; gap: var(--space-3);">
      <div style="height: 1px; flex: 1; background: var(--color-border);"></div>
      <span style="font-size: 0.72rem; color: var(--color-text-dimmed); text-transform: uppercase; letter-spacing: 1px;">${label}</span>
      <div style="height: 1px; flex: 1; background: var(--color-border);"></div>
    </div>
  `;
}

export function renderHadithDetailHTML(detail: HadithDetail): string {
  const state = appStore.get();
  const s = t(state.ui_language);
  const showAr = state.content_languages.includes("Ar");
  const showBn = state.content_languages.includes("Bn");
  const showEn = state.content_languages.includes("En");
  const { core, bangla_if } = detail;

  let html = `
    <div class="glass-strong" style="border-radius: var(--radius); border: 1px solid var(--color-border); overflow: hidden; margin-bottom: var(--space-6);">
      <div style="background: var(--color-surface-2); padding: var(--space-4) var(--space-6); display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--color-border);">
        <span style="font-size: 0.78rem; color: var(--color-text-muted); text-transform: uppercase; letter-spacing: 1px;">${getBookName(core.book_id, state.ui_language)}</span>
        <div style="display: flex; gap: var(--space-2); align-items: center;">
          ${bangla_if?.status_bn ? `<span style="display: inline-block; background: var(--color-green-dim); color: var(--color-green-light); font-size: 0.72rem; padding: 2px 10px; border-radius: var(--radius-full); font-weight: bold;">${bangla_if.status_bn}</span>` : ""}
          <span style="font-size: 0.88rem; font-weight: bold; color: var(--color-gold); background: var(--color-gold-dim); padding: 4px 16px; border-radius: var(--radius-full);">${s.hadith} ${formatNumber(core.hadith_id, state.ui_language)}</span>
        </div>
      </div>
      <div style="padding: var(--space-8);">
  `;

  const sections: string[] = [];

  // Bangla (Islamic Foundation only) - always first
  if (showBn) {
    let bnContent: string;
    if (bangla_if) {
      bnContent = renderIfBlock(bangla_if, s);
    } else {
      bnContent = renderContentLanguageFallback(s.noBangla);
    }

    sections.push(showAr
      ? `<div>${sectionDivider(s.banglaLabel)}${bnContent}</div>`
      : bnContent
    );
  }

  // Arabic - after Bangla
  if (showAr || (!showAr && !showBn && !showEn)) {
    sections.push(renderArabicBlock(core.arabic_text, state.ui_language));
  }

  // ── English ───────────────────────────────────────────────────────────────
  if (showEn) {
    const enContent = renderEnglishBlock(core, s.noEnglish, s.copyBtn);
    sections.push((showAr || showBn)
      ? `<div>${sectionDivider(s.englishLabel)}${enContent}</div>`
      : enContent
    );
  }

  html += sections.join(`<div style="margin: var(--space-6) 0;"></div>`);
  html += `</div></div>`;
  return html;
}

export function attachCopyButtons(container: HTMLElement): void {
  container.querySelectorAll<HTMLButtonElement>(".copy-btn").forEach(btn => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const text = btn.getAttribute("data-copy-text");
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        const label = btn.querySelector(".copy-label");
        if (label) {
          const original = label.textContent;
          const state = appStore.get();
          label.textContent = t(state.ui_language).copied;
          setTimeout(() => { if (label) label.textContent = original; }, 2000);
        }
      } catch (err) {
        console.error("Copy failed:", err);
      }
    });
  });
}
