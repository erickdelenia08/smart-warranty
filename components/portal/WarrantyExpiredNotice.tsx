import React from "react";
import { ShieldOff } from "lucide-react";

interface WarrantyExpiredNoticeProps {
  blockCode: string;
  cluster: string;
  expiredAt?: string | Date | null;
}

export default function WarrantyExpiredNotice({
  blockCode,
  cluster,
  expiredAt,
}: WarrantyExpiredNoticeProps) {
  const formattedDate = expiredAt
    ? new Date(expiredAt).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-app-page flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-center">
        <ShieldOff
          className="w-8 h-8 mx-auto mb-4 text-red-600"
          aria-hidden="true"
        />

        <h1 className="text-xl font-medium text-slate-900">
          Masa garansi telah berakhir
        </h1>
        <p className="text-base text-slate-600 mt-2.5 leading-relaxed">
          Akses portal penghuni untuk{" "}
          <strong>
            Blok {blockCode} ({cluster})
          </strong>{" "}
          telah ditutup, serta perangkat terdaftar, alamat email, dan nomor
          telepon penghuni telah dihapus otomatis dari sistem karena masa
          garansi berakhir
          {formattedDate ? ` pada ${formattedDate}` : ""}.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200 text-left text-sm text-slate-600 leading-relaxed">
          Jika Anda membutuhkan layanan perawatan lanjutan atau pembaruan akses,
          silakan hubungi pengelola perumahan secara langsung.
        </div>
      </div>
    </div>
  );
}
