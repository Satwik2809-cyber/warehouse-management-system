import { ShieldCheck, UserCheck, KeyRound } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

export function SettingsPage() {
  const { user, logout } = useAuth();

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-slate-100">Settings & Session</h1>
        <p className="text-xs text-slate-400">
          Inspect your active warehouse role permissions and authentication security posture.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-indigo-400" /> Operator Profile
            </CardTitle>
            <CardDescription>Server-verified account details from /api/auth/me/</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-800/80 pb-2">
              <span className="text-slate-400">Username</span>
              <span className="font-mono text-slate-100">{user.username}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 pb-2">
              <span className="text-slate-400">Full Name</span>
              <span className="text-slate-100">{user.full_name}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 pb-2">
              <span className="text-slate-400">Email</span>
              <span className="text-slate-100">{user.email}</span>
            </div>
            <div className="flex justify-between border-b border-slate-800/80 pb-2">
              <span className="text-slate-400">Assigned Role</span>
              <Badge>{user.role}</Badge>
            </div>
            <div className="flex justify-between pb-1">
              <span className="text-slate-400">Last Login</span>
              <span className="text-slate-300">{formatDateTime(user.last_login)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-cyan-400" /> Security & Token Strategy
            </CardTitle>
            <CardDescription>How authentication and authorization are enforced</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-slate-300 leading-relaxed">
            <div className="rounded-lg border border-slate-800 bg-[#0B1120]/60 p-3">
              <p className="font-medium text-slate-100 flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-indigo-400" /> Short-lived JWT + HttpOnly Cookie
              </p>
              <p className="mt-1 text-slate-400">
                Access tokens expire quickly and are kept out of persistent local storage. Long-lived
                refresh credentials are stored strictly in an HttpOnly cookie rotated on every refresh.
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#0B1120]/60 p-3">
              <p className="font-medium text-slate-100">Role Capabilities ({user.role})</p>
              <ul className="mt-1.5 list-disc pl-4 space-y-1 text-slate-400">
                <li>View 5×5 Warehouse Map, Inventory, Shuttle & Activity History</li>
                <li>
                  Load & Unload Pallets:{" "}
                  <strong className="text-slate-200">
                    {user.role === "AUDITOR" ? "Read-only (Blocked)" : "Permitted"}
                  </strong>
                </li>
                <li>
                  Historical Analytics:{" "}
                  <strong className="text-slate-200">
                    {user.role === "TECHNICIAN" ? "Restricted (Admin/Auditor)" : "Permitted"}
                  </strong>
                </li>
                <li>
                  User Administration:{" "}
                  <strong className="text-slate-200">
                    {user.role === "ADMIN" ? "Permitted" : "Admin Only"}
                  </strong>
                </li>
              </ul>
            </div>
            <Button variant="destructive" size="sm" onClick={() => logout()}>
              Terminate Current Session
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
