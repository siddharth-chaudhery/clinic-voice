// All timestamps are ISO 8601 strings in the clinic's configured timezone
// (see ClinicProfile.timezone) — providers are responsible for interpreting
// them correctly for their backend.

export interface TimeRange {
  start: string;
  end: string;
}

export interface TimeSlot {
  start: string;
  end: string;
}

export interface BookingRequest {
  start: string;
  end?: string;
  patientName: string;
  reason?: string;
  phone?: string;
}

export interface Booking {
  id: string;
  start: string;
  end: string;
  patientName: string;
  status: "confirmed";
}
