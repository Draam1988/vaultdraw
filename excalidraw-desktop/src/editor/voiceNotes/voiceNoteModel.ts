import { arrayToMap } from "@excalidraw/common";
import { syncMovedIndices } from "@excalidraw/element";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
} from "@excalidraw/excalidraw";

import type { ExcalidrawElement } from "@excalidraw/element/types";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { courseText } from "../../localization/courseLanguage";
import {
  isTauriAvailable,
  loadTauriInvoke,
} from "../../vault/DesktopVaultRepository";

type Invoke = NonNullable<Awaited<ReturnType<typeof loadTauriInvoke>>>;

const testInvoke = (win: Window | null | undefined): Invoke | undefined =>
  import.meta.env.VITE_APP_E2E === "true"
    ? (win as (Window & { __voiceNoteInvoke?: Invoke }) | null | undefined)
        ?.__voiceNoteInvoke
    : undefined;

export const voiceNotesAvailable = (win: Window | null | undefined) =>
  !!testInvoke(win) ||
  (!!win && /Mac/.test(win.navigator.platform) && isTauriAvailable(win));

const invoke = async <T>(
  win: Window | null | undefined,
  ...args: Parameters<Invoke>
): Promise<T> => {
  const native = testInvoke(win) ?? (await loadTauriInvoke());
  if (!native) {
    throw Error("Voice notes are unavailable");
  }
  return native<T>(...args);
};

export type VoiceClip = { id: string; duration: number };
export type VoiceNoteData = VoiceClip & { title: string };
export type TranscriptLanguage = "ru-RU" | "en-US";
export type VoicePoint = { x: number; y: number };

export const voiceNoteData = (element: ExcalidrawElement) => {
  const note = element.customData?.vaultdrawVoiceNote as
    | Partial<VoiceNoteData>
    | undefined;
  return element.type === "rectangle" &&
    note &&
    typeof note.id === "string" &&
    /^note-[a-zA-Z0-9]{16}$/.test(note.id) &&
    typeof note.title === "string" &&
    typeof note.duration === "number" &&
    Number.isFinite(note.duration)
    ? (note as VoiceNoteData)
    : null;
};

const audioExtension =
  /\.(?:aac|ac3|aif|aifc|aiff|amr|ape|au|caf|dff|dsf|flac|m4a|m4b|m4p|mp2|mp3|mp4|mpc|oga|ogg|opus|ra|spx|tta|wav|wave|weba|webm|wma|wv)$/i;

export const isAudioFile = (file: File) =>
  file.type.startsWith("audio/") || audioExtension.test(file.name);

export const recordVoiceNote = (win: Window | null, session: string) =>
  invoke<void>(win, "voice_note_start", { session });

export const finishRecording = (
  win: Window | null,
  session: string,
  save: boolean,
) => invoke<VoiceClip | null>(win, "voice_note_stop", { session, save });

export const importVoiceNote = async (win: Window | null, file: File) => {
  if (!file.size || file.size > 256 * 1024 * 1024) {
    throw Object.assign(new Error("Invalid audio file size"), {
      code: "AUDIO_SIZE",
    });
  }
  const extension = file.name.match(/\.([A-Za-z0-9]{1,10})$/)?.[1] ?? "";
  return invoke<VoiceClip>(
    win,
    "voice_note_import",
    new Uint8Array(await file.arrayBuffer()),
    { headers: { "x-audio-extension": extension } },
  );
};

export const voicePlayback = (
  win: Window | null,
  id: string,
  owner: string,
  action: "play" | "pause" | "status" | "stop",
) => invoke<boolean>(win, "voice_note_playback", { id, owner, action });

export const voiceTranscript = (
  win: Window | null,
  id: string,
  language: TranscriptLanguage,
  generate: boolean,
) =>
  invoke<string | null>(win, "voice_note_transcript", {
    id,
    language,
    generate,
  });

export const addVoiceNote = (
  api: ExcalidrawImperativeAPI,
  note: VoiceNoteData,
  point: VoicePoint,
) => {
  const [card] = convertToExcalidrawElements([
    {
      type: "rectangle",
      x: point.x,
      y: point.y,
      width: 300,
      height: 76,
      backgroundColor: "#e9e7fa",
      strokeColor: "#7971b7",
      strokeWidth: 1,
      fillStyle: "solid",
      roughness: 1,
      roundness: { type: 3 },
      customData: { vaultdrawVoiceNote: note },
    },
  ]);
  const elements = [...api.getSceneElementsIncludingDeleted(), card];
  syncMovedIndices(elements, arrayToMap([card]));
  api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
};

const errorLabels: Record<string, string> = {
  MICROPHONE_DENIED: "Allow microphone access in macOS System Settings.",
  INVALID_AUDIO: "This audio file could not be opened.",
  AUDIO_SIZE: "Choose a non-empty audio file up to 256 MB.",
  MODEL_UNAVAILABLE:
    "Connect to the internet once to download the dictation language, then try again.",
  TRANSCRIPTION_UNAVAILABLE:
    "This dictation language is unavailable on this Mac.",
  TRANSCRIPTION_FAILED: "The audio could not be transcribed.",
};

export const voiceError = (error: unknown, fallback: string) => {
  const code = (error as { code?: string } | null)?.code ?? "";
  return courseText(errorLabels[code] ?? fallback);
};
