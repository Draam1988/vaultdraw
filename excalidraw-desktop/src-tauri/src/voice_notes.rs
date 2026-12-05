use crate::{err, ioerr, Result};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
};
use tauri::{
    ipc::{InvokeBody, Request},
    AppHandle,
};
use tempfile::{Builder, TempDir};

const MAX_AUDIO_BYTES: usize = 256 * 1024 * 1024;
const AUDIO_FILE: &str = "audio.m4a";
#[cfg(target_os = "macos")]
mod mac;

#[cfg(target_os = "macos")]
use std::sync::Mutex;

#[cfg(target_os = "macos")]
static RECORDING: Mutex<Option<Recording>> = Mutex::new(None);

#[cfg(target_os = "macos")]
struct Recording {
    session: String,
    directory: TempDir,
}

#[cfg(target_os = "macos")]
static PLAYBACK: Mutex<Option<(String, String)>> = Mutex::new(None);

#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum PlaybackAction {
    Play,
    Pause,
    Status,
    Stop,
}

#[derive(Serialize)]
pub(crate) struct VoiceNote {
    id: String,
    duration: f64,
}

fn directory() -> Result<PathBuf> {
    let path = crate::config::resolve_dirs()?.state.join("voice-notes");
    fs::create_dir_all(&path).map_err(ioerr)?;
    Ok(path)
}

fn audio_path(id: &str) -> Result<PathBuf> {
    if id.len() != 21
        || !id.starts_with("note-")
        || !id.as_bytes()[5..].iter().all(u8::is_ascii_alphanumeric)
    {
        return Err(err("INVALID_ARGUMENT", "Invalid voice note ID"));
    }
    Ok(directory()?.join(id).join(AUDIO_FILE))
}

fn temp_note() -> Result<TempDir> {
    Builder::new()
        .prefix("note-")
        .rand_bytes(16)
        .tempdir_in(directory()?)
        .map_err(ioerr)
}

fn helper() -> Result<Command> {
    let app = std::env::current_exe().map_err(ioerr)?;
    Ok(Command::new(app.with_file_name("vaultdraw-speech")))
}

fn read_duration(path: &Path) -> Result<f64> {
    let output = helper()?
        .arg("duration")
        .arg(path)
        .output()
        .map_err(ioerr)?;
    let duration = String::from_utf8_lossy(&output.stdout)
        .trim()
        .parse::<f64>()
        .ok();
    duration
        .filter(|seconds| output.status.success() && seconds.is_finite() && *seconds > 0.0)
        .ok_or_else(|| err("INVALID_AUDIO", "The audio is empty or unsupported"))
}

fn describe(directory: &TempDir) -> Result<VoiceNote> {
    let duration = read_duration(&directory.path().join(AUDIO_FILE))?;
    let id = directory
        .path()
        .file_name()
        .expect("note directory has a name")
        .to_string_lossy()
        .into_owned();
    Ok(VoiceNote { id, duration })
}

async fn blocking<T: Send + 'static>(
    job: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(job)
        .await
        .map_err(|e| err("VOICE_NOTE_FAILED", e.to_string()))?
}

#[tauri::command]
pub(crate) async fn voice_note_start(app: AppHandle, session: String) -> Result<()> {
    #[cfg(target_os = "macos")]
    return blocking(move || {
        let mut active = RECORDING
            .lock()
            .map_err(|_| err("VOICE_NOTE_FAILED", "Recorder is unavailable"))?;
        if active.is_some() {
            return Err(err(
                "RECORDING_ACTIVE",
                "Another recording is already active",
            ));
        }
        mac::request_microphone(&app)?;
        let directory = temp_note()?;
        let path = directory.path().join(AUDIO_FILE);
        mac::on_main(&app, move || mac::start_recording(&path))?;
        *active = Some(Recording { session, directory });
        Ok(())
    })
    .await;

    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, session);
        Err(err(
            "VOICE_NOTE_FAILED",
            "Microphone capture requires macOS",
        ))
    }
}

#[tauri::command]
pub(crate) async fn voice_note_stop(
    app: AppHandle,
    session: String,
    save: bool,
) -> Result<Option<VoiceNote>> {
    #[cfg(target_os = "macos")]
    return blocking(move || {
        let mut active = RECORDING
            .lock()
            .map_err(|_| err("VOICE_NOTE_FAILED", "Recorder is unavailable"))?;
        if !active
            .as_ref()
            .is_some_and(|recording| recording.session == session)
        {
            return Ok(None);
        }
        mac::on_main(&app, || {
            mac::stop_recording();
            Ok(())
        })?;
        let Some(recording) = active.take() else {
            return Ok(None);
        };
        if !save {
            return Ok(None);
        }
        let note = describe(&recording.directory)?;
        let _ = recording.directory.keep();
        Ok(Some(note))
    })
    .await;

    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, session, save);
        Ok(None)
    }
}

