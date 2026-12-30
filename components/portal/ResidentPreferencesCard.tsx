"use client";

import React, { useState } from "react";
import {
  Mail,
  BellRing,
  BellOff,
  Users,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Send,
  LogOut,
  Download,
  Copy,
  Check,
} from "lucide-react";

export interface CurrentDeviceInfo {
  id: string;
  label: string | null;
  email: string | null;
  hasPush: boolean;
}

interface ResidentPreferencesCardProps {
  token: string;
  blockCode: string;
  isStaff: boolean;
  unitNotificationEmail?: string | null;
  device: CurrentDeviceInfo | null;
  activeCount: number;
  maxDevices: number;
  canInstallPwa: boolean;
  isStandalone: boolean;
  onInstallPwa: () => void;
  onDeviceUpdated: (device: CurrentDeviceInfo) => void;
  onUnitEmailUpdated?: (email: string | null) => void;
  onLeaveDevice: () => Promise<void>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function ResidentPreferencesCard({
  token,
  blockCode,
  isStaff,
  unitNotificationEmail,
  device,
  activeCount,
  maxDevices,
  canInstallPwa,
  isStandalone,
  onInstallPwa,
  onDeviceUpdated,
  onUnitEmailUpdated,
  onLeaveDevice,
}: ResidentPreferencesCardProps) {
  const [email, setEmail] = useState(
    device?.email || unitNotificationEmail || ""
  );
  const [label, setLabel] = useState(device?.label || "");
  const [savedEmail, setSavedEmail] = useState<string | null>(
    device?.email || unitNotificationEmail || null
  );
  const [savingEmail, setSavingEmail] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const hasPush = Boolean(device?.hasPush);

  const handleSaveEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!device && !isStaff) return;

