// ===============================================================================================
// Markdown 文件读写与路径处理 (documents)
// ===============================================================================================
// 职责：检查 Markdown 文件名、读取和保存文件，并整理界面显示的文件路径、外链与访达定位。
// 边界：直接操作用户磁盘上的普通文件，不建立文档库或额外索引。

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

/// 限制相对路径最多向上跳出的目录层级，既支持常见 `../assets` 资源，也阻断任意越界探测。
const MAX_RELATIVE_PARENT_STEPS: usize = 3;

static ATOMIC_WRITE_SEQ: AtomicU64 = AtomicU64::new(1);

/// 磁盘文件的轻量元数据签名，用于检测外部修改或删除而不必频繁读取全文。
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct FileSignature {
    pub exists: bool,
    pub modified_ms: Option<u64>,
    pub len: Option<u64>,
}

/// 读取文件后交给界面的内容和路径信息。
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocumentPayload {
    pub path: String,               // 文件在磁盘上的完整路径
    pub file_name: String,          // 文件名（含扩展名）
    pub path_segments: Vec<String>, // 供底部静默路径栏展示的层级片段
    pub content: String,            // UTF-8 编码的 Markdown 原文
    pub modified_ms: Option<u64>,   // 文件最后修改时间戳（毫秒）
    pub len: Option<u64>,           // 文件字节大小
}

/// 读取磁盘文件的轻量签名（存在状态、修改时间戳与字节大小）。
pub fn inspect_file_signature(path: &Path) -> FileSignature {
    let Ok(meta) = fs::metadata(path) else {
        return FileSignature {
            exists: false,
            modified_ms: None,
            len: None,
        };
    };
    if !meta.is_file() {
        return FileSignature {
            exists: false,
            modified_ms: None,
            len: None,
        };
    }
    let modified_ms = meta
        .modified()
        .ok()
        .and_then(|ts| ts.duration_since(UNIX_EPOCH).ok())
        .map(|dur| dur.as_millis().min(u64::MAX as u128) as u64);
    FileSignature {
        exists: true,
        modified_ms,
        len: Some(meta.len()),
    }
}

/// 供前端定时或回焦时轻量探测外部文件变动。
#[tauri::command]
pub fn inspect_markdown_file(path: String) -> FileSignature {
    inspect_file_signature(Path::new(&path))
}

/// 受支持的 Markdown 文件扩展名（包含常见主后缀与早年通用别名）。
pub const SUPPORTED_MARKDOWN_EXTENSIONS: &[&str] = &["md", "markdown", "mdown", "mkd", "mkdn"];

/// 判断路径是否为受支持的 Markdown 文件（忽略大小写）。
///
/// 仅检查扩展名，不主动读取文件内容。
pub fn is_supported_markdown(path: &Path) -> bool {
    let Some(ext) = path.extension().and_then(|value| value.to_str()) else {
        return false;
    };
    SUPPORTED_MARKDOWN_EXTENSIONS
        .iter()
        .any(|candidate| ext.eq_ignore_ascii_case(candidate))
}

/// 把文件路径拆成几段，供窗口底部的路径栏显示。
///
/// 如果文件在用户主目录里，用 `~` 代替较长的主目录路径。
pub fn split_path_segments(path: &Path) -> Vec<String> {
    if let Some(home_dir) = std::env::var_os("HOME").map(PathBuf::from) {
        if let Ok(relative) = path.strip_prefix(&home_dir) {
            let mut segments = Vec::new();
            segments.push("~".to_string());
            for component in relative.components() {
                if let Component::Normal(part) = component {
                    segments.push(part.to_string_lossy().into_owned());
                }
            }
            return segments;
        }
    }

    let mut segments = Vec::new();
    for component in path.components() {
        if let Component::Normal(part) = component {
            segments.push(part.to_string_lossy().into_owned());
        }
    }

    if segments.is_empty() {
        segments.push(path.to_string_lossy().into_owned());
    }
    segments
}

