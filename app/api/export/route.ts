import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const PAGE = 1000; // PostgREST returns at most 1000 rows per request

const one = (x: any) => (Array.isArray(x) ? x[0] : x);

function monthRange(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

function styleHeader(ws: ExcelJS.Worksheet) {
  const row = ws.getRow(1);
  row.font = { bold: true };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
  ws.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  let from: string;
  let to: string;
  let name: string;

  if (type === "daily") {
    const date = url.searchParams.get("date") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "Bad date" }, { status: 400 });
    from = to = date;
    name = `attendance-${date}`;
  } else if (type === "monthly") {
    const month = url.searchParams.get("month") ?? "";
    if (!/^\d{4}-\d{2}$/.test(month)) return NextResponse.json({ error: "Bad month" }, { status: 400 });
    ({ from, to } = monthRange(month));
    name = `attendance-${month}`;
  } else {
    return NextResponse.json({ error: "Bad type" }, { status: 400 });
  }

  // RLS applies here: each user only gets rows they are allowed to see.
  const rows: any[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("attendance")
      .select("id, work_date, status, workers(employee_no, name, departments(name), supervisors(name))")
      .gte("work_date", from)
      .lte("work_date", to)
      .order("work_date")
      .order("id")
      .range(start, start + PAGE - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Attendance");
  ws.columns = [
    { header: "Date", key: "date", width: 12 },
    { header: "Employee No", key: "emp", width: 14 },
    { header: "Name", key: "name", width: 26 },
    { header: "Department", key: "dept", width: 20 },
    { header: "Supervisor", key: "sup", width: 22 },
    { header: "Status", key: "status", width: 12 },
  ];
  for (const r of rows) {
    const w = one(r.workers);
    ws.addRow({
      date: r.work_date,
      emp: w?.employee_no,
      name: w?.name,
      dept: one(w?.departments)?.name,
      sup: one(w?.supervisors)?.name,
      status: r.status,
    });
  }
  styleHeader(ws);
  ws.autoFilter = `A1:F${rows.length + 1}`;

  if (type === "monthly") {
    const summary = new Map<string, any>();
    for (const r of rows) {
      const w = one(r.workers);
      const key = w?.employee_no ?? "?";
      const e = summary.get(key) ?? { emp: key, name: w?.name, present: 0, absent: 0, late: 0, leave: 0 };
      e[r.status] = (e[r.status] ?? 0) + 1;
      summary.set(key, e);
    }
    const s2 = wb.addWorksheet("Summary");
    s2.columns = [
      { header: "Employee No", key: "emp", width: 14 },
      { header: "Name", key: "name", width: 26 },
      { header: "Present", key: "present", width: 10 },
      { header: "Absent", key: "absent", width: 10 },
      { header: "Late", key: "late", width: 10 },
      { header: "Leave", key: "leave", width: 10 },
    ];
    summary.forEach((v) => s2.addRow(v));
    styleHeader(s2);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return new Response(new Uint8Array(buffer as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}.xlsx"`,
    },
  });
}
