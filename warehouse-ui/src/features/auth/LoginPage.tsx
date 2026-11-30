import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, ShieldCheck, Warehouse } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { extractApiError } from "@/services/api";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username or email is required"),
  password: z.string().min(1, "Password is required"),
  remember_me: z.boolean().optional(),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const fromPath = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/";

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: "",
      password: "",
      remember_me: false,
    },
  });

  if (isAuthenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await login({
        identifier: values.identifier,
        password: values.password,
        remember_me: Boolean(values.remember_me),
      });
      navigate(fromPath, { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, "Authentication failed. Please check your credentials."));
    }
  };

  return (
    <div className="flex min-h-screen bg-[#0B1120] text-[#F8FAFC]">
      {/* Left Industrial Branding Panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between border-r border-slate-800/80 bg-[#111827] p-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(99,102,241,0.14),transparent_55%),radial-gradient(circle_at_80%_75%,rgba(6,182,212,0.10),transparent_50%)] pointer-events-none" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
            <Warehouse className="h-6 w-6" />
          </div>
          <div>
            <p className="text-lg font-semibold tracking-tight text-slate-100">AegisWMS</p>
            <p className="text-xs text-slate-400">Automated 5×5 Shuttle Storage Control</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight text-slate-100 leading-snug">
            Precision pallet orchestration and real-time warehouse telemetry.
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Monitor bay occupancy across all 24 storage cells, coordinate shuttle transfers through
            station A1, and audit stock movements with strict role-based controls.
          </p>
          <div className="grid grid-cols-3 gap-3 pt-2">
            <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5">
              <p className="text-xs text-slate-400">Grid Layout</p>
              <p className="mt-1 text-lg font-semibold text-slate-100">5 × 5</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5">
              <p className="text-xs text-slate-400">Storage Bays</p>
              <p className="mt-1 text-lg font-semibold text-cyan-400">24 Slots</p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0B1120]/70 p-3.5">
              <p className="text-xs text-slate-400">Transfer Gate</p>
              <p className="mt-1 text-lg font-semibold text-indigo-400">A1 Bay</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          <span>Protected by short-lived JWT access tokens & HttpOnly refresh cookies</span>
        </div>
      </div>

      {/* Right Login Form */}
      <div className="flex flex-1 items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              <Warehouse className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-slate-100">AegisWMS</p>
              <p className="text-xs text-slate-400">Warehouse Management System</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#172033] p-6 sm:p-8 shadow-panel">
            <div className="mb-6">
              <h2 className="text-xl font-semibold tracking-tight text-slate-100">
                Sign in to operations console
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Enter your assigned operator, auditor, or administrator credentials.
              </p>
            </div>

            {serverError ? (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
              >
                {serverError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="identifier">Email or username</Label>
                <Input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. admin or alex.tech@warehouse.local"
                  {...register("identifier")}
                />
                {errors.identifier ? (
                  <p className="text-xs text-red-400">{errors.identifier.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pr-10"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.password ? (
                  <p className="text-xs text-red-400">{errors.password.message}</p>
                ) : null}
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-700 bg-[#0B1120] text-indigo-500 focus:ring-indigo-500"
                    {...register("remember_me")}
                  />
                  Remember session (7 days)
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                  <Lock className="h-3 w-3" /> RBAC Enforced
                </span>
              </div>

              <Button type="submit" className="w-full h-10 mt-2" disabled={isSubmitting}>
                {isSubmitting ? "Authenticating..." : "Sign In"}
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
