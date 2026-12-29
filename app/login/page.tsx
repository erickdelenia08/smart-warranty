"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { loginSchema, LoginInput } from "@/lib/validations";
import {
  ShieldCheck,
  Mail,
  Lock,
  Loader2,
  AlertCircle,
  Building2,
  Wrench,
  Home as HomeIcon,
  ArrowRight,
} from "lucide-react";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/dashboard";

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedUnit, setSavedUnit] = useState<{
    token: string;
    blockCode: string;
    cluster?: string;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("smart_warranty_last_unit");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.token && parsed?.blockCode) {
          setSavedUnit(parsed);
        }
      }
    } catch {
      // Abaikan error storage
    }
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const fillDeveloperDemo = () => {
    setValue("email", "developer@demo.id", { shouldValidate: true });
    setValue("password", "demo1234", { shouldValidate: true });
    setErrorMessage(null);
  };

  const fillTeknisiDemo = () => {
    setValue("email", "teknisi@demo.id", { shouldValidate: true });
    setValue("password", "demo1234", { shouldValidate: true });
    setErrorMessage(null);
  };

  const onSubmit = async (data: LoginInput) => {
    setErrorMessage(null);

    try {
      const result = await signIn("credentials", {
        email: data.email,
        password: data.password,
        redirect: false,
      });

      if (!result || result.error) {
        setErrorMessage("Email atau password salah. Pastikan data akun benar.");
        return;
      }

      router.push(callbackUrl);
      router.refresh();
    } catch {
      setErrorMessage("Terjadi kendala saat mencoba masuk. Silakan coba lagi.");
    }
  };

  return (
    <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8">
      {/* Brand Header */}
      <div className="flex flex-col items-center text-center mb-8">
        <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center mb-3 shadow-sm">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Smart Warranty Portal
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Sistem Pemantauan Garansi & Retensi Unit Properti
        </p>
      </div>

      {/* Kembali ke Portal Rumah Penghuni (jika pernah scan QR) */}
      {savedUnit && (
        <Link
          href={`/u/${savedUnit.token}`}
          className="mb-5 p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between gap-2.5 text-emerald-900 hover:bg-emerald-100 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-emerald-600 text-white shrink-0">
              <HomeIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-emerald-950 truncate">
                Kembali ke Portal Rumah Anda
              </p>
              <p className="text-[11px] text-emerald-700 truncate">
                Blok {savedUnit.blockCode}
                {savedUnit.cluster ? ` • ${savedUnit.cluster}` : ""}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-emerald-700 shrink-0" />
        </Link>
      )}

      {/* Demo Account Quick-Fill Section */}
      <div className="mb-6 p-3 bg-slate-50 border border-slate-200 rounded-lg">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Akses Cepat Pengujian Demo
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={fillDeveloperDemo}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
          >
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Isi Akun Demo Developer</span>
          </button>
          <button
            type="button"
            onClick={fillTeknisiDemo}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-100 hover:text-slate-900 transition-colors shadow-2xs cursor-pointer"
            title="Isi akun Teknisi Lapangan"
          >
            <Wrench className="w-3.5 h-3.5 text-amber-600" />
            <span>Akun Teknisi</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMessage && (
        <div className="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
          <p className="text-xs leading-relaxed">{errorMessage}</p>
        </div>
      )}

      {/* Login Form */}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <label
            htmlFor="email"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Alamat Email
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Mail className="w-4 h-4" />
            </div>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="nama@demo.id"
              {...register("email")}
              className={`w-full pl-9 pr-3 py-2 text-sm bg-white border rounded-lg outline-none transition-colors ${
                errors.email
                  ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-slate-300 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              }`}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-600">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="password"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Kata Sandi
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Lock className="w-4 h-4" />
            </div>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...register("password")}
              className={`w-full pl-9 pr-3 py-2 text-sm bg-white border rounded-lg outline-none transition-colors ${
                errors.password
                  ? "border-red-400 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  : "border-slate-300 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
              }`}
            />
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full mt-2 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Memverifikasi...</span>
            </>
          ) : (
            <span>Masuk ke Akun</span>
          )}
        </button>
      </form>

      {/* Footer Info */}
      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
        <p className="text-[11px] text-slate-400">
          Smart Warranty Retention Kit System &bull; Versi 1.0
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6 text-slate-800">
      <Suspense
        fallback={
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-sm p-8 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
