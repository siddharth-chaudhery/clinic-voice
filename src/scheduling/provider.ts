import type { ClinicProfile } from "../clinic/profile.js";
import type { Booking, BookingRequest, TimeRange, TimeSlot } from "./types.js";

export interface SchedulingProvider {
  getAvailability(range: TimeRange): Promise<TimeSlot[]>;
  createBooking(details: BookingRequest): Promise<Booking>;
  cancelBooking(id: string): Promise<void>;
}

export async function createSchedulingProvider(clinicProfile: ClinicProfile): Promise<SchedulingProvider> {
  switch (clinicProfile.schedulingProvider) {
    case "google-calendar": {
      const { createGoogleCalendarProvider } = await import("./googleCalendarProvider.js");
      return createGoogleCalendarProvider(clinicProfile);
    }
    case "tomedo": {
      const { createTomedoProvider } = await import("./tomedoProvider.js");
      return createTomedoProvider(clinicProfile);
    }
    default: {
      const exhaustiveCheck: never = clinicProfile.schedulingProvider;
      throw new Error(`Unsupported scheduling provider: ${exhaustiveCheck}`);
    }
  }
}
