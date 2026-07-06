SELECT 
    h.book_id, h.hadith_id, h.arabic_text, h.english_text, h.english_narrator,
    b_if.chapter_bn, b_if.chapter_ar, b_if.chapter_en, b_if.bangla_text, b_if.narrator_bn, b_if.status_bn, b_if.note
FROM hadiths h
LEFT JOIN bangla_source1_if b_if ON h.book_id = b_if.book_id AND h.hadith_id = b_if.hadith_id
WHERE h.book_id = ? AND h.hadith_id = ?;
