pub mod chats;
pub mod marks;
pub mod search;
pub mod sync;

use crate::error::{AppError, AppResult};

pub async fn blocking<T, F>(job: F) -> AppResult<T>
where
    T: Send + 'static,
    F: FnOnce() -> AppResult<T> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(job)
        .await
        .map_err(|e| AppError::Message(e.to_string()))?
}
