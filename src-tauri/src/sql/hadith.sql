SELECT
  h.id, h.book_id, h.number, h.cited_as, h.chapter, c.name_bn, c.name_en,
  h.arabic, h.english, h.bangla, h.bangla_grade,
  f.number, f.text, f.heading, f.narrator, f.grade, f.note,
  (SELECT json_group_array(json_object('scholar', scholar, 'grade', grade)) FROM grades WHERE hadith = h.rowid),
  (SELECT json_group_array(json_object('layer', layer, 'bn', bn, 'en', en, 'other', other))
     FROM notes JOIN note_texts USING (code) WHERE hadith = h.rowid),
  (SELECT json_group_array(o.id) FROM related r JOIN hadiths o ON o.rowid = r.other WHERE r.hadith = h.rowid),
  (SELECT count(*) FROM hadiths x WHERE x.book_id = h.book_id AND x.chapter IS h.chapter AND x.rowid < h.rowid),
  (SELECT count(*) FROM hadiths x WHERE x.book_id = h.book_id AND x.chapter IS h.chapter)
FROM hadiths h
LEFT JOIN chapters c ON c.book_id = h.book_id AND c.number = h.chapter
LEFT JOIN islamic_foundation f ON f.hadith = h.rowid
WHERE h.rowid = ?
