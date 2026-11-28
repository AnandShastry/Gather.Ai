export {};
declare global {
  interface Window {
    readonly vakyasmritiDesktop?: {
      readonly systemAudio: boolean;
      readonly platform: string;
      captureState(state: string): void;
    };
  }
}
