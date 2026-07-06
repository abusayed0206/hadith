SELECT 
    h.book_id,
    h.hadith_id,
    h.arabic_text,
    h.english_text,
    b_if.bangla_text
FROM hadiths_search s
JOIN hadiths h ON s.rowid = h.rowid
LEFT JOIN bangla_source1_if b_if ON h.book_id = b_if.book_id AND h.hadith_id = b_if.hadith_id
WHERE hadiths_search MATCH ?
ORDER BY rank
LIMIT ? OFFSET ?;
