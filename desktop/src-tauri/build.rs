// Copies ../../core into ../ui/core before Tauri embeds ../ui, so the app ships the core unchanged.
// A copy, not a symlink: symlinks are unreliable in Windows checkouts.
use std::{fs, io, path::Path};

fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else if entry.file_name() != "README.md" {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

fn main() {
    let core = Path::new("../../core");
    let dest = Path::new("../ui/core");
    println!("cargo:rerun-if-changed=../../core");
    if dest.exists() {
        fs::remove_dir_all(dest).expect("could not clear ui/core");
    }
    copy_dir(core, dest).expect("could not copy core/ into ui/core");
    tauri_build::build();
}
