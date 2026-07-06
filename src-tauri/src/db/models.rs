use serde::{Deserialize, Serialize};

/// The only Bangla source now available: Islamic Foundation (إصدار المؤسسة الإسلامية)
#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum BanglaSource {
    #[default]
    IslamicFoundation,
}

/// Search result row — returned from FTS5 queries
#[derive(Serialize)]
pub struct SearchResult {
    pub book_id:      i64,
    pub hadith_id:    i64,
    pub arabic_text:  Option<String>,
    pub english_text: Option<String>,
    /// Always from bangla_source1_if
    pub bangla_text:  Option<String>,
    /// Chapter name in Bangla — from bangla_source1_if
    pub chapter_bn:  Option<String>,
    /// Chapter name in Arabic — from bangla_source1_if
    pub chapter_ar:  Option<String>,
    /// Chapter name in English — from bangla_source1_if
    pub chapter_en:  Option<String>,
    /// Grade/status from bangla_source1_if
    pub status_bn:    Option<String>,
    /// Narrator from bangla_source1_if
    pub narrator_bn:  Option<String>,
    /// Note from bangla_source1_if
    pub note:         Option<String>,
}

/// The immutable core from the `hadiths` table
#[derive(Serialize)]
pub struct HadithCore {
    pub book_id:          i64,
    pub hadith_id:        i64,
    pub arabic_text:      Option<String>,
    pub english_text:     Option<String>,
    pub english_narrator: Option<String>,
}

/// Bangla translation from `bangla_source1_if` (Islamic Foundation)
#[derive(Serialize)]
pub struct BanglaIslamicFoundation {
    /// Chapter name in Bangla — present on all IF rows
    pub chapter_bn: Option<String>,
    /// Chapter name in Arabic — present on all IF rows
    pub chapter_ar: Option<String>,
    /// Chapter name in English — present on all IF rows
    pub chapter_en: Option<String>,
    pub bangla_text:  Option<String>,
    pub narrator_bn:  Option<String>,
    pub status_bn:    Option<String>,
    pub note:         Option<String>,
}

/// Full hadith detail with IF Bangla and core Arabic/English
#[derive(Serialize)]
pub struct HadithDetail {
    pub core:      HadithCore,
    /// Islamic Foundation Bangla — None if this hadith has no IF entry
    pub bangla_if: Option<BanglaIslamicFoundation>,
}

/// Summary of a book in the catalog (only books with IF data are present)
#[derive(Serialize, Clone)]
pub struct BookSummary {
    pub id:       i64,
    /// Bangla title from the DB
    pub title:    String,
    pub slug:     String,
    /// English name
    pub name_en:  String,
    pub name_ar:  String,
    /// Always true (only IF-backed books are stored after redesign)
    pub has_bangla_if: bool,
    /// True if any hadith in this book has a non-null english_text
    pub has_english: bool,
}

/// Chapter index entry — one per distinct chapter in a book
#[derive(Serialize)]
pub struct ChapterIndex {
    pub chapter_bn:   Option<String>,
    pub chapter_ar:   Option<String>,
    pub chapter_en:   Option<String>,
    pub hadith_start: i64,
    pub hadith_end:   i64,
    pub hadith_count: i64,
}
