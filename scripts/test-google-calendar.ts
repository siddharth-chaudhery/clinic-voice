import { DateTime } from "luxon";
import { config } from "../src/config.js";
import { createGoogleCalendarProvider } from "../src/scheduling/googleCalendarProvider.js";

async function main() {
  const clinicProfile = config.clinic;
  const provider = createGoogleCalendarProvider(clinicProfile);

  const zone = clinicProfile.timezone;
  const start = DateTime.now().setZone(zone).plus({ days: 1 }).set({ hour: 0, minute: 0, second: 0, millisecond: 0 });
  const end = start.plus({ days: 1 });

  console.log(`Fetching availability for ${start.toISODate()} (${zone})...`);
  const slots = await provider.getAvailability({ start: start.toISO() as string, end: end.toISO() as string });
  console.log(`Found ${slots.length} free slots.`);
  console.log(slots.slice(0, 5));

  if (process.argv.includes("--book")) {
    const bookingStart = slots[0]?.start;
    if (!bookingStart) {
      console.log("No free slot available to test booking.");
      return;
    }
    console.log(`Creating test booking at ${bookingStart}...`);
    const booking = await provider.createBooking({
      start: bookingStart,
      patientName: "Test Patient (clinic-voice diagnostic)",
      reason: "Automated credential test - safe to ignore/cancel",
    });
    console.log("Booking created:", booking);

    console.log("Cancelling test booking...");
    await provider.cancelBooking(booking.id);
    console.log("Booking cancelled. Round trip successful.");
  }
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
