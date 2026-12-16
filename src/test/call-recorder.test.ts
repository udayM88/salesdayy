import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordConversation, recordingPreflight } from "@/lib/call-recorder";

const stopTrack = vi.fn();
const connect = vi.fn();
const disconnect = vi.fn();
const close = vi.fn<() => Promise<null>>().mockResolvedValue(null);
const sourceStreams: Array<MediaStream> = [];
let empty = false;
class TestStream {
  getTracks() {
    return [{ stop: stopTrack }];
  }
}
class TestContext {
  createMediaStreamDestination() {
    return { stream: new MediaStream() };
  }
  createMediaStreamSource(stream: MediaStream) {
    sourceStreams.push(stream);
    return { connect, disconnect };
  }
  resume() {
    return Promise.resolve();
  }
  close() {
    return close();
  }
}
class TestRecorder extends EventTarget {
  mimeType = "audio/webm;codecs=opus";
  static isTypeSupported(type: string) {
    return type.startsWith("audio/webm");
  }
  start() {
    this.dispatchEvent(new Event("start"));
  }
  stop() {
    this.dispatchEvent(
      new MessageEvent("dataavailable", { data: new Blob(empty ? [] : ["captured two-way call"]) }),
    );
    this.dispatchEvent(new Event("stop"));
  }
}

beforeEach(() => {
  empty = false;
  sourceStreams.length = 0;
  vi.clearAllMocks();
  vi.stubGlobal("MediaStream", TestStream);
  vi.stubGlobal("AudioContext", TestContext);
  vi.stubGlobal("MediaRecorder", TestRecorder);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("automatic conversation recorder", () => {
  it("mixes local and remote call audio, then cleans up after one stop", async () => {
    const local = new MediaStream();
    const remote = new MediaStream();
    const recording = recordConversation(local, remote);
    expect(sourceStreams).toEqual([local, remote]);
    expect(connect).toHaveBeenCalledTimes(2);
    const [first, second] = await Promise.all([recording.stop(), recording.stop()]);
    expect(first).toBe(second);
    expect(first.blob.size).toBeGreaterThan(0);
    expect(first.extension).toBe("webm");
    expect(disconnect).toHaveBeenCalledTimes(2);
    expect(stopTrack).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("reports missing audio rather than manufacturing a recording", async () => {
    empty = true;
    const recording = recordConversation(new MediaStream(), new MediaStream());
    await expect(recording.stop()).rejects.toThrow("No call audio was captured.");
  });
  it("checks microphone permission and immediately releases the preflight stream", async () => {
    const getUserMedia = vi.fn().mockResolvedValue(new MediaStream());
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    await recordingPreflight();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });
});
