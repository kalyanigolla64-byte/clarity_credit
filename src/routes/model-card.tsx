import { createFileRoute, Link } from "@tanstack/react-router";
import { getModel, MODEL_VERSION } from "../lib/credit-model";

export const Route = createFileRoute("/model-card")({ component: ModelCardPage });
const pct = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;

function ModelCardPage() {
  const model = getModel();
  const sections = [
    ["Intended use", "Pre-screening unsecured loans for students and small traders with thin credit files. The model is intended to support, not replace, a human credit officer."],
    ["Model", `Logistic Regression with L2 regularization on seven standardised features; linear SHAP-style contributions provide reason codes. Version ${MODEL_VERSION}. Training is deterministic (seed 42) and runs on the CPU.`],
    ["Data", `${(model.metrics.nTrain + model.metrics.nTest).toLocaleString()} simulated applicants inspired by Home Credit, German Credit and Give Me Some Credit patterns; ${pct(model.metrics.defaultRate)} default rate; 75/25 training/testing split.`],
    ["Features", "Debt-to-income ratio, income, on-time bill payments, savings, UPI activity, years active, and loan-to-income ratio. Gender is used for fairness auditing; age is used for age-band threshold selection."],
    ["Fairness", `Gender approval gap: ${pct(model.gaps.gender)}. Age approval gap: ${pct(model.gapsBefore.age)} before mitigation and ${pct(model.gaps.age)} after age-band threshold optimisation.`],
    ["Limitations", "The data is simulated and the model must be validated on representative real portfolio data before any real lending use. It is not intended for secured loans, business loans, or loans above ₹5 lakh. Monitor model drift regularly."],
  ];
  return (
    <div className="bg-aurora relative min-h-screen overflow-hidden font-sans text-foreground">
      <main className="relative mx-auto grid max-w-6xl gap-8 px-4 py-8 md:py-12">
        <header className="glass flex flex-wrap items-center justify-between gap-4 px-6 py-4">
  <Link to="/" className="font-display text-lg font-semibold">◈ Clarity<span className="text-gradient">Credit</span></Link>
  <nav className="flex flex-wrap items-center gap-2 text-xs">
    <Link to="/" className="rounded-full border border-glass-border px-3 py-2 hover:bg-glass">Dashboard</Link>
    <Link to="/fairness" className="rounded-full border border-glass-border px-3 py-2 hover:bg-glass">Fairness report</Link>
    <Link to="/model-card" className="rounded-full border border-glass-border px-3 py-2 hover:bg-glass">Model card</Link>
  </nav>
</header>
        <section className="grid gap-3 py-5">
          <p className="text-sm uppercase tracking-[0.3em] text-primary">Documentation · Transparency</p>
          <h1 className="font-display text-4xl font-bold md:text-5xl">Model card</h1>
          <p className="max-w-3xl text-muted-foreground">A concise document describing what this model is designed to do, how it was built, what information it uses, and where its limitations lie.</p>
        </section>
        <section className="glass p-6 md:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-sm text-muted-foreground">Model identifier</p><h2 className="font-display text-2xl font-semibold">{MODEL_VERSION}</h2></div>
            <span className="rounded-full border border-glass-border px-3 py-1 text-xs text-muted-foreground">CPU · deterministic demo</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {sections.map(([title, description], i) => (
              <article key={title} className="rounded-2xl border border-glass-border bg-glass p-5">
                <p className="mb-2 text-xs uppercase tracking-widest text-primary">0{i + 1}</p>
                <h3 className="mb-2 text-lg font-semibold">{title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="glass p-6 md:p-8">
          <h2 className="mb-2 text-xl font-semibold">Evaluation snapshot</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">ROC-AUC</p><p className="font-display text-3xl font-semibold">{model.metrics.auc.toFixed(3)}</p></div>
            <div><p className="text-xs text-muted-foreground">KS statistic</p><p className="font-display text-3xl font-semibold">{model.metrics.ks.toFixed(3)}</p></div>
            <div><p className="text-xs text-muted-foreground">Test records</p><p className="font-display text-3xl font-semibold">{model.metrics.nTest.toLocaleString()}</p></div>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">These metrics describe performance on simulated hold-out data and should not be interpreted as evidence of real-world lending performance.</p>
        </section>
        <footer className="pb-6 text-center text-xs text-muted-foreground">Model documentation should be updated whenever the model, data or intended use changes.</footer>
      </main>
    </div>
  );
}
