import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";

const voiceEnabled = vi.fn();
const speakReply = vi.fn();
vi.mock("@/lib/api", () => ({ getApi: () => ({ voiceEnabled, speakReply }) }));
import { useSpeech, type Speech } from "@/lib/useSpeech";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeAudio {
  static last: FakeAudio;
  src = "";
  onended: (() => void) | null = null;
  play = vi.fn(async () => {});
  pause = vi.fn();
  constructor() {
    FakeAudio.last = this;
  }
}

let speech: Speech;
let root: Root;
function Probe() {
  speech = useSpeech();
  return null;
}
beforeEach(async () => {
  vi.stubGlobal("Audio", FakeAudio);
  voiceEnabled.mockReset().mockResolvedValue(true);
  speakReply.mockReset().mockResolvedValue("data:audio/mpeg;base64,QUJD");
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

it("plays the reply, then goes quiet when it ends", async () => {
  expect(speech.state).toBe("idle");
  await act(() => speech.speak("c1"));
  expect(speakReply).toHaveBeenCalledWith("c1");
  expect(FakeAudio.last.src).toContain("QUJD");
  expect(speech.state).toBe("playing");
  act(() => FakeAudio.last.onended?.());
  expect(speech.state).toBe("idle");
});

it("never plays a reply that was stopped while it was loading", async () => {
  let arrive: (url: string) => void = () => {};
  speakReply.mockReturnValue(new Promise<string>((r) => (arrive = r)));
  let done: Promise<void>;
  act(() => void (done = speech.speak("c1")));
  expect(speech.state).toBe("loading");
  act(() => speech.stop());
  await act(async () => {
    arrive("late");
    await done;
  });
  expect(FakeAudio.last.play).not.toHaveBeenCalled();
  expect(speech.state).toBe("idle");
});

it("explains a failure, but not a browser that blocks sound", async () => {
  speakReply.mockRejectedValueOnce(new ApiError("http", "x", 503));
  await act(() => speech.speak("c1"));
  expect(speech.problem).toContain("couldn't be read aloud");
  FakeAudio.last.play.mockRejectedValueOnce(Object.assign(new Error(), { name: "NotAllowedError" }));
  await act(() => speech.speak("c1"));
  expect(speech.problem).toBeNull();
  expect(speech.state).toBe("idle");
});
