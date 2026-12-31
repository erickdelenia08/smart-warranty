"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Bell,
  AlertTriangle,
  Sparkles,
  Wrench,
  CheckCheck,
  RefreshCw,
  X,
} from "lucide-react";

export interface PortalNotificationItem {
  id: string;
  type: "SENSOR_ANOMALY" | "AI_RECOMMENDATION" | "REPORT_UPDATE" | string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string | Date;
}

interface NotificationBellProps {
  token: string;
  notifications: PortalNotificationItem[];
  unreadCount: number;
  onNotificationsChange: (
    notifications: PortalNotificationItem[],
    unreadCount: number
  ) => void;
  onSelectNotification: (notification: PortalNotificationItem) => void;
}

function formatRelativeTime(dateInput: string | Date): string {
  const date = new Date(dateInput);
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "Baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationBell({
  token,
  notifications,
  unreadCount,
  onNotificationsChange,
  onSelectNotification,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const fetchLatest = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/public/units/${token}/notifications`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        onNotificationsChange(
          json.notifications || [],
          json.unreadCount ?? 0
        );
      }
    } catch {
      // Abaikan kegagalan jaringan sementara
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      fetchLatest();
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    try {
      setMarkingAll(true);
      const res = await fetch(`/api/public/units/${token}/notifications`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        onNotificationsChange(
          notifications.map((n) => ({ ...n, isRead: true })),
          0
        );
      }
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (item: PortalNotificationItem) => {
    setOpen(false);
    onSelectNotification(item);

    if (!item.isRead) {
      try {
        await fetch(`/api/public/units/${token}/notifications`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id }),
        });
        const nextList = notifications.map((n) =>
          n.id === item.id ? { ...n, isRead: true } : n
        );
        const nextUnread = nextList.filter((n) => !n.isRead).length;
        onNotificationsChange(nextList, nextUnread);
      } catch {
        // Non-blocking
      }
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Lihat notifikasi terbaru"
        aria-expanded={open}
        className="relative min-w-11 min-h-11 p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer flex items-center justify-center"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header Panel */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Notifikasi Terbaru
              </h3>
              {unreadCount > 0 && (
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                  {unreadCount} baru
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={fetchLatest}
                disabled={loading}
                aria-label="Muat ulang notifikasi"
                title="Muat ulang"
                className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  disabled={markingAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 bg-white border border-slate-200 rounded-lg cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tandai dibaca</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup panel notifikasi"
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer sm:hidden"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Daftar Notifikasi */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="p-6 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" aria-hidden="true" />
                <p className="text-base font-semibold text-slate-800">
                  Belum ada notifikasi
                </p>
                <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                  Peringatan kondisi rumah, saran perawatan, dan perkembangan
                  perbaikan akan muncul di sini.
                </p>
              </div>
            ) : (
              notifications.map((item) => {
                const iconStyle =
                  item.type === "SENSOR_ANOMALY"
                    ? {
                        bg: "bg-amber-100 text-amber-700",
                        Icon: AlertTriangle,
                      }
                    : item.type === "REPORT_UPDATE"
                    ? {
                        bg: "bg-emerald-100 text-emerald-700",
                        Icon: Wrench,
                      }
                    : {
                        bg: "bg-indigo-100 text-indigo-700",
                        Icon: Sparkles,
                      };
                const Icon = iconStyle.Icon;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`w-full text-left px-4 py-3.5 flex items-start gap-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                      !item.isRead ? "bg-blue-50/40" : "bg-white"
                    }`}
                  >
                    <div
                      className={`p-2 rounded-lg shrink-0 mt-0.5 ${iconStyle.bg}`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-sm text-slate-700 mt-1 leading-relaxed">
                        {item.body}
                      </p>
                      <span className="inline-block text-xs text-slate-500 mt-1.5">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
