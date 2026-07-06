SELECT 
    h.book_id, h.hadith_id, h.arabic_text, h.english_text, h.english_narrator,
    b2.translation, b2.narrator, b2.explanation, b2.note, b2.grade_title, b2.grade_color
FROM hadiths h
LEFT JOIN bangla_source2 b2 ON h.book_id = b2.book_id AND h.hadith_id = b2.hadith_id
WHERE h.book_id = ? AND h.hadith_id = ?;
