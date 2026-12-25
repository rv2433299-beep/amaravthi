"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Status = "present" | "absent" | "late" | "leave";
type Sup = { id: string; name: string };
type Worker = { id: string; name: string; employee_no: string };

const STATUSES: Status[] = ["present", "absent", "late", "leave"];
const LABEL: Record<Status, string> = { present: "Present", absent: "Absent", late: "Late", leave: "Leave" };
const ACTIVE: Record<Status, string> = {
  present: "bg-emerald-600 border-emerald-600 text-white",
  absent: "bg-rose-600 border-rose-600 text-white",
  late: "bg-amber-500 border-amber-500 text-white",
  leave: "bg-zinc-600 border-zinc-600 text-white",
};
const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function AttendancePage() {
  const supabase = createClient();
  const [date, setDate] = useState(todayIST());
  const [supervisors, setSupervisors] = useState<Sup[]>([]);
  const [supId, setSupId] = useState("");
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [marks, setMarks] = useState<Record<string, Status>>({});
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase
      .from("supervisors")
      .select("id, name")
      .order("name")
      .then(({ data }) => {
        setSupervisors(data ?? []);
        if (data?.length === 1) setSupId(data[0].id);
      });
  }, []);

  useEffect(() => {
    if (!supId) {
      setWorkers([]);
      return;
    }
    supabase
      .from("workers")
      .select("id, name, employee_no")
      .eq("supervisor_id", supId)
      .eq("is_active", true)
      .order("name")
      .then(({ data }) => setWorkers(data ?? []));
  }, [supId]);

  useEffect(() => {
    if (workers.length === 0) {
      setMarks({});
      return;
    }
    supabase
      .from("attendance")
      .select("worker_id, status")
      .eq("work_date", date)
      .in("worker_id", workers.map((w) => w.id))
      .then(({ data }) =>
        setMarks(Object.fromEntries((data ?? []).map((r) => [r.worker_id, r.status as Status])))
      );
  }, [workers, date]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return workers;
    return workers.filter((w) => w.name.toLowerCase().includes(term) || w.employee_no.includes(term));
  }, [workers, q]);

  const counts = useMemo(() => {
    const c: Record<Status | "none", number> = { present: 0, absent: 0, late: 0, leave: 0, none: 0 };
    workers.forEach((w) => c[marks[w.id] ?? "none"]++);
    return c;
  }, [workers, marks]);

  async function save(rows: { worker_id: string; status: Status }[]) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const payload = rows.map((r) => ({
      worker_id: r.worker_id,
      work_date: date,
      status: r.status,
      marked_by: user?.id,
      marked_at: new Date().toISOString(),
    }));
    const { error } = await supabase.from("attendance").upsert(payload, { onConflict: "worker_id,work_date" });
    if (error) {
      setMsg("Save avvaledu: " + error.message);
      return false;
    }
    setMsg("");
    return true;
  }

  async function mark(workerId: string, status: Status) {
    if (await save([{ worker_id: workerId, status }])) {
      setMarks((m) => ({ ...m, [workerId]: status }));
    }
  }

  async function markAll(status: Status) {
    if (!workers.length) return;
    if (await save(workers.map((w) => ({ worker_id: w.id, status })))) {
      setMarks(Object.fromEntries(workers.map((w) => [w.id, status])));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-xl font-semibold">Mark attendance</h1>
        <div className="flex flex-wrap items-end gap-3">
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <select className="input min-w-56" value={supId} onChange={(e) => setSupId(e.target.value)}>
            <option value="">Supervisor select cheyyandi</option>
            {supervisors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {supId && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="rounded-md bg-white px-3 py-1.5 ring-1 ring-zinc-200">Total {workers.length}</span>
              {STATUSES.map((s) => (
                <span key={s} className="rounded-md bg-white px-3 py-1.5 ring-1 ring-zinc-200">
                  {LABEL[s]} {counts[s]}
                </span>
              ))}
              <span className="rounded-md bg-white px-3 py-1.5 ring-1 ring-zinc-200">Pending {counts.none}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input className="input" placeholder="Name / employee no" value={q} onChange={(e) => setQ(e.target.value)} />
              <button className="btn-outline" onClick={() => markAll("present")}>
                Anni Present
              </button>
            </div>
          </div>

          {msg && <p className="text-sm text-rose-600">{msg}</p>}

          <div className="card p-0">
            <ul className="divide-y divide-zinc-100">
              {shown.map((w) => (
                <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium">{w.name}</p>
                    <p className="text-xs text-zinc-500">{w.employee_no}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {STATUSES.map((s) => (
                      <button
                        key={s}
                        onClick={() => mark(w.id, s)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                          marks[w.id] === s ? ACTIVE[s] : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                        }`}
                      >
                        {LABEL[s]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
              {shown.length === 0 && <li className="px-4 py-6 text-sm text-zinc-500">Workers ledaru.</li>}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