/// 从磁盘读取指定路径的 Markdown 文件。
///
/// [path] 目标文件的绝对路径或可解析路径。
/// 返回包含正文与路径分段的 [DocumentPayload]；若扩展名不受支持或文件无法以 UTF-8 读取，返回错误信息。
#[tauri::command]
pub fn read_markdown_file(path: String) -> Result<DocumentPayload, String> {
    let target = PathBuf::from(&path);
    if !is_supported_markdown(&target) {
        return Err(
            "Unsupported file type: only Markdown files (.md, .markdown, .mdown, .mkd, .mkdn) are supported."
                .to_string(),
        );
    }

    let canonical = fs::canonicalize(&target).unwrap_or(target);
    let raw = fs::read_to_string(&canonical)
        .map_err(|err| format!("Failed to read file {}: {}", canonical.display(), err))?;
    // 剥离 Windows / 旧编辑器常见的 UTF-8 BOM，避免混入首行文字或字数统计
    let content = raw.strip_prefix('\u{feff}').unwrap_or(&raw).to_string();
    let signature = inspect_file_signature(&canonical);

    let file_name = canonical
        .file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Untitled.md".to_string());

    Ok(DocumentPayload {
        path: canonical.to_string_lossy().into_owned(),
        file_name,
        path_segments: split_path_segments(&canonical),
        content,
        modified_ms: signature.modified_ms,
        len: signature.len,
    })
}

/// 将 Markdown 原文写回指定磁盘路径，并返回落盘后的最新文件签名以防外部监听误报。
///
/// 先把内容写进同一文件夹里的临时文件并刷盘，再用它原子替换原文件；
/// 任何一步失败都会清理临时文件并报错，绝不回退直接截断覆盖原稿。
#[tauri::command]
pub fn write_markdown_file(path: String, content: String) -> Result<FileSignature, String> {
    let target = PathBuf::from(&path);
    if !is_supported_markdown(&target) {
        return Err(
            "Unsupported file type: only Markdown files (.md, .markdown, .mdown, .mkd, .mkdn) are supported."
                .to_string(),
        );
    }

    let parent = target
        .parent()
        .ok_or_else(|| "Failed to resolve target parent directory.".to_string())?;
    if !parent.as_os_str().is_empty() && !parent.exists() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to create parent directory: {}", err))?;
    }

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let seq = ATOMIC_WRITE_SEQ.fetch_add(1, Ordering::Relaxed);
    let temp_name = format!(
        ".arolia-tmp-{}-{}-{}.md",
        std::process::id(),
        stamp,
        seq
    );
    let temp_path = parent.join(temp_name);

    let write_result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&temp_path)?;
        file.write_all(content.as_bytes())?;
        file.sync_all()?;
        drop(file);
        fs::rename(&temp_path, &target)?;
        Ok(())
    })();

    if let Err(err) = write_result {
        // 临时写入或重命名失败时清理临时文件并报错，绝不回退直接截断覆盖原稿
        let _ = fs::remove_file(&temp_path);
        return Err(format!("Failed to write file {}: {}", target.display(), err));
    }

    Ok(inspect_file_signature(&target))
}

/// 校验外链协议，仅放行安全的 `http://`、`https://` 与 `mailto:`，并剔除控制字符。
pub fn is_allowed_external_url(url: &str) -> bool {
    let trimmed = url.trim();
    if trimmed.chars().any(|ch| ch.is_control()) {
        return false;
    }
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("http://") || lower.starts_with("https://") || lower.starts_with("mailto:")
}

/// 解码路径中常见的百分号编码（如 `%20` 与中文 UTF-8 路径片段），遇到 `%` 后非十六进制字节时按原样保留。
fn decode_percent(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && bytes[i + 1].is_ascii_hexdigit()
            && bytes[i + 2].is_ascii_hexdigit()
        {
            // 已确认后续两字节均为 ASCII 十六进制字符，可安全按字节切片解码
            let hex = &input[i + 1..i + 3];
            if let Ok(val) = u8::from_str_radix(hex, 16) {
                out.push(val);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8(out).unwrap_or_else(|_| input.to_string())
}

/// 使用系统默认浏览器或邮件客户端打开受信任的外部链接。
#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !is_allowed_external_url(trimmed) {
        return Err("Blocked unsupported external URL scheme.".to_string());
    }

    #[cfg(target_os = "macos")]
    let spawn_result = Command::new("open").arg(trimmed).spawn();

    #[cfg(target_os = "windows")]
    let spawn_result = Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", trimmed])
        .spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_result = Command::new("xdg-open").arg(trimmed).spawn();

    spawn_result
        .map(|_| ())
        .map_err(|err| format!("Failed to open external URL: {}", err))
}

