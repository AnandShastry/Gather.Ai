import { describe, it, expect, vi } from "vitest";
import {
  LocalRecorder,
  type CaptureDependencies,
  type CaptureResult,
} from "./recorder";

class Track extends EventTarget {
  readyState = "live";
  stopped = false;
  constructor(public kind: string) {
    super();
  }
  stop() {
    this.stopped = true;
    this.readyState = "ended";
  }
}
class Stream {
  constructor(public tracks: Track[]) {}
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
}
const node = () => ({
  connect: vi.fn(),
  gain: { value: 1 },
  threshold: { value: 0 },
  ratio: { value: 0 },
  fftSize: 256,
  getFloatTimeDomainData: (buffer: Float32Array) => buffer.fill(0.1),
});
class Context {
  state = "running";
  closed = false;
  createMediaStreamDestination() {
    return { ...node(), stream: new Stream([new Track("audio")]) };
  }
  createDynamicsCompressor = node;
  createMediaStreamSource = node;
  createGain = node;
  createAnalyser = node;
  async close() {
    this.closed = true;
    this.state = "closed";
  }
  async resume() {
    this.state = "running";
  }
}
class Recorder {
  static instances: Recorder[] = [];
  static isTypeSupported(type: string) {
    return type.startsWith("audio/webm");
  }
  state = "inactive";
  mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(
    public stream: Stream,
    options: { mimeType: string },
  ) {
    this.mimeType = options.mimeType;
    Recorder.instances.push(this);
  }
  start() {
    this.state = "recording";
  }
  pause() {
    this.state = "paused";
  }
  resume() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["actual-test-bytes"]) });
    this.onstop?.();
  }
}
function setup(sharedAudio = true, nativeSystemAudio = false) {
  let clock = 0;
  const shared = new Stream([
      new Track("video"),
      ...(sharedAudio ? [new Track("audio")] : []),
    ]),
    microphone = new Stream([new Track("audio")]);
  const devices = {
    getDisplayMedia: vi.fn(async () => shared),
    getUserMedia: vi.fn(async () => microphone),
  };
  const callbacks = {
    state: vi.fn(),
    complete: vi.fn<(result: CaptureResult) => void>(),
    error: vi.fn(),
  };
  const engine = new LocalRecorder(callbacks, {
    devices,
    Recorder,
    Context,
    clock: () => clock,
    nativeSystemAudio,
  } as unknown as CaptureDependencies);
  return {
    engine,
    callbacks,
    devices,
    shared,
    microphone,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}
describe("local recording lifecycle", () => {
  it("mixes requested sources into audio-only output and releases every track", async () => {
    const { engine, callbacks, devices, shared, microphone, tick } = setup();
    await engine.start("microphone_and_shared_audio");
    tick(3000);
    expect(devices.getDisplayMedia).toHaveBeenCalledOnce();
    expect(devices.getUserMedia).toHaveBeenCalledOnce();
    expect(
      Recorder.instances
        .at(-1)
        ?.stream.getTracks()
        .map((t) => t.kind),
    ).toEqual(["audio"]);
    expect(engine.levels).toHaveLength(2);
    engine.stop();
    const result = callbacks.complete.mock.calls[0][0];
    expect(result.seconds).toBe(3);
    expect(result.extension).toBe("webm");
    expect(result.blob.size).toBeGreaterThan(0);
    expect(
      [...shared.getTracks(), ...microphone.getTracks()].every(
        (t) => t.stopped,
      ),
    ).toBe(true);
  });
  it("excludes paused time and supports stop while paused", async () => {
    const { engine, callbacks, tick } = setup();
    await engine.start("microphone");
    tick(10000);
    engine.pause();
    tick(20000);
    expect(engine.seconds).toBe(10);
    engine.resume();
    tick(5000);
    engine.pause();
    tick(5000);
    engine.stop();
    expect(callbacks.complete.mock.calls[0][0].seconds).toBe(15);
  });
  it("does not silently fall back when shared audio is missing", async () => {
    const { engine, devices, shared } = setup(false);
    await expect(engine.start("microphone_and_shared_audio")).rejects.toThrow(
      "No shared audio",
    );
    expect(shared.getTracks()[0].stopped).toBe(true);
    expect(devices.getUserMedia).not.toHaveBeenCalled();
    expect(engine.state).toBe("idle");
  });
  it("releases shared capture if microphone permission is denied", async () => {
    const { engine, devices, shared } = setup();
    devices.getUserMedia.mockRejectedValueOnce(new Error("denied"));
    await expect(engine.start("microphone_and_shared_audio")).rejects.toThrow(
      "denied",
    );
    expect(shared.getTracks().every((t) => t.stopped)).toBe(true);
  });
  it("retains a partial recording when the browser stops sharing", async () => {
    const { engine, shared, callbacks } = setup();
    await engine.start("shared_audio");
    shared.getTracks()[0].dispatchEvent(new Event("ended"));
    expect(callbacks.complete.mock.calls[0][0].stopReason).toContain(
      "source ended",
    );
    expect(engine.state).toBe("stopped");
  });
  it("cleans up if the component is closed while permissions are pending", async () => {
    const { engine, devices, microphone, callbacks } = setup();
    let resolve!: (s: Stream) => void;
    devices.getUserMedia.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const pending = engine.start("microphone");
    engine.dispose();
    resolve(microphone);
    await pending;
    expect(microphone.getTracks()[0].stopped).toBe(true);
    expect(callbacks.complete).not.toHaveBeenCalled();
  });
  it("stops and discards on dispose without publishing an uploadable result", async () => {
    const { engine, callbacks, microphone } = setup();
    await engine.start("microphone");
    engine.dispose();
    expect(microphone.getTracks()[0].stopped).toBe(true);
    expect(callbacks.complete).not.toHaveBeenCalled();
  });
});


describe("additional silent recording mode", () => {
  it("requires the companion and never falls back to browser/microphone-only", async () => {
    const {engine, devices} = setup();
    await expect(engine.start("silent_system_audio")).rejects.toThrow("Vakyasmriti Desktop");
    expect(devices.getDisplayMedia).not.toHaveBeenCalled();
    expect(devices.getUserMedia).not.toHaveBeenCalled();
  });
  it("requests native system audio plus mic and records only the mixed audio", async () => {
    const {engine, devices, callbacks, tick} = setup(true, true);
    await engine.start("silent_system_audio");
    expect(devices.getDisplayMedia).toHaveBeenCalledWith(expect.objectContaining({video:expect.objectContaining({displaySurface:"monitor"}), audio:true}));
    expect(devices.getUserMedia).toHaveBeenCalledOnce();
    expect(engine.levels.map(m=>m.name)).toEqual(["Meeting / system audio","Your microphone"]);
    expect(Recorder.instances.at(-1)?.stream.getTracks().map(t=>t.kind)).toEqual(["audio"]);
    tick(5000);engine.stop();
    expect(callbacks.complete.mock.calls[0][0].mode).toBe("silent_system_audio");
    expect(callbacks.complete.mock.calls[0][0].seconds).toBe(5);
  });
  it("rejects missing native audio and releases the screen track", async () => {
    const {engine, devices, shared} = setup(false, true);
    await expect(engine.start("silent_system_audio")).rejects.toThrow("No system audio");
    expect(shared.getTracks().every(t=>t.stopped)).toBe(true);
    expect(devices.getUserMedia).not.toHaveBeenCalled();
  });
  it("rejects macOS permission-denied tracks that arrive already ended", async () => {
    const {engine, shared, microphone, callbacks} = setup(true, true);
    shared.getAudioTracks()[0].readyState="ended";
    await expect(engine.start("silent_system_audio")).rejects.toThrow("System-audio capture ended");
    expect([...shared.getTracks(),...microphone.getTracks()].every(t=>t.stopped)).toBe(true);
    expect(callbacks.complete).not.toHaveBeenCalled();
  });
});
