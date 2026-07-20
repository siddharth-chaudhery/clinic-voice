// Script-based heuristic, not a general language detector — sufficient for
// distinguishing the languages this product actually supports (see
// ClinicProfile.languages). Devanagari script is an unambiguous signal for
// Hindi; anything else falls back to the clinic's primary configured
// language, since Latin script alone can't distinguish English from German.
//
// TODO(language-detection): Latin-script text (English vs German) is not
// actually detected, only assumed — see hasDevanagariScript callers in
// realtimeBridge.ts for how that gap is worked around via caller-language
// mirroring instead. To close it properly, add a statistical detector (e.g.
// "eld" or "franc-min", both offline/no-API) and only fall back to mirroring
// when the transcript is too short for the detector to be reliable — short
// phone utterances ("yes", "okay") will defeat any statistical detector
// regardless of library.
const DEVANAGARI_RANGE = /[ऀ-ॿ]/;

export function hasDevanagariScript(text: string): boolean {
  return DEVANAGARI_RANGE.test(text);
}

export function detectSpokenLanguage(text: string, clinicLanguages: string[]): string {
  if (hasDevanagariScript(text) && clinicLanguages.includes("hi")) {
    return "hi";
  }
  return clinicLanguages[0] ?? "en";
}
