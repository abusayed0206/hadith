fn main() {
    // A gzip file ends with the checksum and the size of its content. The app unpacks again when they change.
    let packed = "../data/out/hadith.sqlite.gz";
    println!("cargo:rerun-if-changed={packed}");
    let bytes = std::fs::read(packed).expect("run `python data/build.py` first");
    let number = |from_end: usize| {
        let at = bytes.len() - from_end;
        u32::from_le_bytes(bytes[at..at + 4].try_into().unwrap())
    };
    println!("cargo:rustc-env=DB_VERSION={:08x}", number(8));
    println!("cargo:rustc-env=DB_SIZE={}", number(4));
    tauri_build::build()
}
