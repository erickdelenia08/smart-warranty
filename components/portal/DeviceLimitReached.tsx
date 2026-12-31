import React from "react";
import Link from "next/link";
import { ShieldAlert, Users, Home, Lock } from "lucide-react";
import type { BoundUnitInfo } from "@/lib/unit-access";

interface DeviceLimitReachedProps {
  blockCode: string;
  cluster: string;
  activeCount: number;
  maxDevices: number;
  boundToOtherUnit?: BoundUnitInfo | null;
}

export default function DeviceLimitReached({
  blockCode,
  cluster,
  activeCount,
  maxDevices,
  boundToOtherUnit,
}: DeviceLimitReachedProps) {
  if (boundToOtherUnit) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-7 h-7" aria-hidden="true" />
          </div>

          <h1 className="text-xl font-bold text-slate-900">
            Akses Dibatasi ke Rumah Anda
          </h1>
          <p className="text-sm sm:text-base text-slate-600 mt-2.5 leading-relaxed">
            Perangkat ini terdaftar untuk{" "}
            <strong>
              Blok {boundToOtherUnit.blockCode} ({boundToOtherUnit.cluster})
            </strong>
            . Demi privasi penghuni, Anda hanya dapat membuka halaman rumah Anda
            sendiri.
          </p>

          <div className="mt-6">
            <Link
              href={`/u/${boundToOtherUnit.qrToken}`}
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-semibold transition-colors shadow-xs"
            >
              <Home className="w-5 h-5" aria-hidden="true" />
              <span>
                Kembali ke Rumah Saya (Blok {boundToOtherUnit.blockCode})
              </span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
        <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-7 h-7" aria-hidden="true" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-800 text-xs font-bold mb-3">
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>
            {activeCount} / {maxDevices} Perangkat Terdaftar
          </span>
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          Batas Akses Rumah Penuh
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-2.5 leading-relaxed">
          Demi privasi penghuni, halaman rumah{" "}
          <strong>
            Blok {blockCode} ({cluster})
          </strong>{" "}
          dibatasi maksimal untuk <strong>{maxDevices} perangkat</strong>.
        </p>

        <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-left text-sm text-slate-700 space-y-2 leading-relaxed">
          <p className="font-bold text-slate-900">Cara membuka akses baru:</p>
          <p>
            1. Minta salah satu anggota keluarga membuka halaman rumah ini lalu
            tekan <strong>&ldquo;Lepas Perangkat&rdquo;</strong>.
          </p>
          <p>
            2. Atau hubungi pengelola perumahan untuk mereset daftar perangkat
            Blok {blockCode}.
          </p>
        </div>
      </div>
    </div>
  );
}
