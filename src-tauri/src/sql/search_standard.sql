SELECT 
    h.book_id,
    h.hadith_id,
    h.arabic_text,
    h.english_text,
    b2.translation as bangla_text
FROM hadiths_search s
JOIN hadiths h ON s.rowid = h.rowid
LEFT JOIN bangla_source2 b2 ON h.book_id = b2.book_id AND h.hadith_id = b2.hadith_id
WHERE hadiths_search MATCH ?
ORDER BY rank
LIMIT ? OFFSET ?;
