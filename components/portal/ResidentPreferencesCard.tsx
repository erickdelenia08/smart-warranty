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
  LogOut,
  Download,
  Copy,
  Check,
  ChevronDown,
  Share,
  PlusSquare,
  Home,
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

type PhonePlatform = "android" | "iphone";

function detectDefaultPhonePlatform(): PhonePlatform {
  if (typeof navigator === "undefined") return "android";
  const ua = navigator.userAgent || "";
  const isAppleMobile =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isAppleMobile ? "iphone" : "android";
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
  const [pushLoading, setPushLoading] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [phonePlatform, setPhonePlatform] = useState<PhonePlatform>(
    detectDefaultPhonePlatform
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const hasPush = Boolean(device?.hasPush);

  const handleCopyUniqueLink = async () => {
    if (typeof window === "undefined") return;
    const uniqueUrl = `${window.location.origin}/u/${token}`;
    try {
      await navigator.clipboard.writeText(uniqueUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setFeedback({
        type: "info",
        text: `Alamat rumah Anda: ${uniqueUrl}`,
      });
    }
  };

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
      let json: {
        error?: string;
        email?: string | null;
        device?: CurrentDeviceInfo | null;
      } = {};
      try {
        json = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(
          "Koneksi sedang terputus. Silakan muat ulang halaman lalu coba lagi."
        );
      }
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan alamat email.");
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
          ? `Alamat email tersimpan: ${nextSavedEmail}. Saran perawatan rumah akan dikirim ke email tersebut.`
          : "Alamat email berhasil dihapus.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Gagal menyimpan alamat email. Silakan coba lagi.",
      });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleEnablePush = async () => {
    if (!device) return;
    setFeedback(null);

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setFeedback({
        type: "error",
        text: "Notifikasi HP hanya dapat diaktifkan melalui tautan resmi yang aman. Silakan buka ulang dari stiker QR resmi rumah Anda.",
      });
      return;
    }

    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setPhonePlatform("iphone");
      setFeedback({
        type: "info",
        text: "Untuk pengguna iPhone, silakan simpan halaman ini ke Layar Utama dulu sesuai 3 langkah di bawah, lalu buka dari ikon di Layar Utama agar notifikasi bisa aktif.",
      });
      return;
    }

    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (!vapidKey) {
      setFeedback({
        type: "error",
        text: "Layanan notifikasi HP sedang dalam penyiapan oleh pengelola. Silakan coba lagi nanti.",
      });
      return;
    }

    try {
      setPushLoading(true);
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setFeedback({
          type: "error",
          text: "Izin notifikasi belum disetujui. Silakan izinkan notifikasi di pengaturan browser HP Anda, lalu coba lagi.",
        });
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      // Bersihkan langganan lama agar selalu cocok dengan kunci server terbaru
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
        throw new Error(json.error || "Gagal mengaktifkan notifikasi HP.");
      }

      onDeviceUpdated({ ...device, hasPush: true });
      setFeedback({
        type: "success",
        text: "Notifikasi HP berhasil diaktifkan! Anda akan langsung mendapat kabar bila ada peringatan kondisi rumah atau perkembangan perbaikan.",
      });
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Belum berhasil mengaktifkan notifikasi HP. Silakan coba lagi.",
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
        text: "Notifikasi HP untuk perangkat ini sudah dimatikan.",
      });
    } finally {
      setPushLoading(false);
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
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
      {/* Header Kartu */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900 leading-snug">
            Notifikasi &amp; Akses Rumah
          </h2>
          <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">
            Atur pemberitahuan untuk Blok {blockCode}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
          <Users className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span>
            {activeCount}/{maxDevices} Perangkat
          </span>
        </span>
      </div>

      {/* Pesan Status / Feedback */}
      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live={feedback.type === "error" ? "assertive" : "polite"}
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 leading-relaxed ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-950"
              : feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-blue-50 border-blue-200 text-blue-950"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle
              className="w-5 h-5 shrink-0 mt-0.5 text-red-600"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2
              className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600"
              aria-hidden="true"
            />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {isStaff && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700 leading-relaxed">
          Mode <strong>Pratinjau Pengelola</strong> (tidak mengurangi kuota{" "}
          {maxDevices} perangkat penghuni).
        </div>
      )}

      {/* === 2 DROPDOWN UTAMA (Accordion) === */}
      <div className="space-y-3">
        {/* DROPDOWN 1: Notifikasi lewat Email */}
        <details className="group rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none px-4 py-3.5 min-h-13 flex items-center justify-between gap-3 bg-white hover:bg-slate-50 transition-colors">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700 shrink-0">
                <Mail className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-base font-bold text-slate-900 leading-snug">
                  Notifikasi lewat Email
                </span>
                <span className="block text-sm text-slate-600 truncate">
                  {savedEmail
                    ? `Tersimpan: ${savedEmail}`
                    : "Masukkan email untuk saran perawatan rumah"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {savedEmail && (
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Aktif
                </span>
              )}
              <ChevronDown
                className="w-5 h-5 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                aria-hidden="true"
              />
            </div>
          </summary>

          <form
            onSubmit={handleSaveEmail}
            className="p-4 pt-3 border-t border-slate-200/80 space-y-3.5 bg-white"
          >
            <p className="text-sm text-slate-600 leading-relaxed">
              Isi alamat email Anda agar saran perawatan rumah dari sensor dapat
              dikirim otomatis ke kotak masuk Anda.
            </p>

            <div>
              <label
                htmlFor="resident-email-input"
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Alamat Email
              </label>
              <div className="relative">
                <Mail
                  className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="resident-email-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contoh: budi@gmail.com"
                  className="w-full pl-10 pr-3.5 py-2.5 min-h-11 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            {!isStaff && (
              <div>
                <label
                  htmlFor="resident-device-label-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  Nama Perangkat (Opsional)
                </label>
                <input
                  id="resident-device-label-input"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Contoh: HP Bapak atau HP Ibu"
                  className="w-full px-3.5 py-2.5 min-h-11 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 text-slate-900 placeholder:text-slate-400"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={savingEmail || (!device && !isStaff)}
              className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer"
            >
              {savingEmail ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan Email</span>
                </>
              )}
            </button>
          </form>
        </details>

        {/* DROPDOWN 2: Notifikasi Langsung ke HP (Pilihan Android / iPhone) */}
        {!isStaff && (
          <details className="group rounded-xl border border-slate-200 bg-slate-50/40 overflow-hidden">
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none px-4 py-3.5 min-h-13 flex items-center justify-between gap-3 bg-white hover:bg-slate-50 transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
                  <BellRing className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="block text-base font-bold text-slate-900 leading-snug">
                    Notifikasi Langsung ke HP
                  </span>
                  <span className="block text-sm text-slate-600">
                    {hasPush
                      ? "Sudah aktif di HP ini"
                      : "Pilih jenis HP (Android / iPhone) untuk mengaktifkan"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {hasPush && (
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    Aktif
                  </span>
                )}
                <ChevronDown
                  className="w-5 h-5 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </div>
            </summary>

            <div className="p-4 pt-3 border-t border-slate-200/80 space-y-4 bg-white">
              <p className="text-sm text-slate-600 leading-relaxed">
                Dapatkan pemberitahuan langsung di layar HP saat ada peringatan
                kondisi rumah atau perkembangan perbaikan dari teknisi.
              </p>

              {/* Pilihan 2 Jenis HP: Android vs iPhone */}
              <div>
                <span className="block text-sm font-semibold text-slate-800 mb-2">
                  Pilih jenis HP yang sedang Anda gunakan:
                </span>
                <div
                  className="grid grid-cols-2 gap-2.5"
                  role="group"
                  aria-label="Pilih jenis HP"
                >
                  <button
                    type="button"
                    aria-pressed={phonePlatform === "android"}
                    onClick={() => setPhonePlatform("android")}
                    className={`min-h-11 px-3.5 py-2.5 rounded-xl border text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      phonePlatform === "android"
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>Android</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={phonePlatform === "iphone"}
                    onClick={() => setPhonePlatform("iphone")}
                    className={`min-h-11 px-3.5 py-2.5 rounded-xl border text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      phonePlatform === "iphone"
                        ? "bg-slate-900 text-white border-slate-900 shadow-xs"
                        : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>iPhone</span>
                  </button>
                </div>
              </div>

              {/* Konten Khusus ANDROID */}
              {phonePlatform === "android" && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  {hasPush ? (
                    <>
                      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                        <CheckCircle2
                          className="w-5 h-5 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Notifikasi sudah aktif di HP Android ini.</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleDisablePush}
                        disabled={pushLoading}
                        className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pushLoading ? (
                          <Loader2
                            className="w-4 h-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <BellOff className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Matikan Notifikasi HP</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        Di HP Android, Anda bisa langsung mengaktifkan
                        notifikasi cukup dengan menekan tombol di bawah lalu
                        pilih <strong>Izinkan (Allow)</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        disabled={pushLoading || !device}
                        className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl transition-colors cursor-pointer shadow-xs"
                      >
                        {pushLoading ? (
                          <>
                            <Loader2
                              className="w-5 h-5 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Mengaktifkan...</span>
                          </>
                        ) : (
                          <>
                            <BellRing className="w-5 h-5" aria-hidden="true" />
                            <span>Aktifkan Notifikasi HP</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Konten Khusus IPHONE (Visualisasi 3 Langkah) */}
              {phonePlatform === "iphone" && (
                <div className="space-y-3.5">
                  {hasPush ? (
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                        <CheckCircle2
                          className="w-5 h-5 text-emerald-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Notifikasi sudah aktif di iPhone ini.</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleDisablePush}
                        disabled={pushLoading}
                        className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pushLoading ? (
                          <Loader2
                            className="w-4 h-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <BellOff className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Matikan Notifikasi HP</span>
                      </button>
                    </div>
                  ) : isStandalone ? (
                    <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                      <p className="text-sm text-emerald-950 leading-relaxed">
                        Halaman sudah dibuka dari <strong>Layar Utama iPhone</strong>.
                        Tekan tombol di bawah lalu pilih{" "}
                        <strong>Izinkan (Allow)</strong> untuk mulai menerima
                        notifikasi.
                      </p>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        disabled={pushLoading || !device}
                        className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 rounded-xl transition-colors cursor-pointer shadow-xs"
                      >
                        {pushLoading ? (
                          <>
                            <Loader2
                              className="w-5 h-5 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Mengaktifkan...</span>
                          </>
                        ) : (
                          <>
                            <BellRing className="w-5 h-5" aria-hidden="true" />
                            <span>Aktifkan Notifikasi HP</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
                      <p className="text-sm font-bold text-slate-900 leading-snug">
                        Ikuti 3 langkah mudah ini di Safari iPhone agar
                        notifikasi bisa masuk:
                      </p>

                      {/* Visualisasi 3 Langkah Bergambar Ikon */}
                      <ol className="space-y-3">
                        {/* Langkah 1 */}
                        <li className="flex items-start gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
                          <div className="flex flex-col items-center shrink-0 gap-1">
                            <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                              1
                            </span>
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
                              <Share className="w-5 h-5" aria-hidden="true" />
                            </div>
                          </div>
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-bold text-slate-900">
                              Ketuk tombol Bagikan (Share)
                            </p>
                            <p className="mt-0.5">
                              Cari ikon <strong>kotak dengan panah ke atas</strong>{" "}
                              di bagian bawah layar Safari iPhone Anda.
                            </p>
                          </div>
                        </li>

                        {/* Langkah 2 */}
                        <li className="flex items-start gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
                          <div className="flex flex-col items-center shrink-0 gap-1">
                            <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                              2
                            </span>
                            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-300 text-slate-700 flex items-center justify-center">
                              <PlusSquare
                                className="w-5 h-5"
                                aria-hidden="true"
                              />
                            </div>
                          </div>
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-bold text-slate-900">
                              Pilih &ldquo;Tambahkan ke Layar Utama&rdquo;
                            </p>
                            <p className="mt-0.5">
                              Geser menu ke bawah, ketuk{" "}
                              <strong>Add to Home Screen</strong> (ikon tanda{" "}
                              <strong>+</strong>), lalu tekan{" "}
                              <strong>Tambah / Add</strong>.
                            </p>
                          </div>
                        </li>

                        {/* Langkah 3 */}
                        <li className="flex items-start gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
                          <div className="flex flex-col items-center shrink-0 gap-1">
                            <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                              3
                            </span>
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                              <Home className="w-5 h-5" aria-hidden="true" />
                            </div>
                          </div>
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-bold text-slate-900">
                              Buka dari Layar Utama &amp; Aktifkan
                            </p>
                            <p className="mt-0.5">
                              Tutup Safari, buka ikon{" "}
                              <strong>Smart Warranty</strong> di Layar Utama
                              iPhone Anda, lalu buka menu ini dan tekan tombol{" "}
                              <strong>Aktifkan Notifikasi HP</strong>.
                            </p>
                          </div>
                        </li>
                      </ol>
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>
        )}
      </div>

      {/* Bagian Bawah: Simpan/Salin Alamat Rumah & Lepas Perangkat */}
      {!isStaff && (
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {!isStandalone && canInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="min-h-11 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Simpan ke Layar Utama</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyUniqueLink}
              className="min-h-11 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <Check
                  className="w-4 h-4 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="w-4 h-4 text-slate-500" aria-hidden="true" />
              )}
              <span>
                {copiedLink ? "Alamat Tersalin" : "Salin Alamat Rumah"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLeave}
              disabled={leaving}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer ml-auto"
            >
              {leaving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Lepas Perangkat</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
