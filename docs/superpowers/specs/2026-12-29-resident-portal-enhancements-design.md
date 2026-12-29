# Desain Peningkatan Portal Penghuni (Notifikasi, Landscape Desktop, PWA, & Batas 4 Perangkat)

**Tanggal:** 2026-12-29  
**Branch:** `feat/resident-portal-notifications`

## 1. Tujuan & Cakupan
Menjadikan halaman QR penghuni (`/u/[token]`) sebagai portal hunian pribadi yang:
1. Mengirim **notifikasi rekomendasi ke email penghuni** setiap kali anomali/rekomendasi baru terbentuk.
2. Menyediakan **tampilan desktop landscape 2 kolom** (sambil mempertahankan kenyamanan 1 kolom di HP).
3. Mengirim **notifikasi HP (Web Push VAPID)** untuk:
   - Update status laporan perbaikan (*Diproses / Selesai*).
   - Anomali sensor dengan pesan singkat berisi angka sensor + `"1 rekomendasi baru (klik untuk melihat selengkapnya)"`.
4. Menjaga **alamat web tidak hilang setelah sekali scan** via Cookie + `localStorage` (*Remember My Home*) + PWA (*Simpan ke Layar Utama*).
5. Membatasi akses halaman unit **maksimal 4 orang/perangkat per unit rumah** (`MAX_DEVICES_PER_UNIT = 4`), dengan pengecualian untuk Developer/Teknisi yang sudah login.
6. Menyediakan **ikon lonceng notifikasi** di header untuk melihat kabar terbaru dan menandai sudah dibaca.
7. Menyediakan **kolom input email** di halaman penghuni agar penghuni dapat mendaftarkan/mengubah email penerima rekomendasi.

## 2. Pendekatan yang Dipilih
- **Manajemen Akses & Preferensi Terpadu (`UnitDeviceAccess`):** Setiap perangkat penghuni yang membuka `/u/[token]` mendapat token perangkat unik (disimpan di Cookie `sw_device_token` dan `localStorage`), mengisi 1 dari maksimal 4 slot per unit. Tabel yang sama menyimpan `label`, `email` rekomendasi, dan kredensial `Web Push` (`pushEndpoint`, `pushP256dh`, `pushAuth`) per perangkat.
- **Feed Notifikasi Terpusat (`UnitNotification`):** Setiap kejadian anomali/rekomendasi baru dan perubahan status perbaikan dicatat ke tabel `UnitNotification` untuk ditampilkan pada ikon lonceng di header `/u/[token]`.
- **Pengiriman Email & Push Non-Blocking:** Menggunakan `nodemailer` (SMTP Gmail/umum, dengan fallback log aman jika SMTP belum diisi di `.env`) dan `web-push` (VAPID, 100% gratis, membersihkan subscription kedaluwarsa otomatis).
- **Persistensi Alamat QR:** Cookie `sw_last_unit_token` (berlaku 1 tahun) + `localStorage` membuat akses ke `/` bagi penghuni non-login otomatis mengarah ke `/u/[token]`, sekaligus didukung `manifest.json` & Service Worker (`public/sw.js`) untuk instalasi PWA di layar utama HP.

## 3. Batasan & Non-Goals
- Penghuni tetap **tidak memerlukan akun/password login**.
- Push Notification di perangkat HP nyata memerlukan koneksi HTTPS (misal Vercel atau HTTPS tunnel); di `localhost` langsung dapat diuji.
- Developer tetap bisa melihat jumlah slot terpakai (`X/4 Perangkat`) dan mereset akses perangkat unit dari `/dashboard/units`.