/// 将 Markdown 内的相对资源或文档路径解析为磁盘上的规范绝对路径。
///
/// 会自动剥离 URL 中的 `#锚点` 与 `?参数` 并解码 `%20` 等路径转义；
/// 拒绝绝对路径与过深 `../` 越界跳出，若目标非文件或不存在则安静返回 `Ok(None)`。
#[tauri::command]
pub fn resolve_relative_path(base_file: String, relative: String) -> Result<Option<String>, String> {
    let without_fragment = relative.split('#').next().unwrap_or(&relative);
    let clean_rel = without_fragment
        .split('?')
        .next()
        .unwrap_or(without_fragment)
        .trim();

    if clean_rel.is_empty() {
        return Ok(None);
    }

    let decoded = decode_percent(clean_rel);
    let rel_path = Path::new(&decoded);
    if rel_path.is_absolute() {
        return Ok(None);
    }

    let parent_steps = rel_path
        .components()
        .filter(|component| matches!(component, Component::ParentDir))
        .count();
    if parent_steps > MAX_RELATIVE_PARENT_STEPS {
        return Ok(None);
    }

    let base_path = Path::new(&base_file);
    let Some(parent) = base_path.parent() else {
        return Ok(None);
    };

    let candidate = parent.join(rel_path);
    if !candidate.exists() {
        return Ok(None);
    }

    let canonical = fs::canonicalize(&candidate).unwrap_or(candidate);
    if !canonical.is_file() {
        return Ok(None);
    }

    Ok(Some(canonical.to_string_lossy().into_owned()))
}

