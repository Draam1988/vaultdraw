import { useEffect, useId, useRef, useState } from "react";

import {
  sceneCoordsToViewportCoords,
  viewportCoordsToSceneCoords,
} from "@excalidraw/common";
import {
  chevronDownIcon,
  copyIcon,
  microphoneIcon,
  playerPlayIcon,
  playerStopFilledIcon,
} from "@excalidraw/excalidraw/components/icons";

import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { courseText, isRussianCourse } from "../../localization/courseLanguage";
import { copyToClipboard } from "../../vault/clipboard";

import {
  addVoiceNote,
  finishRecording,
  importVoiceNote,
  isAudioFile,
  recordVoiceNote,
  voiceError,
  voiceNoteData,
  voicePlayback,
  voiceTranscript,
} from "./voiceNoteModel";

import "./voiceNotes.css";

import type {
  TranscriptLanguage,
  VoiceNoteData,
  VoicePoint,
} from "./voiceNoteModel";

const formatDuration = (seconds: number) => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

const AudioCard = ({
  note,
  win,
  open,
  onToggle,
}: {
  note: VoiceNoteData;
  win: Window | null;
  open: boolean;
  onToggle: () => void;
}) => {
  const owner = useId();
  const transcriptId = useId();
  const expandButton = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const live = useRef(false);
  const requested = useRef(false);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (requested.current) {
        void voicePlayback(win, note.id, owner, "stop").catch(() => undefined);
      }
    };
  }, [win, note.id, owner]);

  useEffect(() => {
    if (!playing || !win) {
      return;
    }
    let current = true;
    const timer = win.setInterval(() => {
      void voicePlayback(win, note.id, owner, "status").then(
        (active) => {
          if (!active && current) {
            setPlaying(false);
          }
        },
        () => {
          if (current) {
            setPlaying(false);
          }
        },
      );
    }, 300);
    return () => {
      current = false;
      win.clearInterval(timer);
    };
  }, [playing, win, note.id, owner]);

  const toggleAudio = async () => {
    setLoading(true);
    setError("");
    requested.current = true;
    try {
      const active = await voicePlayback(
        win,
        note.id,
        owner,
        playing ? "pause" : "play",
      );
      if (live.current) {
        setPlaying(active);
      } else if (active) {
        await voicePlayback(win, note.id, owner, "stop");
      }
    } catch (err) {
      if (live.current) {
        setError(voiceError(err, "The recording could not be played."));
      }
    } finally {
      if (live.current) {
        setLoading(false);
      }
    }
  };
  const playLabel = courseText(playing ? "Pause audio" : "Play audio");
  const transcriptLabel = courseText(
    open ? "Hide transcript" : "Show transcript",
  );

  return (
    <>
      <div className="voice-card__header">
        <button
          type="button"
          className="voice-card__play"
          title={playLabel}
          aria-label={playLabel}
          disabled={loading}
          onClick={() => void toggleAudio()}
        >
          {playing ? <span aria-hidden="true">Ⅱ</span> : playerPlayIcon}
        </button>
        <div className="voice-card__details">
          <strong>{note.title}</strong>
          <span role={error ? "status" : undefined} title={error || undefined}>
            {error || formatDuration(note.duration)}
          </span>
        </div>
        <button
          ref={expandButton}
          type="button"
          className="voice-card__expand"
          title={transcriptLabel}
          aria-label={transcriptLabel}
          aria-expanded={open}
          aria-controls={open ? transcriptId : undefined}
          onClick={onToggle}
        >
          {chevronDownIcon}
        </button>
      </div>
      {open && (
        <TranscriptPanel
          id={transcriptId}
          note={note}
          win={win}
          onClose={() => {
            onToggle();
            expandButton.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
};

const TranscriptPanel = ({
  id,
  note,
  win,
  onClose,
}: {
  id: string;
  note: VoiceNoteData;
  win: Window | null;
  onClose: () => void;
}) => {
  const [language, setLanguage] = useState<TranscriptLanguage>(
    isRussianCourse ? "ru-RU" : "en-US",
  );
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const active = useRef(false);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    let current = true;
    setStatus("");
    setText(null);
    setBusy(true);
    void voiceTranscript(win, note.id, language, false)
      .then((saved) => {
        if (current) {
          setText(saved);
        }
      })
      .catch((err) => {
        if (current) {
          setStatus(voiceError(err, "Could not open the transcript."));
        }
      })
      .finally(() => {
        if (current) {
          setBusy(false);
        }
      });
    return () => {
      current = false;
    };
  }, [win, note.id, language]);

  const generate = async () => {
    panel.current?.focus({ preventScroll: true });
    setBusy(true);
    setStatus(courseText("Transcribing on this Mac…"));
    try {
      const result = await voiceTranscript(win, note.id, language, true);
      if (active.current) {
        setText(result);
        setStatus(result ? "" : courseText("No speech was found."));
      }
    } catch (err) {
      if (active.current) {
        setStatus(voiceError(err, "The audio could not be transcribed."));
      }
    } finally {
      if (active.current) {
        setBusy(false);
      }
    }
  };

  const copy = async () => {
    const input = field.current;
    const selected = input?.value.slice(
      input.selectionStart,
      input.selectionEnd,
    );
    if (!text) {
      return;
    }
    panel.current?.focus({ preventScroll: true });
    try {
      await copyToClipboard(
        "text",
        new TextEncoder().encode(selected || text),
        win ?? undefined,
      );
      setStatus(courseText("Copied"));
    } catch (err) {
      setStatus(voiceError(err, "Could not copy the text."));
    }
  };

  return (
    <div
      ref={panel}
      id={id}
      className="voice-transcript"
      role="region"
      data-voice-transcript
      aria-label={courseText("Audio transcript")}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="voice-transcript__controls">
        <select
          value={language}
          disabled={busy}
          aria-label={courseText("Speech language")}
          onChange={(event) =>
            setLanguage(event.target.value as TranscriptLanguage)
          }
        >
          <option value="ru-RU">Русский</option>
          <option value="en-US">English (US)</option>
        </select>
        {text ? (
          <button
            type="button"
            className="vault-btn vault-btn--sm"
            onClick={() => void copy()}
          >
            {copyIcon}
            {courseText("Copy text")}
          </button>
        ) : (
          <button
            type="button"
            className="vault-btn vault-btn--sm vault-btn--primary"
            disabled={busy}
            onClick={() => void generate()}
          >
            {courseText("Transcribe")}
          </button>
        )}
      </div>
      {text && (
        <textarea
          ref={field}
          readOnly
          value={text}
          aria-label={courseText("Transcript text")}
        />
      )}
      {status && <div role="status">{status}</div>}
    </div>
  );
};

type Card = {
  elementId: string;
  note: VoiceNoteData;
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
  angle: number;
};

const layoutCards = (api: ExcalidrawImperativeAPI) => {
  const state = api.getAppState();
  const result: Card[] = [];
  for (const element of api.getSceneElements()) {
    const note = voiceNoteData(element);
    if (note) {
      const { x, y } = sceneCoordsToViewportCoords(
        { sceneX: element.x, sceneY: element.y },
        state,
      );
      result.push({
        elementId: element.id,
        note,
        x: x - state.offsetLeft,
        y: y - state.offsetTop,
        width: element.width,
        height: element.height,
        zoom: state.zoom.value,
        angle: element.angle,
      });
    }
  }
  return result;
};

export const VoiceNotes = ({
  api,
  host,
  writable,
}: {
  api: ExcalidrawImperativeAPI;
  host: HTMLElement;
  writable: boolean;
}) => {
  const win = host.ownerDocument.defaultView;
  const [cards, setCards] = useState(() => layoutCards(api));
  const [expanded, setExpanded] = useState<string | null>(null);
  const [recording, setRecording] = useState<
    "idle" | "starting" | "recording" | "saving"
  >("idle");
  const [status, setStatus] = useState("");
  const [seconds, setSeconds] = useState(0);
  const started = useRef(0);
  const session = useRef<string | null>(null);
  const mounted = useRef(false);
  const canWrite = useRef(writable);
  canWrite.current = writable;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!writable) {
      return;
    }
    return () => {
      if (session.current) {
        void finishRecording(win, session.current, false).catch(
          () => undefined,
        );
        session.current = null;
        if (mounted.current) {
          setRecording("idle");
        }
      }
    };
  }, [writable, win]);

  useEffect(() => {
    if (recording !== "recording") {
      return;
    }
    const timer = window.setInterval(() => {
      setSeconds((Date.now() - started.current) / 1000);
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    return api.onChange(() => {
      const next = layoutCards(api);
      setCards((previous) => {
        if (
          previous.length === next.length &&
          previous.every((card, index) => {
            const other = next[index];
            return (
              card.elementId === other.elementId &&
              card.note === other.note &&
              card.x === other.x &&
              card.y === other.y &&
              card.zoom === other.zoom &&
              card.width === other.width &&
              card.height === other.height &&
              card.angle === other.angle
            );
          })
        ) {
          return previous;
        }
        return next;
      });
    });
  }, [api]);

  useEffect(() => {
    const drop = (event: DragEvent) => {
      const transfer = event.dataTransfer;
      const files = Array.from(transfer?.files ?? []);
      const audio = files.filter(isAudioFile);
      if (!audio.length) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (!canWrite.current) {
        return;
      }
      const origin = viewportCoordsToSceneCoords(event, api.getAppState());
      void (async () => {
        let at: VoicePoint = origin;
        for (const file of audio) {
          try {
            const clip = await importVoiceNote(win, file);
            if (!mounted.current || !canWrite.current) {
              return;
            }
            addVoiceNote(api, { ...clip, title: file.name }, at);
            at = { x: at.x, y: at.y + 90 };
          } catch (err) {
            if (mounted.current) {
              setStatus(
                `${file.name} — ${voiceError(
                  err,
                  "Could not add the audio file.",
                )}`,
              );
            }
          }
        }
      })();
      const other = files.filter((file) => !isAudioFile(file));
      if (other.length && event.target) {
        const rest = new DataTransfer();
        other.forEach((file) => rest.items.add(file));
        event.target.dispatchEvent(
          new DragEvent("drop", {
            bubbles: true,
            cancelable: true,
            clientX: event.clientX,
            clientY: event.clientY,
            shiftKey: event.shiftKey,
            dataTransfer: rest,
          }),
        );
      }
    };
    host.addEventListener("drop", drop, true);
    return () => host.removeEventListener("drop", drop, true);
  }, [api, host, win]);

  const toggleRecording = async () => {
    setStatus("");
    if (recording === "idle") {
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
        n.toString(16),
      ).join("-");
      session.current = id;
      setRecording("starting");
      setSeconds(0);
      try {
        await recordVoiceNote(win, id);
        if (session.current === id) {
          started.current = Date.now();
          setRecording("recording");
        }
      } catch (err) {
        if (session.current === id) {
          session.current = null;
          setRecording("idle");
          setStatus(voiceError(err, "The microphone could not start."));
        }
      }
    } else if (recording === "recording" && session.current) {
      const id = session.current;
      const state = api.getAppState();
      const at = viewportCoordsToSceneCoords(
        {
          clientX: state.offsetLeft + state.width / 2,
          clientY: state.offsetTop + state.height / 2,
        },
        state,
      );
      setRecording("saving");
      try {
        const clip = await finishRecording(win, id, true);
        if (clip && session.current === id && canWrite.current) {
          addVoiceNote(
            api,
            { ...clip, title: courseText("Voice note") },
            {
              x: at.x - 150,
              y: at.y - 38,
            },
          );
        }
      } catch (err) {
        if (session.current === id) {
          setStatus(voiceError(err, "The recording could not be saved."));
        }
      } finally {
        if (session.current === id) {
          session.current = null;
          setRecording("idle");
        }
      }
    }
  };

  const recordingLabel = courseText(
    recording === "recording" ? "Stop recording" : "Record a voice note",
  );

  return (
    <>
      <div className="voice-cards">
        {cards.map((card) => (
          <div
            key={card.elementId}
            className="voice-card"
            data-expanded={expanded === card.elementId}
            style={{
              left: card.x + ((card.zoom - 1) * card.width) / 2,
              top: card.y + ((card.zoom - 1) * card.height) / 2,
              width: card.width,
              height: card.height,
              transform: `scale(${card.zoom}) rotate(${card.angle}rad)`,
            }}
          >
            <AudioCard
              note={card.note}
              win={win}
              open={expanded === card.elementId}
              onToggle={() =>
                setExpanded((current) =>
                  current === card.elementId ? null : card.elementId,
                )
              }
            />
          </div>
        ))}
      </div>
      {writable && (
        <div className="voice-tools">
          {status && (
            <div className="voice-tools__status" role="alert">
              {status}
            </div>
          )}
          {recording === "recording" && (
            <time aria-label={courseText("Recording")}>
              {formatDuration(seconds)}
            </time>
          )}
          <button
            type="button"
            className="vault-ibtn"
            data-testid="voice-note-record"
            aria-label={recordingLabel}
            title={recordingLabel}
            aria-pressed={recording === "recording"}
            disabled={recording === "starting" || recording === "saving"}
            onClick={() => void toggleRecording()}
          >
            {recording === "recording" ? playerStopFilledIcon : microphoneIcon}
          </button>
        </div>
      )}
    </>
  );
};
