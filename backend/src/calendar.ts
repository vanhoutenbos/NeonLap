// Thin typed wrapper around the shared UMD module. The algorithm itself lives
// in share/track-calendar.js — never fork it here.
// @ts-ignore - shared UMD file has no TypeScript declarations
import CalendarModule from "../../share/track-calendar.js";

export interface TrackCalendar {
  parseDateStr(s: string): { y: number; mo: number; d: number } | null;
  dateStrOf(dt: Date | number): string;
  shiftDateStr(s: string, deltaDays: number): string;
  isFriday(s: string): boolean;
  trackIdForDate(s: string, library: any): string | null;
  computeVariant(s: string, kind: string | null): string | null;
}

export const Calendar: TrackCalendar = CalendarModule as TrackCalendar;
