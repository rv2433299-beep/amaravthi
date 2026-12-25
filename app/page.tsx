import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ExportButtons from "@/components/ExportButtons";

const STATUSES = ["present", "absent", "late", "leave"] as const;
const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default async function Dashboard({ searchParams }: { searchParams: { date?: string } }) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") ? searchParams.date! : todayIST();

  const { data: me } = await supabase
    .from("profiles")
    .select("full_name, role, is_active, valid_from, valid_until")
    .eq("id", user.id)
    .single();

  const now = Date.now();
  const expired =
    !me ||
    !me.is_active ||
    (me.valid_from && new Date(me.valid_from).getTime() > now) ||
    (me.valid_until && new Date(me.valid_until).getTime() < now);

  if (expired) {
    return (
      <div className="card max-w-md">
        <h1 className="text-lg font-semibold">Access ledu</h1>
        <p className="mt-2 text-sm text-zinc-600">Mee login access active ga levu. Admin ni contact cheyyandi.</p>
      </div>
    );
  }

  const attCount = async (status?: string) => {
    let q = supabase.from("attendance").select("id", { count: "exact", head: true }).eq("work_date", date);
    if (status) q = q.eq("status", status);
    const { count } = await q;
    return count ?? 0;
  };

  const [total, marked, ...statusCounts] = await Promise.all([
    supabase.from("workers").select("id", { count: "exact", head: true }).eq("is_active", true).then((r) => r.count ?? 0),
    attCount(),
    ...STATUSES.map((s) => attCount(s)),
  ]);

  const { data: depts } = await supabase.from("departments").select("id, name").order("name");

  const deptRows = await Promise.all(
    (depts ?? []).map(async (d) => {
      const { count: workers } = await supabase
        .from("workers")
        .select("id", { count: "exact", head: true })
        .eq("department_id", d.id)
        .eq("is_active", true);
      const { count: done } = await supabase
        .from("attendance")
        .select("id, workers!inner(department_id)", { count: "exact", head: true })
        .eq("workers.department_id", d.id)
        .eq("work_date", date);
      return { name: d.name, workers: workers ?? 0, marked: done ?? 0 };
    })
  );

  const cards = [
    { label: "Total workers", value: total },
    { label: "Present", value: statusCounts[0] },
    { label: "Absent", value: statusCounts[1] },
    { label: "Late", value: statusCounts[2] },
    { label: "Leave", value: statusCounts[3] },
    { label: "Not marked", value: Math.max(total - marked, 0) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold">Dashboard</h1>
          <p className="text-sm text-zinc-500">Welcome, {me.full_name}</p>
        </div>
        <form className="flex items-end gap-2">
          <input className="input" type="date" name="date" defaultValue={date} />
          <button className="btn-outline">Show</button>
        </form>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-xs text-zinc-500">{c.label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-left text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Department</th>
              <th className="px-4 py-3 font-medium text-right">Workers</th>
              <th className="px-4 py-3 font-medium text-right">Marked</th>
              <th className="px-4 py-3 font-medium text-right">Pending</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {deptRows.map((d) => (
              <tr key={d.name}>
                <td className="px-4 py-3">{d.name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{d.workers}</td>
                <td className="px-4 py-3 text-right tabular-nums">{d.marked}</td>
                <td className="px-4 py-3 text-right tabular-nums">{Math.max(d.workers - d.marked, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium text-zinc-500">Export ({date})</h2>
        <ExportButtons date={date} />
      </div>
    </div>
  );
}
