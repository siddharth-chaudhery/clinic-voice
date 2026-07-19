// Everything market-specific (DE vs IN) must be read from here, not
// hardcoded into scheduling/compliance/call-handling logic. See project
// memory "no-market-leakage" for why this matters.

export type Market = "DE" | "IN";
export type SchedulingProviderKind = "tomedo" | "google-calendar";
export type ComplianceProfileKind = "gdpr-de" | "dpdp-in";

export interface ClinicProfile {
  market: Market;
  timezone: string;
  schedulingProvider: SchedulingProviderKind;
  emrEnabled: boolean;
  complianceProfile: ComplianceProfileKind;
  workingHours: {
    startHour: number;
    endHour: number;
  };
  slotMinutes: number;
}

type MarketDefaults = Pick<ClinicProfile, "market" | "schedulingProvider" | "emrEnabled" | "complianceProfile" | "timezone">;

const MARKET_DEFAULTS: Record<Market, MarketDefaults> = {
  DE: {
    market: "DE",
    schedulingProvider: "tomedo",
    emrEnabled: false,
    complianceProfile: "gdpr-de",
    timezone: "Europe/Berlin",
  },
  IN: {
    market: "IN",
    schedulingProvider: "google-calendar",
    emrEnabled: true,
    complianceProfile: "dpdp-in",
    timezone: "Asia/Kolkata",
  },
};

function isMarket(value: string): value is Market {
  return value === "DE" || value === "IN";
}

export function loadClinicProfile(env: NodeJS.ProcessEnv = process.env): ClinicProfile {
  const marketValue = env.CLINIC_MARKET || "IN";
  if (!isMarket(marketValue)) {
    throw new Error(`Unsupported CLINIC_MARKET: "${marketValue}" (expected "DE" or "IN")`);
  }

  const defaults = MARKET_DEFAULTS[marketValue];

  return {
    ...defaults,
    timezone: env.CLINIC_TIMEZONE || defaults.timezone,
    workingHours: {
      startHour: Number(env.CLINIC_WORKING_HOURS_START || 9),
      endHour: Number(env.CLINIC_WORKING_HOURS_END || 17),
    },
    slotMinutes: Number(env.APPOINTMENT_SLOT_MINUTES || 30),
  };
}
