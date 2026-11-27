export {};
declare global {
  interface Window {
    readonly gatherDesktop?: {
      readonly systemAudio: boolean;
      readonly platform: string;
      captureState(state: string): void;
    };
  }
}
