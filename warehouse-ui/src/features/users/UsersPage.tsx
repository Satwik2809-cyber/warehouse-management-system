import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { KeyRound, Search, UserCheck, UserPlus, Users, UserX } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { wmsKeys } from "@/hooks/useWmsQueries";
import { wmsService } from "@/services/wmsService";
import { extractApiError } from "@/services/api";
import { formatDateTime } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, Skeleton } from "@/components/common/States";
import type { User, UserRole } from "@/types/wms";

const createUserSchema = z.object({
  username: z.string().trim().min(3, "Username must be at least 3 characters"),
  email: z.string().trim().email("Enter a valid email address"),
  first_name: z.string().trim().optional(),
  last_name: z.string().trim().optional(),
  role: z.enum(["TECHNICIAN", "AUDITOR", "ADMIN"]),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type CreateUserFormValues = z.infer<typeof createUserSchema>;

const resetPasswordSchema = z.object({
  new_password: z.string().min(8, "New password must be at least 8 characters"),
});

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: [...wmsKeys.users, { search, roleFilter }],
    queryFn: () =>
      wmsService.getUsers({
        search: search || undefined,
        role: roleFilter || undefined,
      }),
  });

  const createForm = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      username: "",
      email: "",
      first_name: "",
      last_name: "",
      role: "TECHNICIAN",
      password: "",
    },
  });

  const resetForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: "" },
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateUserFormValues) => wmsService.createUser(payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: wmsKeys.users });
      toast.success(`User '${created.username}' (${created.role}) created.`);
      createForm.reset();
      setCreateOpen(false);
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to create user.")),
  });

  const resetMutation = useMutation({
    mutationFn: ({ id, new_password }: { id: number; new_password: string }) =>
      wmsService.resetUserPassword(id, new_password),
    onSuccess: (res) => {
      toast.success(res.detail);
      resetForm.reset();
      setResetTarget(null);
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to reset password.")),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, is_active }: { id: number; is_active: boolean }) =>
      wmsService.toggleUserActive(id, is_active),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: wmsKeys.users });
      toast.success(res.detail);
    },
    onError: (err) => toast.error(extractApiError(err, "Failed to update account status.")),
  });

  const roleBadge = (role: UserRole) => {
    if (role === "ADMIN") return "default";
    if (role === "AUDITOR") return "cyan";
    return "success";
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            User & Role Administration
          </h1>
          <p className="text-xs text-slate-400">
            Create Technician and Auditor accounts, reset credentials, and manage access while
            preserving audit trails.
          </p>
        </div>

        <Button size="sm" onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" /> Create User
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              placeholder="Search by username, name, or email..."
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="">All Roles</option>
            <option value="ADMIN">Admin</option>
            <option value="TECHNICIAN">Technician</option>
            <option value="AUDITOR">Auditor</option>
          </Select>
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !data || data.results.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Users}
                title="No users match your filter"
                description="Adjust your search or role filter."
              />
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-[#111827]/70 text-slate-400">
                  <th className="px-4 py-3 font-medium">Username</th>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                  <th className="px-4 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {data.results.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                        {u.username}
                      </td>
                      <td className="px-4 py-3 text-slate-200">{u.full_name}</td>
                      <td className="px-4 py-3 text-slate-300">{u.email}</td>
                      <td className="px-4 py-3">
                        <Badge variant={roleBadge(u.role)}>{u.role}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={u.is_active ? "success" : "danger"}>
                          {u.is_active ? "Active" : "Deactivated"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {formatDateTime(u.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setResetTarget(u)}
                        >
                          <KeyRound className="h-3.5 w-3.5" /> Reset Password
                        </Button>
                        <Button
                          variant={u.is_active ? "destructive" : "secondary"}
                          size="sm"
                          disabled={isSelf || toggleActiveMutation.isPending}
                          onClick={() =>
                            toggleActiveMutation.mutate({ id: u.id, is_active: !u.is_active })
                          }
                        >
                          {u.is_active ? (
                            <>
                              <UserX className="h-3.5 w-3.5" /> Deactivate
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5" /> Activate
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Create User Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Warehouse Account</DialogTitle>
            <DialogDescription>
              Provision a new Technician, Auditor, or Administrator account.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={createForm.handleSubmit((vals) => createMutation.mutate(vals))}
            className="space-y-3.5"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="create-username">Username</Label>
                <Input id="create-username" placeholder="tech_jordan" {...createForm.register("username")} />
                {createForm.formState.errors.username ? (
                  <p className="text-[11px] text-red-400">
                    {createForm.formState.errors.username.message}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="create-role">Role</Label>
                <Select id="create-role" {...createForm.register("role")}>
                  <option value="TECHNICIAN">Technician</option>
                  <option value="AUDITOR">Auditor</option>
                  <option value="ADMIN">Admin</option>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="create-email">Email</Label>
              <Input
                id="create-email"
                type="email"
                placeholder="jordan@warehouse.local"
                {...createForm.register("email")}
              />
              {createForm.formState.errors.email ? (
                <p className="text-[11px] text-red-400">
                  {createForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="create-first">First Name</Label>
                <Input id="create-first" placeholder="Jordan" {...createForm.register("first_name")} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="create-last">Last Name</Label>
                <Input id="create-last" placeholder="Reyes" {...createForm.register("last_name")} />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="create-password">Initial Password</Label>
              <Input
                id="create-password"
                type="password"
                placeholder="Minimum 8 characters"
                {...createForm.register("password")}
              />
              {createForm.formState.errors.password ? (
                <p className="text-[11px] text-red-400">
                  {createForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Creating..." : "Create Account"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Modal */}
      <Dialog open={resetTarget !== null} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password — {resetTarget?.username}</DialogTitle>
            <DialogDescription>
              Set a new password for this account. Existing active sessions remain valid until
              access token expiration.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={resetForm.handleSubmit((vals) => {
              if (resetTarget) {
                resetMutation.mutate({ id: resetTarget.id, new_password: vals.new_password });
              }
            })}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1">
              <Label htmlFor="reset-new-password">New Password</Label>
              <Input
                id="reset-new-password"
                type="password"
                placeholder="Minimum 8 characters"
                {...resetForm.register("new_password")}
              />
              {resetForm.formState.errors.new_password ? (
                <p className="text-[11px] text-red-400">
                  {resetForm.formState.errors.new_password.message}
                </p>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={resetMutation.isPending}>
                {resetMutation.isPending ? "Updating..." : "Update Password"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
