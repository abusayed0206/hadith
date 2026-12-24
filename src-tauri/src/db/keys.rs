//! One spelling for the same letters, exactly like `bangla_key` and `arabic_key` in data/common.py.
use unicode_normalization::UnicodeNormalization;

pub fn bangla_key(text: &str) -> String {
    let joined: String = text
        .nfc()
        .filter(|c| !matches!(c, '\u{200c}' | '\u{200d}'))
        .collect();
    joined.trim().to_string()
}

pub fn arabic_key(text: &str) -> String {
    text.chars()
        .filter(|c| {
            !matches!(c, '\u{610}'..='\u{61a}' | '\u{640}' | '\u{64b}'..='\u{65f}' | '\u{670}'
                | '\u{6d6}'..='\u{6ed}' | '\u{200e}' | '\u{200f}')
        })
        .map(|c| match c {
            'أ' | 'إ' | 'آ' | 'ٱ' => 'ا',
            'ى' => 'ي',
            'ة' => 'ه',
            other => other,
        })
        .collect()
}

/// What a reader typed, in any of the three languages.
pub fn query_key(text: &str) -> String {
    bangla_key(&arabic_key(text)).to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn same_letters_get_one_spelling() {
        assert_eq!(bangla_key("নিয়ত"), bangla_key("নি\u{9df}ত"));
        assert_eq!(bangla_key(" র\u{200d}্যাব "), "র্যাব");
        assert_eq!(arabic_key("ٱلصَّلَاةُ"), "الصلاه");
        assert_eq!(query_key("Fasting"), "fasting");
    }
}
