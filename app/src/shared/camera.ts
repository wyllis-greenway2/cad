// What the live scan's screen (`ui/scancamera.ts`) needs of a camera (`platform/camera.ts`), a trial (`q_photo_to_cad`).

/** Where the camera looks: round the object (0 to 360, from where the phone says) and how far down (0 level, 90 straight down). */
export interface Look { round: number; down: number }
export interface FrameRead { moved: number; sharp: number; light: number; glare: number; detail: number }
export interface Camera {
  video: HTMLVideoElement;
  /** judge the picture now */
  read(): FrameRead | null;
  /** the way the phone is turned; null where it does not say */
  look(): Look | null;
  take(): Promise<Blob | null>;
  stop(): void;
}
