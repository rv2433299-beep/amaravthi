"use client";
import { useState } from "react";

export default function ExportButtons({ date }: { date: string }) {
  const [month, setMonth] = useState(date.slice(0, 7));
  return (
    <div className="flex flex-wrap items-end gap-4">
      <a className="btn" href={`/api/export?type=daily&date=${date}`}>
        Daily Excel
      </a>
      <div className="flex items-end gap-2">
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="input" />
        <a className="btn-outline" href={`/api/export?type=monthly&month=${month}`}>
          Monthly Excel
        </a>
      </div>
    </div>
  );
}
