"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Hit = { id: string; name: string; employee_no: string };
type SupHit = { id: string; name: string; employee_no: string | null };
type Row = { work_date: string; status: string };

const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function SearchPage() {
  const supabase = createClient();
  const [q, setQ] = useState("");
  const [workers, setWorkers] = useState<Hit[]>([]);
  const [sups, setSups] = useState<SupHit[]>([]);
  const [selWorker, setSelWorker] = useState<Hit | null>(null);
  const [selSup, setSelSup] = useState<SupHit | null>(null);
  const [supWorkers, setSupWorkers] = useState<Hit[]>([]);
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setWorkers([]);
      setSups([]);
      return;
    }
    const t = setTimeout(async () => {
      const [w, s] = await Promise.all([
        supabase.from("workers").select("id, name, employee_no").or(`name.ilike.%${term}%,employee_no.ilike.%${term}%`).limit(30),
        supabase.from("supervisors").select("id, name, employee_no").or(`name.ilike.%${term}%,employee_no.ilike.%${term}%`).limit(10),
      ]);
      setWorkers(w.data ?? []);
      setSups(s.data ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!selSup) return;
    supabase
      .from("workers")
      .select("id, name, employee_no")
      .eq("supervisor_id", selSup.id)
      .order("name")
      .then(({ data }) => setSupWorkers(data ?? []));
  }, [selSup]);

  useEffect(() => {
    if (!selWorker) return;
    const [y, m] = month.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    supabase
      .from("attendance")
      .select("work_date, status")
      .eq("worker_id", selWorker.id)
      .gte("work_date", `${month}-01`)
      .lte("work_date", `${month}-${String(last).padStart(2, "0")}`)
      .order("work_date")
      .then(({ data }) => setRows(data ?? []));
  }, [selWorker, month]);

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold">Search</h1>
      <input
        className="input w-full max-w-md"
        placeholder="Worker or supervisor name / employee no"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="grid gap-5 md:grid-cols-2">
        <div className="card p-0">
          <p className="border-b border-zinc-100 px-4 py-2 text-xs font-medium text-zinc-500">Workers</p>
          <ul className="divide-y divide-zinc-100">
            {workers.map((w) => (
              <li key={w.id}>
                <button onClick={() => setSelWorker(w)} className="w-full px-4 py-2.5 text-left hover:bg-zinc-50">
                  <span className="font-medium">{w.name}</span> <span className="text-xs text-zinc-500">{w.employee_no}</span>
                </button>
              </li>
            ))}
            {workers.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">No results</li>}
          </ul>
        </div>

        <div className="card p-0">
          <p className="border-b border-zinc-100 px-4 py-2 text-xs font-medium text-zinc-500">Supervisors</p>
          <ul className="divide-y divide-zinc-100">
            {sups.map((s) => (
              <li key={s.id}>
                <button onClick={() => setSelSup(s)} className="w-full px-4 py-2.5 text-left hover:bg-zinc-50">
                  <span className="font-medium">{s.name}</span> <span className="text-xs text-zinc-500">{s.employee_no}</span>
                </button>
              </li>
            ))}
            {sups.length === 0 && <li className="px-4 py-3 text-sm text-zinc-500">No results</li>}
          </ul>
        </div>
      </div>

      {selSup && (
        <div className="card">
          <h2 className="mb-3 font-medium">{selSup.name} — workers ({supWorkers.length})</h2>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {supWorkers.map((w) => (
              <button key={w.id} onClick={() => setSelWorker(w)} className="rounded-md border border-zinc-200 px-3 py-2 text-left text-sm hover:bg-zinc-50">
                {w.name} <span className="text-xs text-zinc-500">{w.employee_no}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {selWorker && (
        <div className="card">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-medium">{selWorker.name}</h2>
              <p className="text-xs text-zinc-500">{selWorker.employee_no}</p>
            </div>
            <input type="month" className="input" value={month} onChange={(e) => setMonth(e.target.value)} />
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-zinc-500">Ee month lo records ledu.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-zinc-500">
                <tr>
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {rows.map((r) => (
                  <tr key={r.work_date}>
                    <td className="py-2">{r.work_date}</td>
                    <td className="py-2 capitalize">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
