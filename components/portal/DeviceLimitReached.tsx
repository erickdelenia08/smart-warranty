import React from "react";
import { ShieldAlert, Users } from "lucide-react";

interface DeviceLimitReachedProps {
  blockCode: string;
  cluster: string;
  activeCount: number;
  maxDevices: number;
}

export default function DeviceLimitReached({
  blockCode,
  cluster,
  activeCount,
  maxDevices,
}: DeviceLimitReachedProps) {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold mb-3">
          <Users className="w-3.5 h-3.5" />
          <span>
            {activeCount} / {maxDevices} Perangkat Terdaftar
          </span>
        </div>

        <h1 className="text-lg font-bold text-slate-900">
          Batas Akses Unit Penuh
        </h1>
        <p className="text-xs text-slate-600 mt-2 leading-relaxed">
          Demi privasi penghuni, halaman rumah{" "}
          <strong>
            Blok {blockCode} ({cluster})
          </strong>{" "}
          dibatasi maksimal untuk <strong>{maxDevices} orang / perangkat</strong>.
        </p>

        <div className="mt-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-left text-[11px] text-slate-600 space-y-1.5">
          <p className="font-semibold text-slate-800">Cara membuka akses baru:</p>
          <p>
            1. Minta salah satu anggota rumah membuka halaman unitnya lalu klik{" "}
            <strong>&ldquo;Lepas Perangkat&rdquo;</strong> untuk mengosongkan 1 slot.
          </p>
          <p>
            2. Atau hubungi pengelola / developer perumahan untuk mereset daftar perangkat unit Blok {blockCode}.
          </p>
        </div>
      </div>
    </div>
  );
}
