export interface InputCheck {
  ok: boolean;
  reason?: string;
  span_ms?: number;
}

export interface VerificationResult {
  ok: boolean;
  status: "verified" | "rejected";
  reason?: string;
  verified_time_ms?: number;
  /** Three sector durations in ms (1/3 and 2/3 checkpoints); sums to verified_time_ms. */
  sector_times_ms?: number[];
  span_ms?: number;
}

export interface VerificationOptions {
  /** Set false only for deterministic replay tests (dev ghosts tap faster than humans). */
  enforcePlausibility?: boolean;
}

export interface SimLike {
  TrackModel: new (spline: number[][]) => { length: number };
  simulate: (model: any, inputs: any[], maxSeconds: number) => { finished: boolean; tick: number };
  createState?: (model: any) => any;
  step?: (state: any, pressed: boolean, model: any) => any;
  makeInputPlayer?: (inputs: any[]) => (tMs: number) => boolean;
}

export function validateInputs(inputs: unknown): InputCheck;
export function simulateVerified(
  sim: SimLike,
  spline: number[][],
  inputs: unknown,
  claimedMs: unknown,
  toleranceMs: unknown,
  options?: VerificationOptions
): VerificationResult;

declare const VerifyCore: {
  validateInputs: typeof validateInputs;
  simulateVerified: typeof simulateVerified;
  MIN_INPUTS: number;
  MAX_INPUTS: number;
  MIN_PRESS_INTERVAL_MS: number;
  MIN_SPAN_MS: number;
  MAX_SPAN_MS: number;
  DEFAULT_TOLERANCE_MS: number;
  SECTOR_FRACS: number[];
};
export default VerifyCore;
