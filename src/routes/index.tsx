import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { decide, getModel, whatIf, MODEL_VERSION, newEmi, type Applicant } from "../lib/credit-model";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Clarity Credit — Explainable Scoring for First-Time Borrowers" },
      { name: "description", content: "Probability of default, plain-language reason codes, decision letters and fairness checks — fully offline." },
      { property: "og:title", content: "Clarity Credit — Explainable Scoring" },
      { property: "og:description", content: "Fair, explainable credit decisions for students and small traders." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const PRESETS: Record<string, Applicant> = {
  Student: { name: "Ananya Rao", age: 21, gender: "female", employment: "student", monthlyIncome: 9000, existingEmi: 1800, loanAmount: 80000, tenureMonths: 24, billsOnTimePct: 78, savings: 6000, upiTxnPerMonth: 35, yearsActive: 2 },
  Trader: { name: "Ravi Kumar", age: 34, gender: "male", employment: "trader", monthlyIncome: 32000, existingEmi: 4000, loanAmount: 150000, tenureMonths: 36, billsOnTimePct: 92, savings: 60000, upiTxnPerMonth: 90, yearsActive: 6 },
};
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const pct = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;

function Glass({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`glass p-6 md:p-8 ${className}`}>{children}</section>;
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1.5 text-sm"><span className="text-muted-foreground">{label}</span>{children}</label>;
}
const inputCls = "rounded-xl border border-input bg-muted px-3 py-2 text-foreground outline-hidden focus:ring-2 focus:ring-ring";

function Index() {
  const model = getModel();
  const [a, setA] = useState<Applicant>(PRESETS["Student"] as Applicant);
  const d = useMemo(() => decide(a), [a]);
  const flips = useMemo(() => (d.approved ? [] : whatIf(a)), [a, d.approved]);
  const [wi, setWi] = useState<{ emi: number; loan: number } | null>(null);
  const [storageLoaded, setStorageLoaded] = useState(false);

  // Restore the last applicant and what-if values when returning to the dashboard.
  useEffect(() => {
    try {
      const saved = localStorage.getItem("clarity-credit-dashboard-state");
      if (saved) {
        const parsed = JSON.parse(saved) as {
          applicant?: Applicant;
          whatIf?: { emi: number; loan: number } | null;
        };
        if (parsed.applicant) setA({ ...PRESETS.Student, ...parsed.applicant });
        if (parsed.whatIf !== undefined) setWi(parsed.whatIf);
      }
    } catch {
      // Ignore invalid or unavailable browser storage and use the default values.
    } finally {
      setStorageLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!storageLoaded) return;
    try {
      localStorage.setItem(
        "clarity-credit-dashboard-state",
        JSON.stringify({ applicant: a, whatIf: wi }),
      );
    } catch {
      // The dashboard remains usable if browser storage is unavailable.
    }
  }, [a, wi, storageLoaded]);
  const sim = wi ? decide({ ...a, existingEmi: wi.emi, loanAmount: wi.loan }) : d;
  const set = <K extends keyof Applicant>(k: K, v: Applicant[K]) => { setA((p) => ({ ...p, [k]: v })); setWi(null); };
  const num = (k: keyof Applicant) => (
    <input type="number" className={inputCls} value={a[k] as number} onChange={(e) => set(k, Number(e.target.value) as never)} />
  );
  const maxAbs = Math.max(...d.shap.map((s) => Math.abs(s.contribution)), 0.01);
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="bg-aurora relative min-h-screen overflow-hidden font-sans text-foreground">
      <div aria-hidden className="animate-float pointer-events-none absolute -left-20 top-40 size-72 rounded-full bg-accent/30 blur-3xl" />
      <div aria-hidden className="animate-float pointer-events-none absolute right-0 top-[60rem] size-96 rounded-full bg-primary/20 blur-3xl" />
      <main className="relative mx-auto grid max-w-6xl gap-6 px-4 py-10 md:py-16">
        <header className="glass flex items-center justify-between px-6 py-4">
          <span className="font-display text-lg font-semibold">◈ Clarity<span className="text-gradient">Credit</span></span>
          <nav className="flex flex-wrap items-center gap-2 text-xs">
            <Link to="/" className="rounded-full bg-primary/15 px-3 py-2 text-primary">Dashboard</Link>
            <Link to="/fairness" className="rounded-full border border-glass-border px-3 py-2 hover:bg-glass">Fairness report</Link>
            <Link to="/model-card" className="rounded-full border border-glass-border px-3 py-2 hover:bg-glass">Model card</Link>
          </nav>
          <span className="hidden rounded-full border border-glass-border px-3 py-1 text-xs text-muted-foreground md:inline">Offline · CPU · {MODEL_VERSION}</span>
        </header>

        <div className="grid gap-6 py-6 text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-primary">Explainable credit scoring</p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight md:text-6xl">Fair lending for people with <span className="text-gradient">no credit history yet</span></h1>
          <p className="mx-auto max-w-2xl text-muted-foreground">Every decision comes with a probability of default, a risk grade, plain-language reasons and a letter the applicant can read — checked for fairness across gender and age.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["ROC-AUC", model.metrics.auc.toFixed(3), "target ≥ 0.75"],
            ["KS statistic", model.metrics.ks.toFixed(3), "max separation"],
            ["Gender approval gap", pct(model.gaps.gender), "target < 10%"],
            ["Age approval gap", pct(model.gaps.age), `was ${pct(model.gapsBefore.age)} before mitigation`],
          ].map(([k, v, s]) => (
            <div key={k} className="glass p-5"><p className="text-xs text-muted-foreground">{k}</p><p className="font-display text-3xl font-semibold">{v}</p><p className="text-xs text-success">{s}</p></div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Glass>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-semibold">Applicant</h2>
              <div className="flex gap-2">{Object.keys(PRESETS).map((k) => (
                <button key={k} onClick={() => { setA(PRESETS[k] as Applicant); setWi(null); }} className="rounded-full border border-glass-border bg-muted px-3 py-1 text-xs hover:bg-glass">{k}</button>
              ))}</div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name"><input className={inputCls} value={a.name} onChange={(e) => set("name", e.target.value)} /></Field>
              <Field label="Occupation"><select className={inputCls} value={a.employment} onChange={(e) => set("employment", e.target.value as Applicant["employment"])}><option value="student">Student</option><option value="trader">Small trader</option><option value="salaried">Salaried</option></select></Field>
              <Field label="Age">{num("age")}</Field>
              <Field label="Gender (fairness audit only)"><select className={inputCls} value={a.gender} onChange={(e) => set("gender", e.target.value as Applicant["gender"])}><option value="female">Female</option><option value="male">Male</option></select></Field>
              <Field label="Monthly income (₹)">{num("monthlyIncome")}</Field>
              <Field label="Existing EMI (₹/month)">{num("existingEmi")}</Field>
              <Field label="Loan amount (₹)">{num("loanAmount")}</Field>
              <Field label="Tenure (months)">{num("tenureMonths")}</Field>
              <Field label="Bills paid on time (%)">{num("billsOnTimePct")}</Field>
              <Field label="Savings (₹)">{num("savings")}</Field>
              <Field label="UPI transactions / month">{num("upiTxnPerMonth")}</Field>
              <Field label="Years in study/business/job">{num("yearsActive")}</Field>
            </div>
          </Glass>

          <Glass className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Decision</p>
                <p className={`font-display text-4xl font-bold ${d.approved ? "text-success" : "text-destructive"}`}>{d.approved ? "Approved" : "Declined"}</p>
                <p className="mt-1 text-sm text-muted-foreground">New EMI {inr(newEmi(a))} · cut-off PD {pct(d.threshold)}</p>
              </div>
              <div className="grid size-24 shrink-0 place-items-center rounded-full border border-glass-border bg-glass text-center">
                <div><p className="font-display text-3xl font-bold text-gradient">{d.grade}</p><p className="text-[10px] text-muted-foreground">risk grade</p></div>
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-sm"><span>Probability of default</span><span className="font-semibold">{pct(d.pd)}</span></div>
              <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-linear-to-r from-success via-warning to-destructive" style={{ width: `${Math.min(100, d.pd * 200)}%` }} /></div>
            </div>
            <div>
              <h3 className="mb-3 font-semibold">Reason codes (SHAP)</h3>
              <ul className="grid gap-3">
                {d.shap.map((s, i) => (
                  <li key={s.key} className="grid gap-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="w-10 shrink-0 text-muted-foreground">R{String(i + 1).padStart(2, "0")}</span>
                      <div className="relative h-1.5 flex-1 rounded-full bg-muted">
                        <div className={`absolute top-0 h-1.5 rounded-full ${s.contribution > 0 ? "left-1/2 bg-destructive" : "right-1/2 bg-success"}`} style={{ width: `${(Math.abs(s.contribution) / maxAbs) * 50}%` }} />
                      </div>
                      <span className="w-14 shrink-0 text-right tabular-nums">{s.contribution > 0 ? "+" : ""}{s.contribution.toFixed(2)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{s.text}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">Red raises risk, green lowers it (log-odds contribution).</p>
            </div>
          </Glass>
        </div>

        <Glass>
          <h2 className="mb-1 text-2xl font-semibold">What-if explorer</h2>
          <p className="mb-6 text-sm text-muted-foreground">See which change would flip the outcome.</p>
          {!d.approved && flips.length > 0 && (
            <div className="mb-6 flex flex-wrap gap-2">{flips.map((f) => (
              <span key={f.label} className="rounded-full border border-success/40 bg-success/10 px-3 py-1 text-sm text-success">✓ {f.label}</span>
            ))}</div>
          )}
          <div className="grid gap-6 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <Field label={`Existing EMI: ${inr(wi?.emi ?? a.existingEmi)}`}><input type="range" min={0} max={Math.max(a.existingEmi, a.monthlyIncome * 0.6)} step={100} value={wi?.emi ?? a.existingEmi} onChange={(e) => setWi({ emi: Number(e.target.value), loan: wi?.loan ?? a.loanAmount })} className="accent-primary" /></Field>
            <Field label={`Loan amount: ${inr(wi?.loan ?? a.loanAmount)}`}><input type="range" min={5000} max={Math.max(a.loanAmount * 1.5, 10000)} step={1000} value={wi?.loan ?? a.loanAmount} onChange={(e) => setWi({ emi: wi?.emi ?? a.existingEmi, loan: Number(e.target.value) })} className="accent-primary" /></Field>
            <div className="rounded-2xl border border-glass-border bg-glass px-5 py-3 text-center">
              <p className="text-xs text-muted-foreground">Simulated</p>
              <p className={`font-display text-xl font-semibold ${sim.approved ? "text-success" : "text-destructive"}`}>{sim.approved ? "Approved" : "Declined"} · {sim.grade}</p>
              <p className="text-xs">PD {pct(sim.pd)}</p>
            </div>
          </div>
        </Glass>


        <div className="grid grid-cols-1 gap-6">
          <Glass>
            <div className="mb-4 flex items-center justify-between"><h2 className="text-2xl font-semibold">Decision letter</h2>
              <button onClick={() => navigator.clipboard.writeText(document.getElementById("letter")?.innerText ?? "")} className="rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground">Copy</button></div>
            <article id="letter" className="space-y-3 rounded-2xl border border-glass-border bg-background/40 p-6 text-sm leading-relaxed">
              <p className="text-muted-foreground">{today} · Ref {d.hash.toUpperCase()}</p>
              <p>Dear {a.name},</p>
              {d.approved ? (
                <p>We are pleased to tell you that your application for a loan of <b>{inr(a.loanAmount)}</b> over {a.tenureMonths} months has been <b>approved</b> with risk grade <b>{d.grade}</b>. Your estimated monthly instalment is {inr(newEmi(a))}.</p>
              ) : (
                <p>Thank you for applying for a loan of <b>{inr(a.loanAmount)}</b>. After careful review, we are unable to approve your application at this time. As required by regulation, here are the main reasons:</p>
              )}
              <ol className="list-decimal space-y-1 pl-5">{d.shap.filter((s) => (d.approved ? s.contribution < 0 : s.contribution > 0)).slice(0, 3).map((s) => <li key={s.key}>{s.text}</li>)}</ol>
              {!d.approved && flips[0] && <p>What could change the outcome: <b>{flips[0].label.toLowerCase()}</b>. You are welcome to reapply.</p>}
              <p>This decision was made by an automated model and did not use your gender. You may request a human review within 30 days.</p>
              <p>Sincerely,<br />Credit Decisions Team</p>
            </article>
          </Glass>
        </div>

        <footer className="pb-6 text-center text-xs text-muted-foreground">Runs entirely in your browser — no data leaves this device.</footer>
      </main>
    </div>
  );
}
