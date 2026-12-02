import { useEffect, useState } from "react";
import { ShieldAlert, RefreshCw, Download, CheckCircle2, Clock, XCircle } from "lucide-react";
import { apiFetch } from "../../utils/api";
import type { OperationalPreparationService } from "../../services/OperationalPreparationService";
type Readiness = Awaited<ReturnType<OperationalPreparationService["readiness"]>>;
export function downloadPreparation(value: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], {type: "application/json"}));
  const link = document.createElement("a"); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function OperationalReadinessPanel() {
  const [data, setData] = useState<Readiness>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    setBusy(true); setError(""); setData(undefined);
    try { setData(await apiFetch("/api/v1/stocktakes/operational-readiness")); }
    catch { setError("Readiness unavailable. Sign in and reconnect; no offline acceptance is supported."); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, []);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "VERIFIED":
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/80 border border-emerald-800 px-2.5 py-0.5 text-xs font-bold text-emerald-300"><CheckCircle2 className="w-3 h-3" />{status}</span>;
      case "IN PROGRESS":
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-950/80 border border-amber-800 px-2.5 py-0.5 text-xs font-bold text-amber-300"><Clock className="w-3 h-3" />{status}</span>;
      case "BLOCKED":
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-950/80 border border-rose-800 px-2.5 py-0.5 text-xs font-bold text-rose-300"><XCircle className="w-3 h-3" />{status}</span>;
      default:
        return <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-700 px-2.5 py-0.5 text-xs font-bold text-slate-300">{status}</span>;
    }
  };

  return <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5 text-slate-100 shadow-xl" aria-labelledby="operational-readiness-title" aria-busy={busy}>
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-950 border border-rose-800 text-rose-400">
          <ShieldAlert className="h-5 w-5" />
        </div>
        <div>
          <h2 id="operational-readiness-title" className="text-lg font-bold text-slate-100">Operational pilot preparation — NO-GO</h2>
          <p className="text-xs text-slate-400">Physical stock and valuation remain UNKNOWN. Attributed evidence and independent reviews can be collected below. Reviews do not confer operational verification, authorize balances or activate operations.</p>
        </div>
      </div>
      <button className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-slate-700 hover:text-white disabled:opacity-50" disabled={busy} onClick={() => void load()}>
        <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
        Refresh readiness
      </button>
    </header>
    {error && <p role="alert" className="rounded-xl border border-rose-800 bg-rose-950/80 p-3 text-sm text-rose-200">{error}</p>}
    {busy && <p role="status" className="text-xs text-slate-400">Loading readiness…</p>}
    {data && <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{data.gates.map(gate => <article key={gate.id} className="min-w-0 flex flex-col justify-between space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-4 hover:border-slate-700 transition">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-sm text-slate-200">{gate.label}</h3>
          {getStatusBadge(gate.status)}
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">{gate.next_action}</p>
      </article>)}</div>
      <details className="group rounded-xl border border-slate-800 bg-slate-950/40 p-4 transition">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-sm text-slate-200 hover:text-indigo-400">
          <span>Printer and scanner practical acceptance</span>
          <span className="text-xs text-slate-500 group-open:rotate-90 transition-transform">▸</span>
        </summary>
        <div className="mt-3 space-y-3 pt-3 border-t border-slate-800 text-xs text-slate-300">
          <ol className="list-decimal space-y-2 pl-6">{data.hardware.map(test => <li key={test.scenario}><strong className="text-slate-100">{test.status}:</strong> {test.scenario}</li>)}</ol>
          <p className="text-slate-400">Actual device records must identify operator, device, date, sample, result and independent reviewer. Record NOT TESTED, TEST IN PROGRESS, FAILED or VERIFIED externally with evidence; this screen cannot confer VERIFIED.</p>
        </div>
      </details>
      <details className="group rounded-xl border border-slate-800 bg-slate-950/40 p-4 transition">
        <summary className="flex min-h-11 cursor-pointer items-center justify-between font-semibold text-sm text-slate-200 hover:text-indigo-400">
          <span>Staff training and supervisor responsibilities</span>
          <span className="text-xs text-slate-500 group-open:rotate-90 transition-transform">▸</span>
        </summary>
        <div className="mt-3 grid gap-3 pt-3 border-t border-slate-800 md:grid-cols-2">
          {data.staff.map(test => <article key={test.workflow} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 space-y-1.5 text-xs">
            <h3 className="font-bold text-slate-200">{test.workflow} — {test.status}</h3>
            <p className="text-slate-400"><span className="text-slate-500">Existing role:</span> {test.role}</p>
            <p className="text-slate-300">{test.training}</p>
            <p className="text-slate-300">{test.scenario}</p>
            <p className="text-slate-400"><span className="text-slate-500">Required evidence:</span> {test.evidence}</p>
            <p className="text-rose-400/90"><span className="text-slate-500">Blocker:</span> {test.blocker}</p>
          </article>)}
        </div>
      </details>
      <div className="pt-2">
        <button className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition" onClick={() => downloadPreparation({...data, kind: "UNSIGNED PREPARATION PACK", evidence_class: "NO PHYSICAL ACCEPTANCE", submission: {operator_id: null, supervisor_id: null, observed_at: null, evidence_reference: null, sha256: null, result: null, remaining_blocker: null}}, "d6-unsigned-preparation.json")}>
          <Download className="h-4 w-4" />
          Export unsigned preparation pack
        </button>
      </div>
    </>}
  </section>;
}
