import type { DateTime } from "luxon";
import type { ClinicProfile } from "../clinic/profile.js";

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
