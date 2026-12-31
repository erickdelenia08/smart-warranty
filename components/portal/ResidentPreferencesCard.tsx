"use client";

import React, { useState } from "react";
import {
  Mail,
  BellRing,
  BellOff,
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
        text: "Notifikasi HP sudah aktif. Anda akan langsung mendapat kabar bila ada peringatan kondisi rumah atau perkembangan perbaikan.",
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
    <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      {/* Header Kartu */}
      <div>
        <h2 className="text-lg font-medium text-slate-900">Notifikasi</h2>
        <p className="mt-1 text-base text-slate-600">
          Halaman Blok {blockCode} dipakai di {activeCount} dari {maxDevices}{" "}
          perangkat
        </p>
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
        <p className="text-sm text-slate-500">
          Anda melihat ini sebagai pengelola, jadi tidak dihitung sebagai
          perangkat penghuni
        </p>
      )}

      {/* === 2 DROPDOWN UTAMA (Accordion) === */}
      <div className="border-y border-slate-200 divide-y divide-slate-200">
        {/* DROPDOWN 1: Lewat email */}
        <details className="group">
          <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Mail className="w-5 h-5 shrink-0 text-slate-600" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-base font-medium text-slate-900 leading-snug">
                  Lewat email
                </span>
                <span className="block text-sm text-slate-600 truncate">
                  {savedEmail
                    ? savedEmail
                    : "Belum diisi"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {savedEmail && (
                <span className="text-sm text-emerald-700">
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
            className="pb-5 space-y-4"
          >
            <p className="text-sm text-slate-600 leading-relaxed">
              Isi alamat email Anda agar saran perawatan rumah dari sensor dapat
              dikirim otomatis ke kotak masuk Anda.
            </p>

            <div>
              <label
                htmlFor="resident-email-input"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Alamat email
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
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Nama perangkat (opsional)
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
              className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer"
            >
              {savingEmail ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>Simpan email</span>
                </>
              )}
            </button>
          </form>
        </details>

        {/* DROPDOWN 2: Langsung ke HP (Pilihan Android / iPhone) */}
        {!isStaff && (
          <details className="group">
            <summary className="list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none py-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
              <BellRing className="w-5 h-5 shrink-0 text-slate-600" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-base font-medium text-slate-900 leading-snug">
                    Langsung ke HP
                  </span>
                  <span className="block text-sm text-slate-600">
                    {hasPush
                      ? "Sudah aktif di HP ini"
                      : "Belum aktif"}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {hasPush && (
                  <span className="text-sm text-emerald-700">
                    Aktif
                  </span>
                )}
                <ChevronDown
                  className="w-5 h-5 text-slate-500 transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </div>
            </summary>

            <div className="pb-5 space-y-5">
              <p className="text-sm text-slate-600 leading-relaxed">
                Dapatkan pemberitahuan langsung di layar HP saat ada peringatan
                kondisi rumah atau perkembangan perbaikan dari teknisi.
              </p>

              {/* Pilihan 2 Jenis HP: Android vs iPhone */}
              <div>
                <span className="block text-sm font-medium text-slate-800 mb-2">
                  Jenis HP Anda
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
                    className={`min-h-11 px-3.5 py-2.5 rounded-xl border text-base font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      phonePlatform === "android"
                        ? "bg-slate-900 text-white border-slate-900"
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
                    className={`min-h-11 px-3.5 py-2.5 rounded-xl border text-base font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      phonePlatform === "iphone"
                        ? "bg-slate-900 text-white border-slate-900"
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
                <div className="space-y-3">
                  {hasPush ? (
                    <>
                      <div className="flex items-center gap-2 text-sm font-medium text-emerald-800">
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
                        className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pushLoading ? (
                          <Loader2
                            className="w-4 h-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <BellOff className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Matikan notifikasi HP</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        Di HP Android, Anda bisa langsung mengaktifkan
                        notifikasi cukup dengan menekan tombol di bawah lalu
                        pilih <strong>Izinkan</strong>.
                      </p>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        disabled={pushLoading || !device}
                        className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer"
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
                            <span>Aktifkan notifikasi HP</span>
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
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm font-medium text-emerald-900">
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
                        className="w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-base font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {pushLoading ? (
                          <Loader2
                            className="w-4 h-4 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <BellOff className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>Matikan notifikasi HP</span>
                      </button>
                    </div>
                  ) : isStandalone ? (
                    <div className="space-y-3">
                      <p className="text-sm text-slate-700 leading-relaxed">
                        Halaman sudah dibuka dari <strong>Layar Utama iPhone</strong>.
                        Tekan tombol di bawah lalu pilih{" "}
                        <strong>Izinkan</strong> untuk mulai menerima
                        notifikasi.
                      </p>
                      <button
                        type="button"
                        onClick={handleEnablePush}
                        disabled={pushLoading || !device}
                        className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 rounded-xl transition-colors cursor-pointer"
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
                            <span>Aktifkan notifikasi HP</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      <p className="text-sm font-medium text-slate-900 leading-snug">
                        Tiga langkah di Safari iPhone
                      </p>

                      {/* Visualisasi 3 Langkah Bergambar Ikon */}
                      <ol className="space-y-5">
                        {/* Langkah 1 */}
                        <li className="flex items-start gap-3">
                          <span className="w-6 text-base font-medium text-slate-900 tabular-nums">
                            1.
                          </span>
                          <Share
                            className="order-last w-5 h-5 mt-1 shrink-0 text-slate-600"
                            aria-hidden="true"
                          />
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-medium text-slate-900">
                              Ketuk tombol Bagikan
                            </p>
                            <p className="mt-0.5">
                              Cari ikon <strong>kotak dengan panah ke atas</strong>{" "}
                              di bagian bawah layar Safari iPhone Anda.
                            </p>
                          </div>
                        </li>

                        {/* Langkah 2 */}
                        <li className="flex items-start gap-3">
                          <span className="w-6 text-base font-medium text-slate-900 tabular-nums">
                            2.
                          </span>
                          <PlusSquare
                            className="order-last w-5 h-5 mt-1 shrink-0 text-slate-600"
                            aria-hidden="true"
                          />
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-medium text-slate-900">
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
                        <li className="flex items-start gap-3">
                          <span className="w-6 text-base font-medium text-slate-900 tabular-nums">
                            3.
                          </span>
                          <Home
                            className="order-last w-5 h-5 mt-1 shrink-0 text-slate-600"
                            aria-hidden="true"
                          />
                          <div className="flex-1 text-sm text-slate-700 leading-relaxed pt-0.5">
                            <p className="font-medium text-slate-900">
                              Buka dari Layar Utama
                            </p>
                            <p className="mt-0.5">
                              Tutup Safari, buka ikon{" "}
                              <strong>Smart Warranty</strong> di Layar Utama
                              iPhone Anda, lalu buka menu ini dan tekan tombol{" "}
                              <strong>Aktifkan notifikasi HP</strong>.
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

      {/* Bagian Bawah: Simpan/Salin alamat rumah & Lepas perangkat */}
      {!isStaff && (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {!isStandalone && canInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                className="min-h-11 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Simpan ke layar utama</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyUniqueLink}
              className="min-h-11 inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-xl transition-colors cursor-pointer"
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
                {copiedLink ? "Alamat tersalin" : "Salin alamat rumah"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLeave}
              disabled={leaving}
              className="min-h-11 inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 rounded-xl transition-colors cursor-pointer ml-auto"
            >
              {leaving ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Lepas perangkat</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
