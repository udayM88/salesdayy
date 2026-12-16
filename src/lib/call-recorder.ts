export type RecordedCall = { blob: Blob; seconds: number; extension: string };
export type CallRecorder = { stop: () => Promise<RecordedCall> };

export async function recordingPreflight(): Promise<void> {
  if (typeof MediaRecorder === "undefined" || navigator.mediaDevices === undefined) {
    throw new Error(
      "This browser cannot record calls. Use a current Chrome, Edge or Firefox browser.",
    );
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export function recordConversation(local: MediaStream, remote: MediaStream): CallRecorder {
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  const sources = [local, remote].map((stream) => context.createMediaStreamSource(stream));
  for (const source of sources) {
    source.connect(destination);
  }
  void context.resume();
  const mime = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  const recorder =
    mime === undefined
      ? new MediaRecorder(destination.stream)
      : new MediaRecorder(destination.stream, { mimeType: mime, audioBitsPerSecond: 32_000 });
  const chunks: Array<Blob> = [];
  const started = Date.now();
  let failure: Error | null = null;
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) {
      chunks.push(event.data);
    }
  });
  recorder.addEventListener("error", () => {
    failure = new Error("The browser could not finish the recording.");
  });
  recorder.start(1000);
  let stopped: Promise<RecordedCall> | null = null;
  return {
    stop: () => {
      stopped ??= new Promise<RecordedCall>((resolve, reject) => {
        recorder.addEventListener(
          "stop",
          () => {
            const blob = new Blob(chunks, { type: recorder.mimeType });
            for (const source of sources) {
              source.disconnect();
            }
            for (const track of destination.stream.getTracks()) {
              track.stop();
            }
            void context.close();
            if (failure !== null || blob.size === 0) {
              reject(failure ?? new Error("No call audio was captured."));
              return;
            }
            resolve({
              blob,
              seconds: Math.max(0, Math.round((Date.now() - started) / 1000)),
              extension: recorder.mimeType.includes("mp4")
                ? "m4a"
                : recorder.mimeType.includes("ogg")
                  ? "ogg"
                  : "webm",
            });
          },
          { once: true },
        );
        recorder.stop();
      });
      return stopped;
    },
  };
}
