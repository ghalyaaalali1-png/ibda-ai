import { profileValue, type LaunchProfile } from "@/features/launch-profile/profile";
import { abayaQuestions, generalQuestions, locationQuestion } from "@/features/onboarding/questions";
import { affectedModules } from "@/features/plan-modules/dependencies";
import type { ModuleKey } from "@/features/plan-modules/types";
import { changedFields, coreInfoFromProfile, parseAedRange } from "@/features/project/coreInfo";

/** The plan sections a founder sees; the three marketing modules are one section. */
export const planSections = ["assessment", "financials", "narrative", "setup", "suppliers", "marketing"] as const;
export type PlanSection = (typeof planSections)[number];

const sectionOf: Record<ModuleKey, PlanSection> = {
  assessment: "assessment",
  financials: "financials",
  narrative: "narrative",
  setup: "setup",
  suppliers: "suppliers",
  marketing_strategy: "marketing",
  marketing_execution: "marketing",
  marketing_calendar: "marketing",
};

/** Which plan sections an edit would update, and which stay as they are. */
export function editImpact(before: { idea: string; answers: LaunchProfile }, after: { idea: string; answers: LaunchProfile }) {
  const changed = changedFields(coreInfoFromProfile(before.idea, before.answers), coreInfoFromProfile(ideaToCompare(before, after), after.answers));
  const modules = affectedModules(changed);
  const update = planSections.filter((s) => modules.some((m) => sectionOf[m] === s));
  return { changed, update, keep: planSections.filter((s) => !update.includes(s)) };
}

/** The choices for an answer that has a fixed list (stored as these English values); null for free text. */
export function choicesFor(id: string): string[] | null {
  if (id === "budget") return null;
  const question = [locationQuestion, ...abayaQuestions, ...generalQuestions].find((q) => q.id === id);
  return question ? question.options : null;
}

/** A budget typed as a number, stored the way onboarding stores amounts ("AED 50,000"). */
export const budgetValue = (amount: number) => `AED ${Math.round(amount).toLocaleString("en-US")}`;

const EMIRATE_IN_ARABIC: Record<string, string> = {
  Dubai: "دبي",
  "Abu Dhabi": "أبوظبي",
  Sharjah: "الشارقة",
  Ajman: "عجمان",
  "Ras Al Khaimah": "رأس الخيمة",
  Fujairah: "الفجيرة",
  "Umm Al Quwain": "أم القيوين",
};

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A budget answer's single amount ("AED 12,000" → 12000); null for a range or nothing. */
function exactAmount(value: string | undefined) {
  const range = value ? parseAedRange(value) : null;
  return range && range.minAed !== null && range.minAed === range.maxAed ? range.minAed : null;
}

/** Rewrites an amount written as "12,000", "12000" or "12k", keeping how it was written. */
function replaceAmount(idea: string, from: number, to: number) {
  const forms = [from.toLocaleString("en-US"), String(from)];
  if (from % 1000 === 0) forms.push(`${from / 1000}k`);
  const pattern = new RegExp(`(?<![\\d.,])(?:${forms.map(escapeRegExp).join("|")})(?![\\d,]|\\.\\d)`, "gi");
  return idea.replace(pattern, (match) => {
    if (/k$/i.test(match)) return to % 1000 === 0 ? `${to / 1000}${match.slice(-1)}` : to.toLocaleString("en-US");
    return match.includes(",") ? to.toLocaleString("en-US") : String(to);
  });
}

/** Rewrites the emirate's name, in English and in Arabic. */
function replaceEmirate(idea: string, from: string, to: string) {
  let out = idea.replace(new RegExp(`\\b${escapeRegExp(from)}\\b`, "gi"), to);
  const fromAr = EMIRATE_IN_ARABIC[from];
  const toAr = EMIRATE_IN_ARABIC[to];
  if (fromAr && toAr) out = out.split(fromAr).join(toAr);
  return out;
}

/**
 * The idea text with the budget and emirate it mentions brought in line with
 * edited answers, so "with a budget of AED 12,000" reads AED 20,000 once the
 * budget is 20,000. Anything it can't match is left as written.
 */
export function syncIdea(idea: string, before: LaunchProfile, after: LaunchProfile) {
  let out = idea;
  const fromBudget = exactAmount(profileValue(before, "budget"));
  const toBudget = exactAmount(profileValue(after, "budget"));
  if (fromBudget && toBudget && fromBudget !== toBudget) out = replaceAmount(out, fromBudget, toBudget);
  const fromPlace = profileValue(before, "location");
  const toPlace = profileValue(after, "location");
  if (fromPlace && toPlace && fromPlace !== toPlace) out = replaceEmirate(out, fromPlace, toPlace);
  return out;
}

/**
 * The idea to compare when working out what an edit changed: an idea that only
 * follows the edited answers (see syncIdea) isn't a change of its own, so it
 * doesn't rebuild every section.
 */
export function ideaToCompare(before: { idea: string; answers: LaunchProfile }, after: { idea: string; answers: LaunchProfile }) {
  return syncIdea(before.idea, before.answers, after.answers) === after.idea ? before.idea : after.idea;
}
