/** Microphone recording with the browser's MediaRecorder. */

export const MAX_SECONDS = 25; // Sarvam takes clips under 30 seconds
const MIN_MS = 400;
// Chrome, Edge and Firefox record WebM or Ogg; Safari records MP4.
const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

export function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined" && TYPES.some((t) => MediaRecorder.isTypeSupported(t))
  );
}

/** What to tell the user when the microphone can't be opened. */
export function micProblem(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "The microphone is blocked. Allow it in your browser's address bar, or type instead.";
  }
  if (name === "NotFoundError") return "No microphone was found. You can type instead.";
  return "The microphone couldn't be started. It may be in use by another app.";
}

/** Measures how loud the microphone is. Nothing is stored; if the browser can't do it, recording still works. */
function meter(stream: MediaStream): { level(): number | null; close(): void } {
  try {
    const audio = new AudioContext();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    audio.createMediaStreamSource(stream).connect(analyser);
    if (audio.state === "suspended") void audio.resume().catch(() => {});
    const samples = new Uint8Array(analyser.fftSize);
    return {
      level() {
        if (audio.state !== "running") return null;
        analyser.getByteTimeDomainData(samples);
        const power = samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length;
        return Math.min(1, Math.sqrt(power) * 6); // ordinary speech fills most of the scale
      },
      close: () => void audio.close().catch(() => {}),
    };
  } catch {
    return { level: () => null, close: () => {} };
  }
}

export interface Recording {
  /** How loud it is now, from 0 to 1, or null when the browser can't tell. */
  level(): number | null;
  /** Ends the recording. Resolves to the clip, or null when it was too short to hold any speech. */
  stop(): Promise<Blob | null>;
  /** Throws the recording away. */
  cancel(): void;
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
  const release = () => stream.getTracks().forEach((t) => t.stop()); // also turns off the browser's recording light
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: TYPES.find((t) => MediaRecorder.isTypeSupported(t)),
      audioBitsPerSecond: 32_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const ended = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });
    const startedAt = Date.now();
    recorder.start();
    const sound = meter(stream);
    const end = () => {
      sound.close();
      if (recorder.state !== "inactive") recorder.stop();
      release();
    };
    return {
      level: sound.level,
      async stop() {
        const long = Date.now() - startedAt >= MIN_MS;
        end();
        await ended;
        return long ? new Blob(chunks, { type: recorder.mimeType.split(";")[0] }) : null;
      },
      cancel: end,
    };
  } catch (err) {
    release();
    throw err;
  }
}
