import type { DateTime } from "luxon";
import type { ClinicProfile } from "../clinic/profile.js";

// Thrown instead of a plain Error so callers (see handleFunctionCall in
// realtimeBridge.ts) can recognize this specific failure and have the model
// recover in-call — offer the caller a valid time — instead of the generic
// apologize-and-hand-off-to-staff fallback used for real failures.
export class OutsideWorkingHoursError extends Error {
  constructor(public readonly workingHours: ClinicProfile["workingHours"]) {
    super(
      `Requested time is outside clinic working hours (${workingHours.startHour}:00–${workingHours.endHour}:00).`,
    );
    this.name = "OutsideWorkingHoursError";
  }
}

// Shared across all scheduling providers so DE and IN enforce clinic hours
export function isWithinWorkingHours(start: DateTime, end: DateTime, clinicProfile: ClinicProfile): boolean {
  if (!start.hasSame(end, "day")) {
    return false;
  }

  const startMinutes = clinicProfile.workingHours.startHour * 60;
  const endMinutes = clinicProfile.workingHours.endHour * 60;
  const slotStartMinutes = start.hour * 60 + start.minute;
  const slotEndMinutes = end.hour * 60 + end.minute;

  return slotStartMinutes >= startMinutes && slotEndMinutes <= endMinutes;
}
