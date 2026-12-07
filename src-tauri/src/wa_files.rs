use std::path::PathBuf;

const MESSAGE_FOLDER: &str = "Message";
const AVATAR_EXTENSIONS: &[&str] = &["jpg", "thumb"];

pub struct WaFiles {
    root: PathBuf,
}

fn existing(path: PathBuf) -> Option<String> {
    path.is_file()
        .then_some(path)
        .and_then(|p| p.into_os_string().into_string().ok())
}

impl WaFiles {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    pub fn avatar(&self, stored: &str) -> Option<String> {
        AVATAR_EXTENSIONS
            .iter()
            .find_map(|ext| existing(self.root.join(format!("{stored}.{ext}"))))
    }

    pub fn media(&self, stored: &str) -> Option<String> {
        existing(self.root.join(MESSAGE_FOLDER).join(stored))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_only_files_that_exist() {
        let root = std::env::temp_dir().join(format!("wa-files-{}", std::process::id()));
        std::fs::create_dir_all(root.join("Media/Profile")).unwrap();
        std::fs::create_dir_all(root.join("Message/Media/a")).unwrap();
        std::fs::write(root.join("Media/Profile/1-2.thumb"), b"x").unwrap();
        std::fs::write(root.join("Message/Media/a/p.jpg"), b"x").unwrap();
        let files = WaFiles::new(root.clone());
        assert!(
            files
                .avatar("Media/Profile/1-2")
                .unwrap()
                .ends_with("1-2.thumb")
        );
        assert!(files.avatar("Media/Profile/9-9").is_none());
        assert!(files.media("Media/a/p.jpg").is_some());
        assert!(files.media("Media/a/gone.jpg").is_none());
        std::fs::remove_dir_all(root).unwrap();
    }
}
