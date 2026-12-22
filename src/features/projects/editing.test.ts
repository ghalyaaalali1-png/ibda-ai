import { describe, expect, it } from "vitest";
import type { LaunchProfile } from "@/features/launch-profile/profile";
import { locationQuestion } from "@/features/onboarding/questions";
import { budgetValue, choicesFor, editImpact, syncIdea } from "./editing";

const answers: LaunchProfile = [
  { id: "business", label: "Business", value: "Home bakery" },
  { id: "location", label: "Location", value: "Dubai" },
  { id: "budget", label: "Budget", value: "AED 15,000" },
  { id: "channel", label: "Sales channel", value: "Online only" },
  { id: "stage", label: "Stage", value: "Just an idea" },
];
const idea = "A home bakery in Dubai";
const withAnswer = (id: string, value: string) => answers.map((f) => (f.id === id ? { ...f, value } : f));

describe("what an edit updates", () => {
  it("updates nothing when nothing changed", () => {
    expect(editImpact({ idea, answers }, { idea, answers }).update).toEqual([]);
  });

  it("keeps licences, suppliers and marketing when only the budget changes", () => {
    const impact = editImpact({ idea, answers }, { idea, answers: withAnswer("budget", "AED 40,000") });
    expect(impact.update).toEqual(["assessment", "financials", "narrative", "suppliers"]);
    expect(impact.keep).toEqual(["setup", "marketing"]);
  });

  it("updates only the assessment and the market section when the stage changes", () => {
    const impact = editImpact({ idea, answers }, { idea, answers: withAnswer("stage", "Researching") });
    expect(impact.update).toEqual(["assessment", "narrative"]);
  });

  it("updates every section when the business itself changes", () => {
    const impact = editImpact({ idea, answers }, { idea, answers: withAnswer("business", "Cupcake truck") });
    expect(impact.keep).toEqual([]);
  });
});

describe("edit form choices", () => {
  it("offers fixed choices where onboarding has them, free text otherwise", () => {
    expect(choicesFor("location")).toContain("Ras Al Khaimah");
    // Onboarding and the edit page list the same seven emirates, with no vague "Another emirate".
    expect(choicesFor("location")).toEqual(locationQuestion.options);
    expect(locationQuestion.options).toHaveLength(7);
    expect(locationQuestion.options).not.toContain("Another emirate");
    expect(choicesFor("channel")).toEqual(["Online only", "Physical location", "At the customer's location", "Both", "Not sure yet"]);
    expect(choicesFor("business")).toBeNull();
    expect(choicesFor("budget")).toBeNull();
  });

  it("stores a typed budget like onboarding does", () => {
    expect(budgetValue(40000)).toBe("AED 40,000");
  });
});

describe("the idea text after an edit", () => {
  const stated = "A home bakery in Dubai with a budget of AED 15,000";

  it("updates the budget and emirate the idea mentions, written the same way", () => {
    expect(syncIdea(stated, answers, withAnswer("budget", "AED 20,000"))).toBe("A home bakery in Dubai with a budget of AED 20,000");
    expect(syncIdea("Bakery, 15000 dirhams", answers, withAnswer("budget", "AED 20,000"))).toBe("Bakery, 20000 dirhams");
    expect(syncIdea("Bakery on 15k", answers, withAnswer("budget", "AED 22,500"))).toBe("Bakery on 22,500");
    expect(syncIdea(stated, answers, withAnswer("location", "Ras Al Khaimah"))).toBe(
      "A home bakery in Ras Al Khaimah with a budget of AED 15,000",
    );
    expect(syncIdea("مخبز منزلي في دبي", answers, withAnswer("location", "Sharjah"))).toBe("مخبز منزلي في الشارقة");
  });

  it("leaves other numbers, ranges and unmatched text as written", () => {
    expect(syncIdea("Bakery with 150,000 followers", answers, withAnswer("budget", "AED 20,000"))).toBe("Bakery with 150,000 followers");
    expect(syncIdea(stated, answers, withAnswer("budget", "AED 25,000–75,000"))).toBe(stated);
    expect(syncIdea("A home bakery", answers, withAnswer("budget", "AED 20,000"))).toBe("A home bakery");
  });

  it("doesn't count the updated idea as a change of its own", () => {
    const after = withAnswer("budget", "AED 20,000");
    const impact = editImpact({ idea: stated, answers }, { idea: syncIdea(stated, answers, after), answers: after });
    expect(impact.keep).toEqual(["setup", "marketing"]);
    // An idea the founder rewrites still updates everything.
    expect(editImpact({ idea: stated, answers }, { idea: "A cupcake truck", answers: after }).keep).toEqual([]);
  });
});
