"use client";

import React, { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  QrCode,
  X,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Download,
  Printer,
  AlertCircle,
} from "lucide-react";
import type { UnitRowItem } from "@/lib/units";

interface UnitQrModalProps {
  unit: UnitRowItem | null;
  bannerMessage?: string | null;
  onClose: () => void;
}

interface UnitQrModalContentProps {
  unit: UnitRowItem;
  bannerMessage?: string | null;
  onClose: () => void;
}

function UnitQrModalContent({
  unit,
  bannerMessage,
  onClose,
}: UnitQrModalContentProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCopyTimer = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  // Bersihkan timer salin saat modal ditutup / unmount
  useEffect(() => {
    return () => {
      clearCopyTimer();
    };
  }, []);

  // Tutup modal saat tombol Escape ditekan
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const rawConfiguredOrigin = (process.env.NEXT_PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/$/, "");
  const browserOrigin =
    typeof window !== "undefined" ? window.location.origin : "";
  const isBrowserProduction =
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";
  const configuredOrigin =
    isBrowserProduction && rawConfiguredOrigin.includes("localhost")
      ? ""
      : rawConfiguredOrigin;
  const origin = configuredOrigin || browserOrigin;
  const portalPath = unit.portalPath || `/u/${unit.qrToken}`;
  const portalUrl = origin ? `${origin}${portalPath}` : portalPath;

  const markCopied = () => {
    clearCopyTimer();
    setCopied(true);
    setCopyError(null);
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleCopyLink = async () => {
    setCopyError(null);

    // 1. Coba Clipboard API modern
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(portalUrl);
        markCopied();
        return;
      } catch {
        // Lanjut ke fallback execCommand di bawah
      }
    }

    // 2. Fallback textarea + document.execCommand("copy")
    try {
      const textarea = document.createElement("textarea");
      textarea.value = portalUrl;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      textarea.style.pointerEvents = "none";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const succeeded = document.execCommand("copy");
      document.body.removeChild(textarea);

      if (succeeded) {
        markCopied();
        return;
      }
    } catch {
      // Jatuh ke pesan error ramah di bawah
    }

    setCopyError(
      "Browser memblokir salin otomatis. Silakan klik kotak tautan di atas lalu salin secara manual."
    );
  };

  const handleDownloadQrPng = () => {
    const canvas = document.getElementById(
      "unit-qr-canvas"
    ) as HTMLCanvasElement | null;
    if (!canvas) return;

    const pngUrl = canvas.toDataURL("image/png");
    const downloadLink = document.createElement("a");
    downloadLink.href = pngUrl;
    downloadLink.download = `Stiker-QR-${unit.blockCode}.png`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  const handlePrintSticker = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unit-qr-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-2xs"
        onClick={onClose}
      />

      <div className="relative w-full max-w-sm max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-2xl p-6 z-10 animate-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
          <h3
            id="unit-qr-modal-title"
            className="text-xs font-bold text-slate-900 flex items-center gap-1.5"
          >
            <QrCode className="w-4 h-4 text-slate-700" />
            <span>Stiker QR Portal Penghuni</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal stiker QR"
            className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Banner Konteks Opsional (di luar #printable-sticker agar hasil cetak tetap bersih) */}
        {bannerMessage && (
          <div
            role="status"
            className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span className="leading-snug font-medium">{bannerMessage}</span>
          </div>
        )}

        {/* Layout Kartu Stiker Rapi (Area yang Dicetak) */}
        <div
          id="printable-sticker"
          className="bg-white border-2 border-slate-900 rounded-xl p-4 text-center shadow-xs mb-4"
        >
          {/* Header Stiker */}
          <div className="flex items-center justify-center gap-1.5 pb-2 mb-2 border-b border-slate-200">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span className="text-[11px] font-black tracking-wider uppercase text-slate-900">
              SMART WARRANTY PORTAL
            </span>
          </div>

          {/* Identitas Blok Besar */}
          <div className="my-2">
            <h2 className="text-xl font-black text-slate-900 tracking-tight leading-none">
              BLOK {unit.blockCode}
            </h2>
            <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
              {unit.cluster} &bull; {unit.houseType}
            </p>
          </div>

          {/* QR Code Canvas */}
          <div className="flex justify-center p-2.5 bg-slate-50 border border-slate-200 rounded-lg my-2.5">
            <QRCodeCanvas
              id="unit-qr-canvas"
              value={portalUrl}
              size={160}
              level="H"
              includeMargin={true}
            />
          </div>

          {/* Petunjuk Penggunaan */}
          <p className="text-[10px] text-slate-600 leading-tight px-1 font-medium">
            Pindai (Scan) QR dengan kamera ponsel Anda untuk mengajukan klaim
            garansi, lapor kerusakan, atau memantau kondisi rumah.
          </p>

          <div className="mt-2.5 pt-1.5 border-t border-slate-100 text-[9px] font-semibold text-slate-400 uppercase tracking-widest">
            PROPERTY RETENTION SYSTEM
          </div>
        </div>

        {/* Kotak URL Portal & Tombol Salin Link */}
        <div className="mb-3 space-y-1.5">
          <label
            htmlFor="unit-portal-url-input"
            className="block text-[11px] font-semibold text-slate-600"
          >
            Tautan Portal Penghuni
          </label>
          <div className="flex items-stretch gap-1.5">
            <input
              id="unit-portal-url-input"
              type="text"
              readOnly
              value={portalUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 bg-slate-50 border border-slate-300 rounded-lg outline-none focus:border-slate-900"
            />
            <button
              type="button"
              onClick={handleCopyLink}
              className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer shadow-2xs ${
                copied
                  ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                  : "bg-white hover:bg-slate-50 text-slate-800 border-slate-300"
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                  <span>Salin Link Portal</span>
                </>
              )}
            </button>
          </div>

          {copyError && (
            <p
              role="alert"
              className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5"
            >
              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>{copyError}</span>
            </p>
          )}
        </div>

        {/* Aksi Modal: Buka Portal, Download PNG, Print Stiker */}
        <div className="space-y-2">
          <a
            href={portalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer shadow-2xs"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka Halaman Portal</span>
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadQrPng}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              onClick={handlePrintSticker}
              className="inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shadow-2xs"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Stiker</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function UnitQrModal({
  unit,
  bannerMessage,
  onClose,
}: UnitQrModalProps) {
  if (!unit) return null;

  return (
    <UnitQrModalContent
      key={`${unit.id}-${unit.qrToken}`}
      unit={unit}
      bannerMessage={bannerMessage}
      onClose={onClose}
    />
  );
}
