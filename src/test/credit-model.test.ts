import { describe, expect, it } from "vitest";
import { decide, getModel } from "../lib/credit-model";

describe("credit model success metrics", () => {
  const m = getModel();
  it("ROC-AUC is at least 0.75", () => expect(m.metrics.auc).toBeGreaterThanOrEqual(0.75));
  it("approval-rate gap between groups is under 10%", () => {
    expect(m.gaps.gender).toBeLessThan(0.1);
    expect(m.gaps.age).toBeLessThan(0.1);
  });
  it("decision is reproducible from stored inputs", () => {
    const a = { name: "A", age: 22, gender: "female" as const, employment: "student" as const, monthlyIncome: 12000, existingEmi: 1500, loanAmount: 60000, tenureMonths: 24, billsOnTimePct: 90, savings: 20000, upiTxnPerMonth: 40, yearsActive: 2 };
    const d1 = decide(a), d2 = decide(JSON.parse(JSON.stringify(a)));
    expect(d2.pd).toBe(d1.pd);
    expect(d2.hash).toBe(d1.hash);
  });
});