    try {
      setSavingEmail(true);
      setFeedback(null);

      const res = await fetch(`/api/public/units/${token}/preferences`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          label: label.trim(),
        }),
      });

      const rawText = await res.text();
      let json: { error?: string; email?: string | null; device?: CurrentDeviceInfo | null } = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          "Koneksi ke server terputus atau alamat tunnel sudah kedaluwarsa. Muat ulang halaman."
        );
      }
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan email");
      }

      if (json.device) {
        onDeviceUpdated(json.device);
      }
      const nextSavedEmail = json.email ?? json.device?.email ?? null;
      setSavedEmail(nextSavedEmail);
      onUnitEmailUpdated?.(nextSavedEmail);

      setFeedback({
        type: "success",
        text: nextSavedEmail
          ? `Email rekomendasi disimpan: ${nextSavedEmail}`
          : "Email rekomendasi berhasil dihapus.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal menyimpan email",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSendTestEmail = async () => {
    try {
      setTestingEmail(true);
      setFeedback(null);
      const res = await fetch(`/api/public/units/${token}/preferences`, {
        method: "POST",
      });
      const rawText = await res.text();
      let json: { error?: string; simulated?: boolean; message?: string } = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          "Koneksi ke server terputus atau alamat tunnel sudah kedaluwarsa."
        );
      }
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengirim email uji coba");
      }
      setFeedback({
        type: json.simulated ? "info" : "success",
        text: json.message || "Email uji coba diproses.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mengirim email",
      });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleEnablePush = async () => {
    if (!device) return;
    setFeedback(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setFeedback({
        type: "error",
        text: "Notifikasi HP wajib dibuka melalui HTTPS (bukan alamat HTTP lokal seperti http://192.168.x.x). Gunakan link HTTPS (misalnya Vercel atau tunnel HTTPS) agar tombol ini aktif di HP.",
      });
      return;
    }

    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setFeedback({
        type: "error",
        text: "Browser ini belum mendukung Web Push. Di iPhone, tambahkan web ke Layar Utama (Add to Home Screen) terlebih dahulu.",
      });
      return;
    }

    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (!vapidKey) {
      setFeedback({
        type: "error",
        text: "Kunci VAPID server belum dikonfigurasi.",
      });
      return;
    }

    try {
      setPushLoading(true);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setFeedback({
          type: "error",
          text: "Izin notifikasi ditolak. Aktifkan izin notifikasi pada pengaturan browser Anda.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      // Bersihkan subscription lama agar selalu cocok dengan VAPID key server terbaru (penting untuk Apple Push)
      const existingSub = await registration.pushManager.getSubscription();
      if (existingSub) {
        await existingSub.unsubscribe().catch(() => {});
      }

      const keyBytes = urlBase64ToUint8Array(vapidKey);
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });

      const subJson = subscription.toJSON();
      const res = await fetch(`/api/public/units/${token}/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan langganan push");
      }

      onDeviceUpdated({ ...device, hasPush: true });
      setFeedback({
        type: "success",
        text: "Notifikasi HP aktif! Anda akan menerima alert anomali sensor & update perbaikan.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal mengaktifkan notifikasi HP (pastikan dibuka via HTTPS atau localhost).",
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleDisablePush = async () => {
    if (!device) return;
    try {
      setPushLoading(true);
      setFeedback(null);
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe();
      }
      await fetch(`/api/public/units/${token}/push`, { method: "DELETE" });
      onDeviceUpdated({ ...device, hasPush: false });
      setFeedback({
        type: "info",
        text: "Notifikasi HP untuk perangkat ini telah dinonaktifkan.",
      });
    } finally {
      setPushLoading(false);
    }
  };

  const handleTestPush = async () => {
    try {
      setTestingPush(true);
      setFeedback(null);
      const res = await fetch(`/api/public/units/${token}/push`, {
        method: "PUT",
        cache: "no-store",
      });
      const json = (await res.json()) as {
        error?: string;
        needsResubscribe?: boolean;
      };
      if (!res.ok) {
        if (json.needsResubscribe && device) {
          onDeviceUpdated({ ...device, hasPush: false });
        }
        throw new Error(json.error || "Gagal mengirim notifikasi tes");
      }
      setFeedback({
        type: "success",
        text: "Notifikasi uji coba berhasil dikirim ke perangkat Anda!",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mengirim tes push",
      });
    } finally {
      setTestingPush(false);
    }
  };

  const handleCopyUniqueLink = async () => {
    if (typeof window === "undefined") return;
    const uniqueUrl = `${window.location.origin}/u/${encodeURIComponent(token)}`;
    try {
      await navigator.clipboard.writeText(uniqueUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFeedback({
        type: "info",
        text: `Link unik rumah Anda: ${uniqueUrl}`,
      });
    }
  };

  const handleLeave = async () => {
    try {
      setLeaving(true);
      await onLeaveDevice();
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-4">
      {/* Header + Indikator Kuota 4 Perangkat */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h3 className="text-xs font-bold text-slate-900">
            Notifikasi &amp; Akses Rumah
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Atur email rekomendasi &amp; notifikasi HP untuk Blok {blockCode}
          </p>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
          <Users className="w-3 h-3 text-slate-500" />
          <span>
            {activeCount}/{maxDevices} Perangkat
          </span>
        </span>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-blue-50 border-blue-200 text-blue-900"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          )}
          <span className="leading-snug">{feedback.text}</span>
        </div>
      )}

      {isStaff && (
        <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
          Mode <strong>Preview Staff</strong> (tidak memakan kuota {maxDevices} perangkat penghuni). Email yang Anda isi akan disimpan sebagai email penerima rekomendasi unit ini.
        </div>
      )}

      {/* 1. Form Input Email Rekomendasi (Selalu Tampil) */}
      <form onSubmit={handleSaveEmail} className="space-y-2.5">
        <label
          htmlFor="resident-email-input"
          className="block text-[11px] font-semibold text-slate-700"
        >
          Email Penerima Rekomendasi Sensor
        </label>
        <div
          className={`grid grid-cols-1 ${
            !isStaff ? "sm:grid-cols-2" : ""
          } gap-2`}
        >
          <div className="relative">
            <Mail className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
            <input
              id="resident-email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contoh@email.com"
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            />
          </div>
          {!isStaff && (
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Nama perangkat (opsional, mis. HP Ibu)"
              className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={savingEmail || (!device && !isStaff)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-lg transition-colors cursor-pointer"
          >
            {savingEmail ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Mail className="w-3.5 h-3.5" />
            )}
            <span>Simpan Email</span>
          </button>

          {savedEmail && (
            <button
              type="button"
              onClick={handleSendTestEmail}
              disabled={testingEmail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              {testingEmail ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Tes Kirim Email</span>
            </button>
          )}
        </div>
      </form>

      {!isStaff && (
        <>

          {/* 2. Tombol Notifikasi HP (Web Push) */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Notifikasi Langsung ke HP
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Alert angka anomali + rekomendasi baru &amp; update perbaikan
                  </p>
                </div>
              </div>
              {hasPush && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Aktif
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {!hasPush ? (
                <button
                  type="button"
                  onClick={handleEnablePush}
                  disabled={pushLoading || !device}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-lg transition-colors cursor-pointer"
                >
                  {pushLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <BellRing className="w-3.5 h-3.5" />
                  )}
                  <span>Aktifkan Notifikasi HP</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleTestPush}
                    disabled={testingPush}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                  >
                    {testingPush ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <BellRing className="w-3.5 h-3.5" />
                    )}
                    <span>Tes Notifikasi HP</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisablePush}
                    disabled={pushLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <BellOff className="w-3.5 h-3.5" />
                    <span>Matikan</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 3. Simpan Alamat Web (Remember Me + PWA) & Lepas Perangkat */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {!isStandalone && (
                  <button
                    type="button"
                    onClick={() => {
                      if (canInstallPwa) {
                        onInstallPwa();
                      } else {
                        setShowIosHint((v) => !v);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Simpan ke Layar Utama (Opsional)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyUniqueLink}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {copiedLink ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                  )}
                  <span>
                    {copiedLink ? "Link Tersalin" : "Salin Link Unik Rumah"}
                  </span>
                </button>
                <span className="text-[10px] text-emerald-700 font-medium">
                  ✓ Halaman unik Blok {blockCode} siap disimpan/di-bookmark
                </span>
              </div>

              <button
                type="button"
                onClick={handleLeave}
                disabled={leaving}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700 hover:underline cursor-pointer"
              >
                {leaving ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <LogOut className="w-3 h-3" />
                )}
                <span>Lepas Perangkat</span>
              </button>
            </div>

            {!isStandalone && (
              <p className="text-[10px] text-slate-500 leading-snug">
                Simpan ke Layar Utama bersifat <strong>tidak wajib</strong>, namun <strong>disarankan untuk pengguna iPhone</strong> agar notifikasi HP dapat aktif.
              </p>
            )}
          </div>

          {showIosHint && (
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
              <strong>Cara simpan ke Layar Utama HP:</strong>
              <br />• <strong>Android Chrome:</strong> Ketuk menu titik tiga (⋮) di pojok kanan atas → pilih <em>Tambahkan ke layar utama / Install app</em>.
              <br />• <strong>iPhone Safari:</strong> Ketuk ikon <em>Share</em> (kotak panah ke atas) → pilih <em>Add to Home Screen</em>.
            </div>
          )}
        </>
      )}
    </div>
  );
}
