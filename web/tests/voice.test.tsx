import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { HttpApi } from "@/lib/api/http";
import { tokenStore } from "@/lib/api/token";

const voiceEnabled = vi.fn();
const transcribe = vi.fn();
vi.mock("@/lib/api", () => ({ getApi: () => ({ voiceEnabled, transcribe }) }));
const send = vi.fn();
const stopSpeech = vi.fn();
vi.mock("@/lib/state/GenieProvider", () => ({
  COMPOSER_ID: "genie-composer",
  useGenie: () => {
    const [draft, setDraft] = useState("");
    return { draft, setDraft, send, stop: vi.fn(), chat: { streaming: false }, speech: { stop: stopSpeech } };
  },
}));

import { Composer } from "@/components/chat/Composer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const stopTrack = vi.fn();
const getUserMedia = vi.fn();
class FakeRecorder {
  static isTypeSupported = (t: string) => t.startsWith("audio/webm");
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["sound"]) });
    this.onstop?.();
  }
}

let root: Root;
let host: HTMLElement;
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label='${label}']`);
const click = (label: string) => act(async () => button(label)!.click());
const box = () => host.querySelector("textarea")!;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  voiceEnabled.mockReset().mockResolvedValue(true);
  transcribe.mockReset().mockResolvedValue("masala dosa under 300");
  send.mockReset();
  stopTrack.mockReset();
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const render = () => act(async () => root.render(<Composer />));

describe("voice input", () => {
  it("puts the words in the box and never sends them", async () => {
    await render();
    await click("Speak your message");
    expect(host.textContent).toContain("Listening");
    expect(host.textContent).toContain("Sarvam AI");
    await pass(2000);
    await click("Finish recording");
    expect(transcribe.mock.calls[0]![0].type).toBe("audio/webm");
    expect(box().value).toBe("masala dosa under 300");
    expect(send).not.toHaveBeenCalled();
    expect(stopTrack).toHaveBeenCalled(); // the microphone is released
    await click("Send");
    expect(send).toHaveBeenCalledWith("masala dosa under 300", true); // dictated, so the reply is spoken
    expect(stopSpeech).toHaveBeenCalled(); // Genie goes quiet before the microphone opens
  });

  it("shows that it hears the user, and warns when it hears nothing", async () => {
    let loud = 0;
    const close = vi.fn(async () => {});
    vi.stubGlobal("AudioContext", class {
      state = "running";
      createAnalyser = () => ({ fftSize: 0, getByteTimeDomainData: (a: Uint8Array) => a.fill(128 + loud) });
      createMediaStreamSource = () => ({ connect: vi.fn() });
      close = close;
    });
    const tallest = () => Math.max(...[...host.querySelectorAll<HTMLElement>("[style*=scaleY]")].map((b) => Number(/scaleY\((.+)\)/.exec(b.style.transform)![1])));
    await render();
    await click("Speak your message");
    await pass(1000);
    expect(tallest()).toBe(0.15);
    expect(host.textContent).not.toContain("can't hear you");
    await pass(4000);
    expect(host.textContent).toContain("can't hear you");
    loud = 20;
    await pass(200);
    expect(tallest()).toBeGreaterThan(0.8);
    expect(host.textContent).not.toContain("can't hear you");
    loud = 0;
    await pass(6000); // a pause after speaking is not a problem
    expect(host.textContent).not.toContain("can't hear you");
    await click("Finish recording");
    expect(close).toHaveBeenCalled();
    expect(box().value).toBe("masala dosa under 300");
  });

  it("makes no claim about sound when the browser can't measure it", async () => {
    await render();
    await click("Speak your message");
    await pass(8000);
    expect(host.textContent).toContain("Speak now");
    expect(host.textContent).not.toContain("can't hear you");
  });

  it("stops by itself at the time limit", async () => {
    await render();
    await click("Speak your message");
    await pass(25_000);
    expect(transcribe).toHaveBeenCalledTimes(1);
    expect(button("Speak your message")).not.toBeNull();
  });

  it("discards a recording, and releases the microphone when the page is left", async () => {
    await render();
    await click("Speak your message");
    await pass(2000);
    await click("Discard recording");
    expect(transcribe).not.toHaveBeenCalled();
    expect(stopTrack).toHaveBeenCalledTimes(1);
    await click("Speak your message");
    await act(async () => root.render(null));
    expect(stopTrack).toHaveBeenCalledTimes(2);
  });

  it("explains a blocked microphone, a very short tap and a failed service", async () => {
    await render();
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error(), { name: "NotAllowedError" }));
    await click("Speak your message");
    expect(host.querySelector("[role=alert]")!.textContent).toContain("blocked");
    await click("Speak your message");
    await click("Finish recording");
    expect(host.querySelector("[role=alert]")!.textContent).toContain("too short");
    transcribe.mockRejectedValueOnce(new ApiError("http", "trouble", 503));
    await click("Speak your message");
    await pass(1000);
    await click("Finish recording");
    expect(host.querySelector("[role=alert]")!.textContent).toContain("type your message instead");
  });

  it("shows no microphone when the server or the browser can't do it", async () => {
    voiceEnabled.mockResolvedValue(false);
    await render();
    expect(button("Speak your message")).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);
    voiceEnabled.mockClear();
    vi.stubGlobal("MediaRecorder", undefined);
    await render();
    expect(button("Speak your message")).toBeNull();
    expect(voiceEnabled).not.toHaveBeenCalled();
    expect(button("Send")).not.toBeNull();
  });

  it("uploads the clip itself, with its own type and the token", async () => {
    tokenStore.set("tok");
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{"text":"hi"}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const clip = new Blob(["sound"], { type: "audio/webm" });
    expect(await new HttpApi().transcribe(clip)).toBe("hi");
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect(init.body).toBe(clip);
    expect(init.headers).toMatchObject({ "Content-Type": "audio/webm", Authorization: "Bearer tok" });
  });
});
