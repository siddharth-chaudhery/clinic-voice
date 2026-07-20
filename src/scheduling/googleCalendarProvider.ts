import { google, type calendar_v3 } from "googleapis";
import { DateTime, Interval } from "luxon";
import { config, requireEnv } from "../config.js";
import type { ClinicProfile } from "../clinic/profile.js";
import type { SchedulingProvider } from "./provider.js";
import type { Booking, BookingRequest, TimeRange, TimeSlot } from "./types.js";

export function createGoogleCalendarProvider(clinicProfile: ClinicProfile): SchedulingProvider {
  requireEnv({
    GOOGLE_CALENDAR_ID: config.googleCalendar.calendarId,
    GOOGLE_SERVICE_ACCOUNT_KEY: config.googleCalendar.serviceAccountKey,
  });

  const calendarId = config.googleCalendar.calendarId;
  const credentials = JSON.parse(config.googleCalendar.serviceAccountKey) as {
    client_email: string;
    private_key: string;
  };

  const auth = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });

  const calendar = google.calendar({ version: "v3", auth });

  return {
    getAvailability: (range) => getAvailability(calendar, calendarId, range, clinicProfile),
    createBooking: (details) => createBooking(calendar, calendarId, details, clinicProfile),
    cancelBooking: async (id) => {
      await calendar.events.delete({ calendarId, eventId: id });
    },
  };
}

function isWithinWorkingHours(start: DateTime, end: DateTime, clinicProfile: ClinicProfile): boolean {
  if (!start.hasSame(end, "day")) {
    return false;
  }

  const startMinutes = clinicProfile.workingHours.startHour * 60;
  const endMinutes = clinicProfile.workingHours.endHour * 60;
  const slotStartMinutes = start.hour * 60 + start.minute;
  const slotEndMinutes = end.hour * 60 + end.minute;

  return slotStartMinutes >= startMinutes && slotEndMinutes <= endMinutes;
}

async function getAvailability(
  calendar: calendar_v3.Calendar,
  calendarId: string,
  range: TimeRange,
  clinicProfile: ClinicProfile,
): Promise<TimeSlot[]> {
  const zone = clinicProfile.timezone;
  const rangeStart = DateTime.fromISO(range.start, { zone });
  const rangeEnd = DateTime.fromISO(range.end, { zone });

  if (!rangeStart.isValid || !rangeEnd.isValid || rangeEnd <= rangeStart) {
    throw new Error(`Invalid availability range: ${range.start} - ${range.end}`);
  }

  const freeBusy = await calendar.freebusy.query({
    requestBody: {
      timeMin: rangeStart.toUTC().toISO(),
      timeMax: rangeEnd.toUTC().toISO(),
      items: [{ id: calendarId }],
    },
  });

  const busyIntervals = (freeBusy.data.calendars?.[calendarId]?.busy || [])
    .filter((busy): busy is { start: string; end: string } => Boolean(busy.start && busy.end))
    .map((busy) => Interval.fromDateTimes(DateTime.fromISO(busy.start), DateTime.fromISO(busy.end)));

  const slots: TimeSlot[] = [];
  let cursor = rangeStart;

  while (cursor.plus({ minutes: clinicProfile.slotMinutes }) <= rangeEnd) {
    const slotEnd = cursor.plus({ minutes: clinicProfile.slotMinutes });

    if (isWithinWorkingHours(cursor, slotEnd, clinicProfile)) {
      const slotInterval = Interval.fromDateTimes(cursor, slotEnd);
      const overlapsBusy = busyIntervals.some((busy) => busy.isValid && busy.overlaps(slotInterval));

      if (!overlapsBusy) {
        slots.push({ start: cursor.toISO() as string, end: slotEnd.toISO() as string });
      }
    }

    cursor = slotEnd;
  }

  return slots;
}

async function createBooking(
  calendar: calendar_v3.Calendar,
  calendarId: string,
  details: BookingRequest,
  clinicProfile: ClinicProfile,
): Promise<Booking> {
  const zone = clinicProfile.timezone;
  const start = DateTime.fromISO(details.start, { zone });
  if (!start.isValid) {
    throw new Error(`Invalid booking start time: ${details.start}`);
  }

  const end = details.end ? DateTime.fromISO(details.end, { zone }) : start.plus({ minutes: clinicProfile.slotMinutes });
  if (!end.isValid || end <= start) {
    throw new Error(`Invalid booking end time: ${details.end ?? "(derived)"}`);
  }

  const response = await calendar.events.insert({
    calendarId,
    requestBody: {
      summary: `Appointment: ${details.patientName}`,
      description: details.reason,
      start: { dateTime: start.toUTC().toISO() ?? undefined, timeZone: zone },
      end: { dateTime: end.toUTC().toISO() ?? undefined, timeZone: zone },
    },
  });

  const event = response.data;
  if (!event.id || !event.start?.dateTime || !event.end?.dateTime) {
    throw new Error("Google Calendar did not return a valid event for the booking");
  }

  return {
    id: event.id,
    start: event.start.dateTime,
    end: event.end.dateTime,
    patientName: details.patientName,
    status: "confirmed",
  };
}
