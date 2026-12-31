import React from "react";
import { CalendarCheck2 } from "lucide-react";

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
      <div className="w-full max-w-md bg-white rounded-2xl border border-amber-200/80 shadow-xs p-6 sm:p-8 text-center">
        <div className="w-12 h-12 mx-auto mb-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
          <CalendarCheck2 className="w-6 h-6" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-medium text-slate-900">
          Masa garansi rumah Anda telah selesai
        </h1>
        <p className="text-base text-slate-600 mt-3 leading-relaxed">
          Terima kasih telah mempercayakan kenyamanan rumah{" "}
          <strong className="font-medium text-slate-800">
            Blok {blockCode} ({cluster})
          </strong>{" "}
          bersama kami. Masa layanan garansi untuk rumah ini telah berakhir
          {formattedDate ? ` pada ${formattedDate}` : ""}.
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200 text-left text-sm text-slate-600 leading-relaxed bg-amber-50/50 -mx-6 -mb-6 sm:-mx-8 sm:-mb-8 px-6 py-4 sm:px-8 rounded-b-2xl">
          Apabila Anda memerlukan bantuan perawatan rumah atau informasi
          perpanjangan masa garansi, silakan hubungi kantor pengelola perumahan
          kami. Kami selalu siap membantu Anda.
        </div>
      </div>
    </div>
  );
}
