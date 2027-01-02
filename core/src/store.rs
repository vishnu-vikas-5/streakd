use crate::model::State;
use std::{
    fs, io,
    io::Write,
    path::{Path, PathBuf},
};

fn sibling(path: &Path, suffix: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(suffix);
    path.with_file_name(name)
}

/// Writes to a temporary file first, so a crash never leaves half a file.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let tmp = sibling(path, ".tmp");
    let mut file = fs::File::create(&tmp)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    fs::rename(tmp, path)
}

/// A file that cannot be read as Streakd data is moved aside, never overwritten.
pub fn load(path: &Path) -> io::Result<State> {
    let bytes = match fs::read(path) {
        Ok(b) => b,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(State::default()),
        Err(e) => return Err(e),
    };
    match serde_json::from_slice(&bytes) {
        Ok(state) => Ok(state),
        Err(_) => {
            let aside =
                (1..).map(|n| sibling(path, &format!(".damaged-{n}"))).find(|p| !p.exists()).expect("unbounded range");
            fs::rename(path, aside)?;
            Ok(State::default())
        }
    }
}

/// Keeps a copy of the current data next to it before something replaces it all.
pub fn copy_aside(path: &Path) -> io::Result<()> {
    match fs::copy(path, sibling(path, ".before-restore")) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e),
        _ => Ok(()),
    }
}
