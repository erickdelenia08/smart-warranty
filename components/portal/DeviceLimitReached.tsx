import React from "react";
import Link from "next/link";
import { ShieldAlert, Home, Lock } from "lucide-react";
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
      <div className="min-h-screen bg-slate-50 dark:bg-app-page flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center">
          <Lock
            className="w-8 h-8 mx-auto mb-4 text-red-600"
            aria-hidden="true"
          />

          <h1 className="text-xl font-medium text-slate-900">
            HP ini terdaftar untuk rumah lain
          </h1>
          <p className="text-base text-slate-600 mt-2.5 leading-relaxed">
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
              className="w-full min-h-12 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-base font-medium transition-colors"
            >
              <Home className="w-5 h-5" aria-hidden="true" />
              <span>
                Buka Blok {boundToOtherUnit.blockCode}
              </span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-app-page flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center">
        <ShieldAlert
            className="w-8 h-8 mx-auto mb-4 text-amber-600"
            aria-hidden="true"
          />

        <h1 className="text-xl font-medium text-slate-900">
          Jatah perangkat sudah penuh
        </h1>
        <p className="text-base text-slate-600 mt-2.5 leading-relaxed">
          Demi privasi penghuni, halaman rumah{" "}
          <strong>
            Blok {blockCode} ({cluster})
          </strong>{" "}
          hanya bisa dibuka di {maxDevices} perangkat, dan sekarang sudah terpakai{" "}
          {activeCount}.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200 text-left text-base text-slate-700 space-y-2 leading-relaxed">
          <p className="font-medium text-slate-900">Cara membuka akses baru</p>
          <p>
            1. Minta salah satu anggota keluarga membuka halaman rumah ini lalu
            tekan <strong>&ldquo;Lepas perangkat&rdquo;</strong>.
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
