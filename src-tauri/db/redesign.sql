-- ============================================================
-- Hadith DB Redesign: Remove bangla_source2, keep only IF books
-- Run against: unified_hadith.sqlite
-- Created: 2026-07-05
-- ============================================================

PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=OFF;

BEGIN TRANSACTION;

-- ============================================================
-- STEP 1: Delete all books that have NO Islamic Foundation data
-- Books to delete: 6, 8-27 (no IF bangla), 26, 27 (no bangla at all)
-- Books to keep:   1, 2, 3, 4, 5, 7, 28
-- ============================================================

-- Delete from all related tables first (FK order)
DELETE FROM teachings        WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM related_hadiths  WHERE book_id NOT IN (1,2,3,4,5,7,28)
                               OR related_book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM subject_hadiths  WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM sections         WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM chapters         WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM bangla_source1_if WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM hadiths          WHERE book_id NOT IN (1,2,3,4,5,7,28);
DELETE FROM books            WHERE id NOT IN (1,2,3,4,5,7,28);

-- ============================================================
-- STEP 2: Drop bangla_source2 entirely
-- ============================================================

DROP TABLE IF EXISTS bangla_source2;

-- ============================================================
-- STEP 3: Rebuild FTS5 index (hadiths_search) to reflect new data
-- The FTS index was built on: english_text, bangla_source2.translation,
-- and bangla_source1_if.bangla_text. We need to rebuild it
-- over only the remaining tables.
-- ============================================================

DROP TABLE IF EXISTS hadiths_search;

CREATE VIRTUAL TABLE hadiths_search USING fts5(
    book_id UNINDEXED,
    hadith_id UNINDEXED,
    english_text,
    bangla_text,
    content='',
    contentless_delete=1,
    tokenize='unicode61 remove_diacritics 1'
);

INSERT INTO hadiths_search(rowid, book_id, hadith_id, english_text, bangla_text)
SELECT
    h.rowid,
    h.book_id,
    h.hadith_id,
    COALESCE(h.english_text, ''),
    COALESCE(bi.bangla_text, '')
FROM hadiths h
LEFT JOIN bangla_source1_if bi ON h.book_id = bi.book_id AND h.hadith_id = bi.hadith_id;

-- ============================================================
-- STEP 4: Clean up orphaned subjects/topics with no hadiths
-- ============================================================

DELETE FROM topics   WHERE subject_id NOT IN (SELECT DISTINCT subject_id FROM subject_hadiths);
DELETE FROM subjects WHERE id NOT IN (SELECT DISTINCT subject_id FROM subject_hadiths);

COMMIT;

PRAGMA foreign_keys=ON;
PRAGMA journal_mode=DELETE;

-- Compact and optimize
VACUUM;
ANALYZE;
