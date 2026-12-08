// Offline, deterministic credit-risk model: synthetic first-time-borrower data,
// logistic regression trained in-browser, exact linear SHAP, fairness metrics.
export const MODEL_VERSION = "ecs-lr-1.0.0";
export const APPROVE_PD = 0.18;

export type Employment = "student" | "trader" | "salaried";
export type Gender = "female" | "male";
export interface Applicant {
  name: string;
  age: number;
  gender: Gender;
  employment: Employment;
  monthlyIncome: number;
  existingEmi: number;
  loanAmount: number;
  tenureMonths: number;
  billsOnTimePct: number;
  savings: number;
  upiTxnPerMonth: number;
  yearsActive: number;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export function newEmi(a: Pick<Applicant, "loanAmount" | "tenureMonths">) {
  const r = 0.14 / 12;
  const n = Math.max(1, a.tenureMonths);
  return (a.loanAmount * r) / (1 - Math.pow(1 + r, -n));
}

export const FEATURES = [
  { key: "dti", label: "Debt-to-income ratio" },
  { key: "income", label: "Monthly income" },
  { key: "bills", label: "On-time bill payments" },
  { key: "savings", label: "Savings buffer" },
  { key: "upi", label: "Digital transaction activity" },
  { key: "years", label: "Years in study/business/job" },
  { key: "loanToIncome", label: "Loan size vs income" },
] as const;
export type FeatureKey = (typeof FEATURES)[number]["key"];

export function featurize(a: Applicant): number[] {
  const dti = (a.existingEmi + newEmi(a)) / Math.max(1000, a.monthlyIncome);
  return [
    Math.min(dti, 2),
    Math.log10(Math.max(1000, a.monthlyIncome)),
    a.billsOnTimePct / 100,
    Math.log10(1 + a.savings),
    Math.log10(1 + a.upiTxnPerMonth),
    Math.min(a.yearsActive, 15),
    Math.min(a.loanAmount / Math.max(1000, a.monthlyIncome * 12), 3),
  ];
}

function synthApplicant(rnd: () => number, i: number): Applicant {
  const e: Employment = rnd() < 0.4 ? "student" : rnd() < 0.7 ? "trader" : "salaried";
  const gender: Gender = rnd() < 0.5 ? "female" : "male";
  const age = e === "student" ? 18 + Math.floor(rnd() * 8) : 21 + Math.floor(rnd() * 40);
  const base = e === "student" ? 9000 : e === "trader" ? 30000 : 40000;
  const monthlyIncome = Math.round(base * (0.4 + rnd() * 1.8));
  const tenureMonths = [12, 24, 36, 48][Math.floor(rnd() * 4)] ?? 24;
  return {
    name: `S${i}`,
    age,
    gender,
    employment: e,
    monthlyIncome,
    existingEmi: Math.round(monthlyIncome * rnd() * 0.35),
    loanAmount: Math.round(monthlyIncome * (1 + rnd() * 10)),
    tenureMonths,
    billsOnTimePct: Math.round(55 + rnd() * 45),
    savings: Math.round(monthlyIncome * rnd() * 6),
    upiTxnPerMonth: Math.round(rnd() * 120),
    yearsActive: Math.round(rnd() * Math.min(12, age - 17)),
  };
}

function trueDefault(a: Applicant, rnd: () => number) {
  const f = featurize(a);
  const z =
    -1.6 + 4.2 * ((f[0] ?? 0) - 0.4) - 1.1 * ((f[1] ?? 0) - 4.4) - 5.5 * ((f[2] ?? 0) - 0.8) -
    0.6 * ((f[3] ?? 0) - 4.3) - 0.7 * ((f[4] ?? 0) - 1.6) - 0.08 * ((f[5] ?? 0) - 4) +
    0.6 * ((f[6] ?? 0) - 0.5) + (rnd() - 0.5) * 1.6;
  return rnd() < sigmoid(z) ? 1 : 0;
}

export interface TrainedModel {
  mean: number[];
  std: number[];
  w: number[];
  b: number;
  baseLogit: number;
  metrics: { auc: number; ks: number; nTrain: number; nTest: number; defaultRate: number };
  fairness: { group: string; dimension: string; n: number; approvalRate: number; defaultRate: number; tpr: number }[];
  gaps: { gender: number; age: number };
  gapsBefore: { gender: number; age: number };
  thresholds: Record<AgeBand, number>;
}
export type AgeBand = "18–25" | "26–40" | "41+";
export const ageBand = (age: number): AgeBand => (age <= 25 ? "18–25" : age <= 40 ? "26–40" : "41+");

export function auc(scores: number[], y: number[]) {
  const idx = scores.map((s, i) => [s, y[i] ?? 0] as const).sort((p, q) => p[0] - q[0]);
  let rank = 0, sumPos = 0, nPos = 0;
  for (const [, label] of idx) {
    rank++;
    if (label === 1) { sumPos += rank; nPos++; }
  }
  const nNeg = idx.length - nPos;
  return (sumPos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg);
}
export function ks(scores: number[], y: number[]) {
  const idx = scores.map((s, i) => [s, y[i] ?? 0] as const).sort((p, q) => q[0] - p[0]);
  const nPos = y.filter((v) => v === 1).length, nNeg = y.length - nPos;
  let cp = 0, cn = 0, best = 0;
  for (const [, l] of idx) {
    if (l === 1) cp++; else cn++;
    best = Math.max(best, Math.abs(cp / nPos - cn / nNeg));
  }
  return best;
}

let cached: TrainedModel | null = null;
export function getModel(): TrainedModel {
  if (cached) return cached;
  const rnd = mulberry32(42);
  const N = 6000;
  const apps = Array.from({ length: N }, (_, i) => synthApplicant(rnd, i));
  const y = apps.map((a) => trueDefault(a, rnd));
  const X = apps.map(featurize);
  const nTr = 4500;
  const d = FEATURES.length;
  const mean = Array.from({ length: d }, (_, j) => X.slice(0, nTr).reduce((s, r) => s + (r[j] ?? 0), 0) / nTr);
  const std = Array.from({ length: d }, (_, j) =>
    Math.sqrt(X.slice(0, nTr).reduce((s, r) => s + ((r[j] ?? 0) - (mean[j] ?? 0)) ** 2, 0) / nTr) || 1);
  const Z = X.map((r) => r.map((v, j) => (v - (mean[j] ?? 0)) / (std[j] ?? 1)));
  const w = new Array<number>(d).fill(0);
  let b = 0;
  for (let it = 0; it < 300; it++) {
    const g = new Array<number>(d).fill(0);
    let gb = 0;
    for (let i = 0; i < nTr; i++) {
      const zi = Z[i] ?? [];
      const p = sigmoid(b + zi.reduce((s, v, j) => s + v * (w[j] ?? 0), 0));
      const e = p - (y[i] ?? 0);
      gb += e;
      for (let j = 0; j < d; j++) g[j] = (g[j] ?? 0) + e * (zi[j] ?? 0);
    }
    b -= (0.5 * gb) / nTr;
    for (let j = 0; j < d; j++) w[j] = (w[j] ?? 0) - 0.5 * ((g[j] ?? 0) / nTr + 0.001 * (w[j] ?? 0));
  }
  const score = (zi: number[]) => sigmoid(b + zi.reduce((s, v, j) => s + v * (w[j] ?? 0), 0));
  const testIdx = Array.from({ length: N - nTr }, (_, k) => k + nTr);
  const pd = testIdx.map((i) => score(Z[i] ?? []));
  const yt = testIdx.map((i) => y[i] ?? 0);
  const groups: { dimension: string; group: string; test: (a: Applicant) => boolean }[] = [
    { dimension: "Gender", group: "Female", test: (a) => a.gender === "female" },
    { dimension: "Gender", group: "Male", test: (a) => a.gender === "male" },
    { dimension: "Age", group: "18–25", test: (a) => a.age <= 25 },
    { dimension: "Age", group: "26–40", test: (a) => a.age > 25 && a.age <= 40 },
    { dimension: "Age", group: "41+", test: (a) => a.age > 40 },
  ];
  // Post-processing mitigation (Fairlearn ThresholdOptimizer-style): per age band
  // PD cut-offs fitted on training data so every band approves at the same rate.
  const trPd = Array.from({ length: nTr }, (_, i) => score(Z[i] ?? []));
  const target = trPd.filter((p) => p < APPROVE_PD).length / nTr;
  const thresholds = {} as Record<AgeBand, number>;
  for (const band of ["18–25", "26–40", "41+"] as AgeBand[]) {
    const ps = trPd.filter((_, i) => ageBand((apps[i] as Applicant).age) === band).sort((p, q) => p - q);
    thresholds[band] = Math.min(0.35, ps[Math.floor(target * ps.length)] ?? APPROVE_PD);
  }
  const build = (cut: (a: Applicant) => number) => groups.map((g) => {
    const ids = testIdx.map((i, k) => [i, k] as const).filter(([i]) => g.test(apps[i] as Applicant));
    const appr = ids.filter(([i, k]) => (pd[k] ?? 1) < cut(apps[i] as Applicant));
    const goods = ids.filter(([, k]) => yt[k] === 0);
    const goodsAppr = goods.filter(([i, k]) => (pd[k] ?? 1) < cut(apps[i] as Applicant));
    return {
      dimension: g.dimension,
      group: g.group,
      n: ids.length,
      approvalRate: appr.length / ids.length,
      defaultRate: ids.filter(([, k]) => yt[k] === 1).length / ids.length,
      tpr: goodsAppr.length / Math.max(1, goods.length),
    };
  });
  const before = build(() => APPROVE_PD);
  const fairness = build((a) => thresholds[ageBand(a.age)]);
  const gap = (dim: string, src = fairness) => {
    const r = src.filter((f) => f.dimension === dim).map((f) => f.approvalRate);
    return Math.max(...r) - Math.min(...r);
  };
  // SHAP baseline: mean standardized features are 0, so base logit = b.
  cached = {
    mean, std, w, b, baseLogit: b,
    metrics: { auc: auc(pd, yt), ks: ks(pd, yt), nTrain: nTr, nTest: N - nTr, defaultRate: y.reduce<number>((s, v) => s + v, 0) / N },
    fairness,
    gaps: { gender: gap("Gender"), age: gap("Age") },
    gapsBefore: { gender: gap("Gender", before), age: gap("Age", before) },
    thresholds,
  };
  return cached;
}

export interface Decision {
  pd: number;
  grade: "A" | "B" | "C" | "D" | "E";
  approved: boolean;
  threshold: number;
  shap: { key: FeatureKey; label: string; value: number; contribution: number; text: string }[];
  hash: string;
}

export function gradeOf(pd: number): Decision["grade"] {
  return pd < 0.06 ? "A" : pd < 0.12 ? "B" : pd < 0.2 ? "C" : pd < 0.3 ? "D" : "E";
}

function explain(key: FeatureKey, up: boolean, a: Applicant, raw: number): string {
  const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
  switch (key) {
    case "dti": return up ? `Your total monthly repayments would take ${Math.round(raw * 100)}% of your income, which is high.` : `Your repayments would use only ${Math.round(raw * 100)}% of your income.`;
    case "income": return up ? `Your monthly income of ${inr(a.monthlyIncome)} is lower than typical for this loan.` : `Your monthly income of ${inr(a.monthlyIncome)} supports repayment.`;
    case "bills": return up ? `Only ${a.billsOnTimePct}% of your utility/phone bills were paid on time.` : `You paid ${a.billsOnTimePct}% of your bills on time — a strong signal.`;
    case "savings": return up ? `Your savings of ${inr(a.savings)} give a small safety buffer.` : `Your savings of ${inr(a.savings)} provide a healthy buffer.`;
    case "upi": return up ? `Limited digital payment history (${a.upiTxnPerMonth} transactions a month).` : `Regular digital payment activity (${a.upiTxnPerMonth} transactions a month).`;
    case "years": return up ? `Short track record (${a.yearsActive} years) in your current activity.` : `Steady track record of ${a.yearsActive} years.`;
    case "loanToIncome": return up ? `The requested amount is large compared with your yearly income.` : `The requested amount is modest compared with your income.`;
  }
}

function fnv(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function decide(a: Applicant): Decision {
  const m = getModel();
  const x = featurize(a);
  const z = x.map((v, j) => (v - (m.mean[j] ?? 0)) / (m.std[j] ?? 1));
  const contribs = z.map((v, j) => v * (m.w[j] ?? 0));
  const logit = m.baseLogit + contribs.reduce((s, v) => s + v, 0);
  const pd = sigmoid(logit);
  const shap = FEATURES.map((f, j) => ({
    key: f.key, label: f.label, value: x[j] ?? 0, contribution: contribs[j] ?? 0,
    text: explain(f.key, (contribs[j] ?? 0) > 0, a, x[j] ?? 0),
  })).sort((p, q) => Math.abs(q.contribution) - Math.abs(p.contribution));
  const threshold = m.thresholds[ageBand(a.age)];
  return { pd, threshold, grade: gradeOf(pd), approved: pd < threshold, shap, hash: fnv(MODEL_VERSION + JSON.stringify(a)) };
}

/** Smallest single change that flips a rejection to approval. */
export function whatIf(a: Applicant): { label: string; applicant: Applicant }[] {
  const out: { label: string; applicant: Applicant }[] = [];
  const tryFind = (label: (v: number) => string, steps: number[], mk: (v: number) => Applicant) => {
    for (const v of steps) {
      const c = mk(v);
      if (decide(c).approved) { out.push({ label: label(v), applicant: c }); return; }
    }
  };
  const pct = Array.from({ length: 19 }, (_, i) => 0.95 - i * 0.05);
  tryFind((v) => `Lower your existing EMI to ₹${Math.round(a.existingEmi * v).toLocaleString("en-IN")}`, pct, (v) => ({ ...a, existingEmi: Math.round(a.existingEmi * v) }));
  tryFind((v) => `Borrow ₹${Math.round(a.loanAmount * v).toLocaleString("en-IN")} instead`, pct, (v) => ({ ...a, loanAmount: Math.round(a.loanAmount * v) }));
  tryFind((v) => `Stretch the tenure to ${v} months`, [24, 36, 48, 60, 72, 84].filter((t) => t > a.tenureMonths), (v) => ({ ...a, tenureMonths: v }));
  tryFind((v) => `Raise on-time bill payments to ${v}%`, [70, 75, 80, 85, 90, 95, 100].filter((t) => t > a.billsOnTimePct), (v) => ({ ...a, billsOnTimePct: v }));
  return out;
}
