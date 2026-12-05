use crate::{err, Result};
use std::{
    ffi::{c_char, c_void, CString},
    path::Path,
    sync::mpsc::{channel, Sender},
};
use tauri::AppHandle;

unsafe extern "C" {
    fn vaultdraw_microphone_request(
        callback: extern "C" fn(bool, *mut c_void),
        context: *mut c_void,
    );
    fn vaultdraw_recorder_start(path: *const c_char) -> bool;
    fn vaultdraw_recorder_stop();
    fn vaultdraw_audio_play(path: *const c_char) -> bool;
    fn vaultdraw_audio_pause();
    fn vaultdraw_audio_playing() -> bool;
    fn vaultdraw_audio_stop();
}

fn audio_error(message: &str) -> crate::NativeError {
    err("VOICE_NOTE_FAILED", message)
}

pub(super) fn on_main<T: Send + 'static>(
    app: &AppHandle,
    action: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    let (send, receive) = channel();
    app.run_on_main_thread(move || {
        let _ = send.send(action());
    })
    .map_err(|e| err("VOICE_NOTE_FAILED", e.to_string()))?;
    receive
        .recv()
        .map_err(|_| audio_error("Audio task was interrupted"))?
}

pub(super) fn request_microphone(app: &AppHandle) -> Result<()> {
    extern "C" fn complete(granted: bool, context: *mut c_void) {
        // AVFoundation calls its completion block once, which gives us back this sender.
        let send = unsafe { Box::from_raw(context.cast::<Sender<bool>>()) };
        let _ = send.send(granted);
    }

    let (send, receive) = channel();
    app.run_on_main_thread(move || {
        let context = Box::into_raw(Box::new(send)).cast();
        unsafe { vaultdraw_microphone_request(complete, context) };
    })
    .map_err(|e| err("VOICE_NOTE_FAILED", e.to_string()))?;
    match receive.recv() {
        Ok(true) => Ok(()),
        Ok(false) => Err(err("MICROPHONE_DENIED", "Microphone access is denied")),
        Err(_) => Err(audio_error("Microphone permission request was interrupted")),
    }
}

fn path_string(path: &Path) -> Result<CString> {
    CString::new(path.as_os_str().as_encoded_bytes()).map_err(|_| audio_error("Invalid audio path"))
}

pub(super) fn start_recording(path: &Path) -> Result<()> {
    let path = path_string(path)?;
    if unsafe { vaultdraw_recorder_start(path.as_ptr()) } {
        Ok(())
    } else {
        Err(audio_error("Could not start the recorder"))
    }
}

pub(super) fn stop_recording() {
    unsafe { vaultdraw_recorder_stop() };
}

pub(super) fn play(path: Option<&Path>) -> Result<bool> {
    let path = path.map(path_string).transpose()?;
    let pointer = path.as_ref().map_or(std::ptr::null(), |path| path.as_ptr());
    if unsafe { vaultdraw_audio_play(pointer) } {
        Ok(true)
    } else {
        Err(audio_error("Could not play the audio file"))
    }
}

pub(super) fn playing() -> bool {
    unsafe { vaultdraw_audio_playing() }
}

pub(super) fn pause() {
    unsafe { vaultdraw_audio_pause() };
}

pub(super) fn stop() {
    unsafe { vaultdraw_audio_stop() };
}
