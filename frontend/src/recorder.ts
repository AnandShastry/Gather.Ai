/** Browser and optional desktop loopback capture. No meeting bot and no content leaves the browser until upload. */
export type CaptureMode =
  | "microphone_and_shared_audio"
  | "microphone"
  | "shared_audio"
  | "silent_system_audio";
export type CaptureState =
  | "idle"
  | "acquiring"
  | "recording"
  | "paused"
  | "stopped";
export type CaptureResult = {
  blob: Blob;
  extension: string;
  seconds: number;
  startedAt: string;
  mode: CaptureMode;
  stopReason: string;
};
export type CaptureCallbacks = {
  state: (state: CaptureState) => void;
  complete: (result: CaptureResult) => void;
  error: (message: string) => void;
};
export type CaptureDependencies = {
  devices: MediaDevices;
  Recorder: typeof MediaRecorder;
  Context: typeof AudioContext;
  clock: () => number;
  nativeSystemAudio?: boolean;
};
const MAX_BYTES = 256 * 1024 * 1024;
export const MAX_RECORDING_SECONDS = 4 * 60 * 60;

export class LocalRecorder {
  private streams: MediaStream[] = [];
  private context: AudioContext | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private bytes = 0;
  private accumulated = 0;
  private intervalStart = 0;
  private startedAt = "";
  private mode: CaptureMode = "microphone";
  private reason = "Stopped by user";
  private disposed = false;
  private meters: {
    name: string;
    node: AnalyserNode;
    buffer: Float32Array<ArrayBuffer>;
  }[] = [];
  state: CaptureState = "idle";

  constructor(
    private callbacks: CaptureCallbacks,
    private deps: CaptureDependencies = {
      devices: navigator.mediaDevices,
      Recorder: MediaRecorder,
      Context: AudioContext,
      clock: () => performance.now(),
      nativeSystemAudio: typeof window !== "undefined" && window.vakyasmritiDesktop?.systemAudio === true,
    },
  ) {}

