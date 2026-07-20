import type { ClinicProfile } from "../clinic/profile.js";
import type { SchedulingProvider } from "./provider.js";

// Tomedo has no public/sandbox API to build or test against yet. This stub
// keeps the SchedulingProvider interface satisfied so German (DE) clinic
// profiles wire up correctly end-to-end once real Tomedo API access exists —
// implement the three methods below without touching any other module.
//
// When implementing getAvailability/createBooking against the real Tomedo
// API, filter/validate slot start+end against clinicProfile.workingHours
// using isWithinWorkingHours from "./workingHours.js" — the same check the
// Google Calendar provider enforces — so DE and IN clinics honor hours
// identically.
export function createTomedoProvider(_clinicProfile: ClinicProfile): SchedulingProvider {
  return {
    async getAvailability() {
      throw new Error("TomedoProvider is not implemented yet — no Tomedo API access available.");
    },
    async createBooking() {
      throw new Error("TomedoProvider is not implemented yet — no Tomedo API access available.");
    },
    async cancelBooking() {
      throw new Error("TomedoProvider is not implemented yet — no Tomedo API access available.");
    },
  };
}
