"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

const links: [string, string][] = [
  ["/", "Dashboard"],
  ["/attendance", "Attendance"],
  ["/workers", "Search"],
];

export default function Nav() {
  const path = usePathname();
  const router = useRouter();
  const supabase = createClient();

  if (path.startsWith("/login")) return null;

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <span className="font-semibold">Attendance</span>
        <nav className="flex items-center gap-5 text-sm">
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              className={path === href ? "font-semibold text-teal-700" : "text-zinc-600 hover:text-zinc-900"}
            >
              {label}
            </Link>
          ))}
          <button onClick={signOut} className="text-zinc-500 hover:text-zinc-900">
            Logout
          </button>
        </nav>
      </div>
    </header>
  );
}