/// 在系统文件管理器中定位并选中指定文件（macOS 为访达）。
#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<(), String> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err("File no longer exists on disk.".to_string());
    }

    #[cfg(target_os = "macos")]
    let spawn_result = Command::new("open").arg("-R").arg(&target).spawn();

    #[cfg(target_os = "windows")]
    let spawn_result = Command::new("explorer")
        .arg(format!("/select,{}", target.display()))
        .spawn();

    #[cfg(all(unix, not(target_os = "macos")))]
    let spawn_result = Command::new("xdg-open")
        .arg(target.parent().unwrap_or(&target))
        .spawn();

    spawn_result
        .map(|_| ())
        .map_err(|err| format!("Failed to reveal file: {}", err))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_markdown_extensions_case_insensitively() {
        assert!(is_supported_markdown(Path::new("notes/readme.md")));
        assert!(is_supported_markdown(Path::new("notes/ARTICLE.MD")));
        assert!(is_supported_markdown(Path::new("notes/spec.markdown")));
        assert!(is_supported_markdown(Path::new("notes/legacy.mdown")));
        assert!(is_supported_markdown(Path::new("notes/draft.mkd")));
        assert!(is_supported_markdown(Path::new("notes/guide.MKDN")));
        assert!(!is_supported_markdown(Path::new("notes/doc.pdf")));
        assert!(!is_supported_markdown(Path::new("notes/plain.txt")));
        assert!(!is_supported_markdown(Path::new("notes/no_ext")));
    }

    #[test]
    fn splits_non_home_path_into_clean_segments() {
        let segments = split_path_segments(Path::new("/tmp/arolia/specimen.md"));
        assert_eq!(segments, vec!["tmp", "arolia", "specimen.md"]);
    }

    #[test]
    fn roundtrips_markdown_file_read_and_write() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after epoch")
            .as_nanos();
        let test_path = std::env::temp_dir().join(format!("arolia_test_{}.md", unique));
        let path_str = test_path.to_string_lossy().into_owned();
        let body = "# Title\n\nHello Arolia.\n".to_string();

        write_markdown_file(path_str.clone(), body.clone()).expect("write should succeed");
        let loaded = read_markdown_file(path_str).expect("read should succeed");

        assert_eq!(loaded.content, body);
        assert!(loaded.file_name.ends_with(".md"));
        assert!(!loaded.path_segments.is_empty());

        let _ = fs::remove_file(&test_path);
    }

    #[test]
    fn allows_only_safe_external_url_schemes() {
        assert!(is_allowed_external_url("https://iced.rs"));
        assert!(is_allowed_external_url("HTTP://example.com/docs"));
        assert!(is_allowed_external_url("mailto:hello@example.com"));
        assert!(!is_allowed_external_url("javascript:alert(1)"));
        assert!(!is_allowed_external_url("file:///etc/passwd"));
        assert!(!is_allowed_external_url("./LICENSE"));
    }

    #[test]
    fn resolves_existing_relative_sibling_path() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("arolia_rel_test_{}", unique));
        fs::create_dir_all(&dir).expect("create temp dir");
        let base_doc = dir.join("README.md");
        let target_doc = dir.join("LICENSE");
        fs::write(&base_doc, "# README").expect("write base");
        fs::write(&target_doc, "Apache").expect("write target");

        let resolved = resolve_relative_path(
            base_doc.to_string_lossy().into_owned(),
            "./LICENSE#section-1".to_string(),
        )
        .expect("resolve should succeed");

        assert!(resolved.is_some());
        assert!(resolved.unwrap().ends_with("LICENSE"));

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn decodes_percent_safely_with_non_ascii_after_percent() {
        assert_eq!(decode_percent("50%折扣.png"), "50%折扣.png");
        assert_eq!(decode_percent("100%"), "100%");
        assert_eq!(decode_percent("hello%20%E4%B8%AD%E6%96%87.md"), "hello 中文.md");
    }

    #[test]
    fn strips_utf8_bom_when_reading_markdown() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after epoch")
            .as_nanos();
        let test_path = std::env::temp_dir().join(format!("arolia_bom_test_{}.md", unique));
        fs::write(&test_path, "\u{feff}# Heading\n\nBody").expect("write bom file");

        let loaded =
            read_markdown_file(test_path.to_string_lossy().into_owned()).expect("read bom file");
        assert_eq!(loaded.content, "# Heading\n\nBody");

        let _ = fs::remove_file(&test_path);
    }

    #[test]
    fn rejects_absolute_and_excessive_parent_relative_paths() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("arolia_rel_guard_{}", unique));
        let nested = dir.join("a/b/c/d");
        fs::create_dir_all(&nested).expect("create nested dirs");
        let base_doc = nested.join("note.md");
        let target_doc = dir.join("top.md");
        fs::write(&base_doc, "# Note").expect("write base");
        fs::write(&target_doc, "# Top").expect("write top");

        let abs_res = resolve_relative_path(
            base_doc.to_string_lossy().into_owned(),
            target_doc.to_string_lossy().into_owned(),
        )
        .expect("absolute path should not error");
        assert!(abs_res.is_none());

        let deep_res = resolve_relative_path(
            base_doc.to_string_lossy().into_owned(),
            "../../../../top.md".to_string(),
        )
        .expect("deep traversal should not error");
        assert!(deep_res.is_none());

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn inspects_file_signature_for_existing_and_missing_files() {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock should be after epoch")
            .as_nanos();
        let test_path = std::env::temp_dir().join(format!("arolia_sig_test_{}.md", unique));

        let missing = inspect_file_signature(&test_path);
        assert!(!missing.exists);
        assert!(missing.modified_ms.is_none());
        assert!(missing.len.is_none());

        let saved_sig = write_markdown_file(
            test_path.to_string_lossy().into_owned(),
            "# First".to_string(),
        )
        .expect("write should return signature");
        assert!(saved_sig.exists);
        assert_eq!(saved_sig.len, Some(7));

        let updated_sig = write_markdown_file(
            test_path.to_string_lossy().into_owned(),
            "# First\nMore content".to_string(),
        )
        .expect("second write should return signature");
        assert!(updated_sig.exists);
        assert_eq!(updated_sig.len, Some(20));

        let _ = fs::remove_file(&test_path);
    }
}
