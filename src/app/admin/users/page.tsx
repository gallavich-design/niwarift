import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/currentUser";
import { mailConfigured } from "@/lib/mail";
import { PageHeader } from "@/components/ui/PageHeader";
import { UserActions } from "./UserActions";

export const metadata = { title: "Users" };
export const dynamic = "force-dynamic";

const TZ = "Asia/Bangkok";

function when(d: Date | null, now: number) {
  if (!d) return { short: "Never", full: undefined };
  const mins = Math.round((now - d.getTime()) / 60_000);
  const short =
    mins < 2 ? "Just now" : mins < 60 ? `${mins} min ago` : mins < 48 * 60 ? `${Math.round(mins / 60)} h ago` : mins < 30 * 1440 ? `${Math.round(mins / 1440)} days ago` : d.toLocaleDateString("en-GB", { timeZone: TZ, dateStyle: "medium" });
  return { short, full: d.toLocaleString("en-GB", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }) + " ICT" };
}

export default async function UsersPage() {
  const me = await requireUser("/admin/users");
  if (!me.isAdmin) notFound();
  const users = await db.user.findMany({
    where: { passwordHash: { not: null } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, email: true, isAdmin: true, createdAt: true, lastLoginAt: true, lastSeenAt: true, _count: { select: { decks: true, tradeItems: true } } },
  });
  const now = Date.now();
  const mail = mailConfigured();

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 md:px-8 md:py-8">
      <PageHeader title="Users" description={`${users.length} account${users.length === 1 ? "" : "s"}. Only you can see this page.`} />
      {!mail && (
        <p className="mb-4 rounded-[var(--radius-panel)] border border-rule bg-sheet p-3 text-sm text-ink-2">
          Password reset emails aren&apos;t set up yet, so <b>Forgot password</b> asks people to contact you. Use <b>Reset link</b> on someone&apos;s row and send them the link.
        </p>
      )}
      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-rule bg-sheet">
        <table className="w-full text-sm" data-testid="users-table">
          <thead>
            <tr className="eyebrow border-b border-rule text-left">
              <th className="px-3 py-2 font-medium">User</th>
              <th className="px-3 py-2 text-right font-medium">Decks</th>
              <th className="hidden px-3 py-2 font-medium md:table-cell">Joined</th>
              <th className="px-3 py-2 font-medium whitespace-nowrap">Last login</th>
              <th className="hidden px-3 py-2 font-medium whitespace-nowrap sm:table-cell">Last active</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const login = when(u.lastLoginAt, now);
              const seen = when(u.lastSeenAt, now);
              const joined = when(u.createdAt, now);
              return (
                <tr key={u.id} className="border-b border-rule-soft align-top last:border-0" data-testid="user-row">
                  <td className="w-full max-w-0 px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 truncate font-medium">{u.name ?? "—"}</span>
                      {u.isAdmin && <span className="shrink-0 rounded bg-quill-tint px-1.5 py-px text-[11px] font-medium text-quill">Admin</span>}
                      {u.id === me.id && <span className="shrink-0 text-xs text-ink-3">(you)</span>}
                    </div>
                    <div className="truncate text-ink-3" title={u.email ?? undefined}>{u.email}</div>
                  </td>
                  <td className="num px-3 py-2.5 text-right">{u._count.decks}</td>
                  <td className="hidden px-3 py-2.5 whitespace-nowrap text-ink-2 md:table-cell" title={joined.full}>
                    {joined.short}
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-ink-2" title={login.full}>
                    {login.short}
                  </td>
                  <td className="hidden px-3 py-2.5 whitespace-nowrap text-ink-2 sm:table-cell" title={seen.full}>
                    {seen.short}
                  </td>
                  <td className="px-2 py-1.5">
                    <UserActions id={u.id} email={u.email ?? ""} decks={u._count.decks} canDelete={!u.isAdmin && u.id !== me.id} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
