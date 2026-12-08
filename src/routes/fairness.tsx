import { createFileRoute, Link } from "@tanstack/react-router";
import { getModel, MODEL_VERSION } from "../lib/credit-model";

export const Route = createFileRoute("/fairness")({ component: FairnessPage });
const pct = (n: number, d = 1) => `${(n * 100).toFixed(d)}%`;

function FairnessPage() {
  const model = getModel();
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
          <p className="text-sm uppercase tracking-[0.3em] text-primary">Responsible AI · Model audit</p>
          <h1 className="font-display text-4xl font-bold md:text-5xl">Fairness report</h1>
          <p className="max-w-3xl text-muted-foreground">This page checks how the model's decisions differ across demographic groups. It helps reviewers identify potential disparities; it does not by itself prove that the model is fair.</p>
        </section>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Gender approval gap", pct(model.gaps.gender), "Observed difference between gender groups"],
            ["Age approval gap", pct(model.gaps.age), `Before mitigation: ${pct(model.gapsBefore.age)}`],
            ["Test applicants", model.metrics.nTest.toLocaleString(), "Held-out evaluation data"],
            ["Model version", MODEL_VERSION, "Current model build"],
          ].map(([title, value, note]) => (
            <div key={title} className="glass p-5">
              <p className="text-xs text-muted-foreground">{title}</p>
              <p className="mt-2 break-words font-display text-2xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{note}</p>
            </div>
          ))}
        </section>
        <section className="glass p-6 md:p-8">
          <h2 className="mb-2 text-2xl font-semibold">Group-level results</h2>
          <p className="mb-6 text-sm text-muted-foreground">Results are calculated on the hold-out set of {model.metrics.nTest.toLocaleString()} simulated applicants. Age-band cut-offs are post-processed through threshold optimisation to target approval-rate differences within 10 percentage points.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead className="text-left text-muted-foreground"><tr><th className="py-3">Group</th><th>Count</th><th>Approval rate</th><th>Observed default</th><th>Good-borrower approval (TPR)</th></tr></thead>
              <tbody>{model.fairness.map((f) => (
                <tr key={f.group} className="border-t border-glass-border">
                  <td className="py-3"><span className="text-muted-foreground">{f.dimension} · </span>{f.group}</td>
                  <td>{f.n}</td>
                  <td><div className="flex items-center gap-2"><div className="h-1.5 w-24 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: pct(f.approvalRate) }} /></div>{pct(f.approvalRate)}</div></td>
                  <td>{pct(f.defaultRate)}</td><td>{pct(f.tpr)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
        <section className="glass p-6 md:p-8">
          <h2 className="mb-3 text-2xl font-semibold">How to read this report</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-glass-border bg-glass p-5"><h3 className="mb-2 font-semibold text-primary">Approval rate</h3><p className="text-sm text-muted-foreground">The share of applicants in a group who received an approval decision.</p></div>
            <div className="rounded-2xl border border-glass-border bg-glass p-5"><h3 className="mb-2 font-semibold text-primary">Observed default</h3><p className="text-sm text-muted-foreground">The share of applicants in the group labelled as having defaulted in the simulated evaluation data.</p></div>
            <div className="rounded-2xl border border-glass-border bg-glass p-5"><h3 className="mb-2 font-semibold text-primary">TPR</h3><p className="text-sm text-muted-foreground">True positive rate here means the share of non-defaulting applicants who were approved.</p></div>
            <div className="rounded-2xl border border-glass-border bg-glass p-5"><h3 className="mb-2 font-semibold text-primary">Important limitation</h3><p className="text-sm text-muted-foreground">The data is synthetic. Similar approval rates alone do not establish fairness or prove that a real lending system is unbiased.</p></div>
          </div>
        </section>
        <footer className="pb-6 text-center text-xs text-muted-foreground">Fairness metrics are an audit aid, not a guarantee of fair outcomes.</footer>
      </main>
    </div>
  );
}
