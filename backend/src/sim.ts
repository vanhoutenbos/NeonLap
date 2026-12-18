// Thin typed wrapper around the exact same deterministic sim core the web
// client uses. Keep web/sim.js as the single source of truth.
// @ts-ignore - shared UMD file has no TypeScript declarations
import SimModule from "../../web/sim.js";
import { SimInput } from "./types";

export interface SimState {
  finished: boolean;
  tick: number;
}

export interface SimAPI {
  TrackModel: new (spline: number[][]) => any;
  simulate: (model: any, inputs: SimInput[], maxSeconds: number) => SimState;
}

export const Sim: SimAPI = SimModule as SimAPI;

/** Sim runs at 60 Hz; the client stores times as round(tick * 1000 / 60). */
export function verifiedTimeMs(state: SimState): number {
  return Math.round(state.tick * 1000 / 60);
}