#[tauri::command]
pub(crate) async fn voice_note_import(request: Request<'_>) -> Result<VoiceNote> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(err("INVALID_AUDIO", "Expected an audio file"));
    };
    if bytes.is_empty() || bytes.len() > MAX_AUDIO_BYTES {
        return Err(err(
            "AUDIO_SIZE",
            "Audio files must be between 1 byte and 256 MB",
        ));
    }
    let extension = request
        .headers()
        .get("x-audio-extension")
        .and_then(|s| s.to_str().ok())
        .unwrap_or("");
    let extension = if extension.len() <= 10 && extension.bytes().all(|c| c.is_ascii_alphanumeric())
    {
        extension
    } else {
        ""
    };
    let extension = extension.to_owned();
    let bytes = bytes.clone();
    blocking(move || {
        let directory = temp_note()?;
        let input = directory.path().join("input").with_extension(extension);
        let audio = directory.path().join(AUDIO_FILE);
        fs::write(&input, bytes).map_err(ioerr)?;
        let converted = Command::new("/usr/bin/afconvert")
            .args(["-f", "m4af", "-d", "aac@44100", "-b", "96000"])
            .arg(&input)
            .arg(&audio)
            .output()
            .is_ok_and(|output| output.status.success());
        if !converted {
            // Optional fallback for formats Core Audio cannot decode, e.g. Ogg Vorbis.
            let _ = fs::remove_file(&audio);
            let converted = ["/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg"]
                .into_iter()
                .find(|program| Path::new(program).is_file())
                .and_then(|program| {
                    Command::new(program)
                        .args([
                            "-nostdin",
                            "-loglevel",
                            "error",
                            "-protocol_whitelist",
                            "file",
                            "-format_whitelist",
                            "aac,ac3,aiff,amr,ape,asf,au,caf,dff,dsf,flac,loas,matroska,mov,mp3,mpc,mpc8,mpeg,ogg,rm,tta,w64,wav,webm,wv",
                            "-i",
                        ])
                        .arg(&input)
                        .args(["-map", "0:a:0", "-c:a", "aac", "-b:a", "96k"])
                        .arg(&audio)
                        .output()
                        .ok()
                })
                .is_some_and(|output| output.status.success());
            if !converted {
                return Err(err(
                    "INVALID_AUDIO",
                    "This audio format could not be opened",
                ));
            }
        }
        fs::remove_file(&input).map_err(ioerr)?;
        let note = describe(&directory)?;
        let _ = directory.keep();
        Ok(note)
    })
    .await
}

#[tauri::command]
pub(crate) async fn voice_note_playback(
    app: AppHandle,
    id: String,
    owner: String,
    action: PlaybackAction,
) -> Result<bool> {
    #[cfg(target_os = "macos")]
    return blocking(move || {
        let path = match action {
            PlaybackAction::Play => Some(audio_path(&id)?),
            _ => None,
        };
        mac::on_main(&app, move || {
            let mut active = PLAYBACK
                .lock()
                .map_err(|_| err("VOICE_NOTE_FAILED", "Audio player is unavailable"))?;
            let key = (id, owner);
            let is_active = active.as_ref() == Some(&key);
            match action {
                PlaybackAction::Play => {
                    if !is_active {
                        *active = None;
                    }
                    let playing = mac::play(if is_active { None } else { path.as_deref() })?;
                    *active = Some(key);
                    Ok(playing)
                }
                PlaybackAction::Pause if is_active => {
                    mac::pause();
                    Ok(false)
                }
                PlaybackAction::Stop if is_active => {
                    mac::stop();
                    *active = None;
                    Ok(false)
                }
                PlaybackAction::Status if is_active => Ok(mac::playing()),
                _ => Ok(false),
            }
        })
    })
    .await;

    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, id, owner, action);
        Ok(false)
    }
}

#[tauri::command]
pub(crate) async fn voice_note_transcript(
    id: String,
    language: String,
    generate: bool,
) -> Result<Option<String>> {
    blocking(move || {
        if !["ru-RU", "en-US"].contains(&language.as_str()) {
            return Err(err(
                "INVALID_ARGUMENT",
                "Unsupported transcription language",
            ));
        }
        let audio = audio_path(&id)?;
        let cache = audio.with_file_name(format!("transcript-{language}.txt"));
        if let Ok(text) = fs::read_to_string(&cache) {
            return Ok(Some(text));
        }
        if !generate {
            return Ok(None);
        }
        let output = helper()?
            .arg("transcribe")
            .arg(&audio)
            .arg(&language)
            .output()
            .map_err(ioerr)?;
        if !output.status.success() {
            let reason = String::from_utf8_lossy(&output.stderr);
            let code = match reason.trim() {
                "modelUnavailable" => "MODEL_UNAVAILABLE",
                "unsupportedSystem" | "unsupportedLanguage" => "TRANSCRIPTION_UNAVAILABLE",
                _ => "TRANSCRIPTION_FAILED",
            };
            return Err(err(code, reason.trim()));
        }
        let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if !text.is_empty() {
            let mut temp =
                tempfile::NamedTempFile::new_in(cache.parent().expect("cache in note directory"))
                    .map_err(ioerr)?;
            std::io::Write::write_all(&mut temp, text.as_bytes()).map_err(ioerr)?;
            temp.persist(cache).map_err(|e| ioerr(e.error))?;
        }
        Ok(Some(text))
    })
    .await
}