  get seconds() {
    return (
      (this.accumulated +
        (this.state === "recording"
          ? this.deps.clock() - this.intervalStart
          : 0)) /
      1000
    );
  }
  get levels() {
    return this.meters.map(({ name, node, buffer }) => {
      node.getFloatTimeDomainData(buffer);
      const rms = Math.sqrt(
        buffer.reduce((sum, sample) => sum + sample * sample, 0) /
          buffer.length,
      );
      return { name, value: Math.min(100, Math.round(rms * 250)) };
    });
  }
  private change(state: CaptureState) {
    this.state = state;
    if (!this.disposed) this.callbacks.state(state);
  }
  private release() {
    for (const stream of this.streams)
      for (const track of stream.getTracks()) track.stop();
    this.streams = [];
    this.meters = [];
    if (this.context && this.context.state !== "closed")
      void this.context.close().catch(() => {});
    this.context = null;
  }
  private watch(stream: MediaStream) {
    for (const track of stream.getTracks())
      track.addEventListener("ended", () =>
        this.stop("A capture source ended; partial recording saved"),
      );
  }
  async start(mode: CaptureMode) {
    if (this.state !== "idle")
      throw new Error("Recording has already been started");
    this.mode = mode;
    this.change("acquiring");
    try {
      const sources: { name: string; stream: MediaStream }[] = [];
      const silent = mode === "silent_system_audio";
      if (silent && !this.deps.nativeSystemAudio) throw new Error("Silent recording requires Vakyasmriti Desktop on Windows or macOS 14.2+. The existing browser recording options remain available.");
      if (mode !== "microphone") {
        if (!this.deps.devices.getDisplayMedia)
          throw new Error(
            "This browser cannot share meeting audio. Use Chrome or Edge, or select microphone-only recording.",
          );
        const shared = await this.deps.devices.getDisplayMedia({
          video: silent ? { displaySurface: "monitor", width: 320, height: 180, frameRate: 1 } : { displaySurface: "browser" },
          audio: true,
          systemAudio: "include",
          selfBrowserSurface: "exclude",
          surfaceSwitching: "exclude",
        } as DisplayMediaStreamOptions);
        this.streams.push(shared);
        if (this.disposed) {
          this.release();
          return;
        }
        if (!shared.getAudioTracks().length)
          throw new Error(
            silent ? "No system audio was provided. Check Vakyasmriti Desktop system-audio permissions; microphone-only fallback was not used." : "No shared audio was provided. Select the Teams or Meet browser tab and enable “Share tab audio”. Window/system audio may not be available on your OS.",
          );
        sources.push({ name: silent ? "Meeting / system audio" : "Meeting / shared audio", stream: shared });
      }
      if (mode !== "shared_audio") {
        const microphone = await this.deps.devices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        });
        this.streams.push(microphone);
        if (this.disposed) {
          this.release();
          return;
        }
        if (!microphone.getAudioTracks().length)
          throw new Error("No microphone audio track was provided");
        sources.push({ name: "Your microphone", stream: microphone });
      }
      // Capture permissions can be revoked while a second permission prompt is open.
      if (
        this.streams.some((s) =>
          s.getTracks().some((t) => t.readyState === "ended"),
        )
      )
        throw new Error(
          silent ? "System-audio capture ended before recording started. On macOS, allow Vakyasmriti Desktop in System Settings → Privacy & Security → Microphone and Screen & System Audio Recording, then relaunch it." : "Capture ended before recording could start. Please try again.",
        );
      this.context = new this.deps.Context();
      if (this.context.state === "suspended") await this.context.resume();
      if (this.disposed) {
        this.release();
        return;
      }
      const destination = this.context.createMediaStreamDestination();
      const compressor = this.context.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.ratio.value = 4;
      compressor.connect(destination);
      for (const { name, stream } of sources) {
        const source = this.context.createMediaStreamSource(stream);
        const gain = this.context.createGain();
        gain.gain.value = sources.length > 1 ? 0.7 : 1;
        source.connect(gain);
        gain.connect(compressor);
        const meter = this.context.createAnalyser();
        meter.fftSize = 256;
        source.connect(meter);
        this.meters.push({
          name,
          node: meter,
          buffer: new Float32Array(meter.fftSize),
        });
        this.watch(stream);
      }
      this.streams.push(destination.stream);
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "video/mp4",
      ].find((type) => this.deps.Recorder.isTypeSupported(type));
      if (!mimeType)
        throw new Error(
          "This browser has no supported recording codec. Use a current Chrome or Edge browser.",
        );
      this.recorder = new this.deps.Recorder(destination.stream, {
        mimeType,
        audioBitsPerSecond: 96000,
      });
      this.recorder.ondataavailable = (event) => {
        if (this.disposed || !event.data.size) return;
        this.chunks.push(event.data);
        this.bytes += event.data.size;
        if (this.bytes >= MAX_BYTES)
          this.stop(
            "Browser recording size limit reached; partial recording saved",
          );
      };
      this.recorder.onerror = () => {
        if (this.disposed) return;
        this.callbacks.error(
          "The browser reported a recording error. Any available partial audio will be retained.",
        );
        this.stop("Browser recording error");
      };
      this.recorder.onstop = () => {
        if (this.state === "recording") this.accumulated += this.deps.clock() - this.intervalStart;
        this.release();
        if (this.disposed) {
          this.chunks = [];
          return;
        }
        this.change("stopped");
        const blob = new Blob(this.chunks, {
          type: this.recorder?.mimeType || mimeType,
        });
        this.chunks = [];
        if (!blob.size) {
          this.callbacks.error(
            "The recording contains no audio data. Please try again.",
          );
          return;
        }
        this.callbacks.complete({
          blob,
          extension: mimeType.includes("mp4") ? "m4a" : "webm",
          seconds: this.seconds,
          startedAt: this.startedAt,
          mode: this.mode,
          stopReason: this.reason,
        });
      };
      this.startedAt = new Date().toISOString();
      this.intervalStart = this.deps.clock();
      this.recorder.start(1000);
      this.change("recording");
    } catch (error) {
      this.release();
      this.change("idle");
      throw error;
    }
  }
  pause() {
    if (this.state !== "recording" || !this.recorder) return;
    this.recorder.pause();
    this.accumulated += this.deps.clock() - this.intervalStart;
    this.change("paused");
  }
  resume() {
    if (this.state !== "paused" || !this.recorder) return;
    this.recorder.resume();
    this.intervalStart = this.deps.clock();
    this.change("recording");
  }
  stop(reason = "Stopped by user") {
    if (!this.recorder || !["recording", "paused"].includes(this.state)) return;
    if (this.state === "recording")
      this.accumulated += this.deps.clock() - this.intervalStart;
    this.reason = reason;
    // Change state before stop: implementations may synchronously deliver their final event.
    this.change("stopped");
    if (this.recorder.state !== "inactive") this.recorder.stop();
  }
  dispose() {
    this.disposed = true;
    this.stop();
    this.release();
    this.chunks = [];
  }
}
