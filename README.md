# Smart Warranty — Sistem Pemantauan Garansi & IoT Perumahan

Aplikasi web berbasis **Next.js 16 (App Router)**, **Prisma 7**, **NextAuth v5**, dan **Neon (Lakebase Postgres)** untuk pemantauan garansi/retensi unit properti, pelaporan kerusakan via QR Code, serta pemantauan sensor IoT.

---

## Prasyarat

- **Node.js** v20 atau lebih baru (`node -v`)
- **npm** (`npm -v`)
- Akses ke proyek **Neon PostgreSQL** (`smart-warranty`) — baik lewat **Neon CLI** (`npm i -g neon`) maupun **Neon Console**

---

## Cara Menjalankan Aplikasi

### 1. Clone repository & pindah ke branch `switch-db`

```bash
git clone <URL_REPO>
cd smart-warranty
git checkout switch-db
```

### 2. Install dependensi

```bash
npm install
```

### 3. Konfigurasi `.env` & Hubungkan ke Neon

Buat file `.env` di root proyek dengan struktur berikut:

```env
# NextAuth v5
AUTH_SECRET="ganti-dengan-random-secret-32-byte"
AUTH_TRUST_HOST="true"
AUTH_URL="http://localhost:3000"
NEXTAUTH_URL="http://localhost:3000"

# Neon PostgreSQL (otomatis terisi jika memakai Neon CLI di bawah)
DATABASE_URL="postgresql://<user>:<password>@<endpoint>-pooler.<region>.aws.neon.tech/neondb?sslmode=require"
DATABASE_URL_UNPOOLED="postgresql://<user>:<password>@<endpoint>.<region>.aws.neon.tech/neondb?sslmode=require"

# Opsional: Aktifkan analisis AI menggunakan Gemini API (jika kosong akan memakai fallback rule-based lokal)
# GEMINI_API_KEY="your-gemini-api-key"
# GEMINI_MODEL="gemini-3.5-flash-lite"

# Web Push Notification (HP) — buat otomatis dengan: npx web-push generate-vapid-keys
NEXT_PUBLIC_VAPID_PUBLIC_KEY="your-vapid-public-key"
VAPID_PRIVATE_KEY="your-vapid-private-key"
VAPID_SUBJECT="mailto:admin@smart-warranty.local"

# Opsional: Email Rekomendasi via Resend HTTP API (paling simpel — gratis 3.000 email/bulan, HTTPS port 443)
# RESEND_API_KEY="re_..."
# RESEND_FROM="Smart Warranty <onboarding@resend.dev>"

# Opsional: Email Rekomendasi via Brevo HTTP API (gratis 300 email/hari ke email mana saja, HTTPS port 443)
# BREVO_API_KEY="xkeysib-..."
# BREVO_SENDER_EMAIL="email-terdaftar-brevo@gmail.com"
# BREVO_SENDER_NAME="Smart Warranty"

# Alternatif: Email Rekomendasi via Gmail SMTP (App Password 16 digit)
# Jika Brevo & SMTP kosong, sistem tetap berjalan dan mencatat preview email di log server
# SMTP_HOST="smtp.gmail.com"
# SMTP_PORT="465"
# SMTP_USER="emailanda@gmail.com"
# SMTP_PASS="app-password-16-digit"
# SMTP_FROM="Smart Warranty <emailanda@gmail.com>"
```

> **Tip untuk membuat `AUTH_SECRET` acak:**
> ```bash
> node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
> ```

**Cara cepat menarik `DATABASE_URL` & `DATABASE_URL_UNPOOLED` dari akun Neon:**

1. Install & login Neon CLI menggunakan akun Neon yang sudah dibagikan:
   ```bash
   npm i -g neon@latest
   neon login
   ```
2. Tautkan proyek ini ke project Neon dan tarik variabel environment ke `.env`:
   ```bash
   neon link
   neon env pull
   ```
   *(Atau salin langsung **Pooled connection string** ke `DATABASE_URL` dan **Direct / Unpooled connection string** ke `DATABASE_URL_UNPOOLED` dari [Neon Console](https://console.neon.tech/).)*

### 4. Generate Prisma Client & Sinkronkan Database

```bash
npx prisma generate
```

Jika menggunakan branch database Neon yang masih kosong (tabel belum ada), dorong skema dan isi data demo:

```bash
npx prisma db push
npx prisma db seed
```

> **Catatan:** Migrasi/push Prisma otomatis memakai `DATABASE_URL_UNPOOLED` (sesuai [prisma7.config.ts](./prisma7.config.ts)), sedangkan runtime aplikasi memakai koneksi pooled `DATABASE_URL` (di [lib/prisma.ts](./lib/prisma.ts)).

### 5. Jalankan Server Development

```bash
npm run dev
```

Buka di browser: **http://localhost:3000** (akan otomatis diarahkan ke halaman login).

---

## Akun Demo & Rute Utama

| Halaman | URL | Keterangan |
|---|---|---|
| **Login Portal** | `http://localhost:3000/login` | Masuk sebagai Developer atau Teknisi |
| **Dashboard Overview** | `http://localhost:3000/dashboard` | Ringkasan KPI, grafik kerusakan, & saran AI |
| **Unit & Stiker QR** | `http://localhost:3000/dashboard/units` | Manajemen unit & generator QR (khusus Developer) |
| **Monitoring IoT** | `http://localhost:3000/dashboard/iot` | Pemantauan telemetri sensor (khusus Developer) |
| **Manajemen Laporan** | `http://localhost:3000/dashboard/reports` | Daftar keluhan & disposisi perbaikan |
| **Portal QR Penghuni** | `http://localhost:3000/u/unit-a01-demo` | Halaman publik hasil scan QR (tanpa login) |

**Kredensial Demo (hasil `npx prisma db seed`):**
- **Developer:** `developer@demo.id` / `demo1234`
- **Teknisi:** `teknisi@demo.id` / `demo1234`
