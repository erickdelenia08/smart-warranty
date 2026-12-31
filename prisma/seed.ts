import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../lib/prisma";
import {
  Role,
  DamageCategory,
  ReportStatus,
  ServiceType,
  DeviceMode,
  NotificationType,
} from "../generated/prisma/enums";
import { evaluateSensorAlert } from "../lib/constants";

async function main() {
  console.log("🌱 Memulai seeding database smart-warranty...");

  const now = new Date();

  // 1. Akun Pengguna (DEVELOPER & TEKNISI)
  const passwordHash = await bcrypt.hash("demo1234", 10);

  const developerUser = await prisma.user.upsert({
    where: { email: "developer@demo.id" },
    update: {
      name: "Developer Demo",
      passwordHash,
      role: Role.DEVELOPER,
    },
    create: {
      email: "developer@demo.id",
      name: "Developer Demo",
      passwordHash,
      role: Role.DEVELOPER,
    },
  });
  console.log(`✅ User Developer siap: ${developerUser.email}`);

  const teknisiUser = await prisma.user.upsert({
    where: { email: "teknisi@demo.id" },
    update: {
      name: "Teknisi Lapangan Demo",
      passwordHash,
      role: Role.TEKNISI,
    },
    create: {
      email: "teknisi@demo.id",
      name: "Teknisi Lapangan Demo",
      passwordHash,
      role: Role.TEKNISI,
    },
  });
  console.log(`✅ User Teknisi siap: ${teknisiUser.email}`);

  // 2. Unit Contoh
  // A-01: BAST 30 hari lalu (Garansi aktif)
  const bastA01 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const unitA01 = await prisma.unit.upsert({
    where: { blockCode: "A-01" },
    update: {
      cluster: "Blok A",
      houseType: "Tipe 36/72",
      qrToken: "unit-a01-demo",
      ownerName: "Budi Santoso",
      hasSensor: true,
      bastDate: bastA01,
      warrantyDays: 100,
    },
    create: {
      blockCode: "A-01",
      cluster: "Blok A",
      houseType: "Tipe 36/72",
      qrToken: "unit-a01-demo",
      ownerName: "Budi Santoso",
      hasSensor: true,
      bastDate: bastA01,
      warrantyDays: 100,
    },
  });
  console.log(`✅ Unit A-01 siap (${unitA01.blockCode})`);

  // A-02: BAST 60 hari lalu (Garansi aktif)
  const bastA02 = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
  const unitA02 = await prisma.unit.upsert({
    where: { blockCode: "A-02" },
    update: {
      cluster: "Blok A",
      houseType: "Tipe 36/72",
      qrToken: "unit-a02-demo",
      ownerName: "Siti Rahma",
      bastDate: bastA02,
      warrantyDays: 100,
    },
    create: {
      blockCode: "A-02",
      cluster: "Blok A",
      houseType: "Tipe 36/72",
      qrToken: "unit-a02-demo",
      ownerName: "Siti Rahma",
      bastDate: bastA02,
      warrantyDays: 100,
    },
  });
  console.log(`✅ Unit A-02 siap (${unitA02.blockCode})`);

  // B-05: BAST 150 hari lalu (Garansi berakhir)
  const bastB05 = new Date(now.getTime() - 150 * 24 * 60 * 60 * 1000);
  const unitB05 = await prisma.unit.upsert({
    where: { blockCode: "B-05" },
    update: {
      cluster: "Blok B",
      houseType: "Tipe 45/90",
      qrToken: "unit-b05-demo",
      ownerName: "Joko Widodo",
      bastDate: bastB05,
      warrantyDays: 100,
    },
    create: {
      blockCode: "B-05",
      cluster: "Blok B",
      houseType: "Tipe 45/90",
      qrToken: "unit-b05-demo",
      ownerName: "Joko Widodo",
      bastDate: bastB05,
      warrantyDays: 100,
    },
  });
  console.log(`✅ Unit B-05 siap (${unitB05.blockCode})`);

  // 3. IoT Device
  // Device 1: Terpasang ke Unit A-01
  const deviceA01 = await prisma.iotDevice.upsert({
    where: { deviceCode: "KIT-ESP32-01" },
    update: {
      deviceKey: "esp32-secret-key-01",
      mode: DeviceMode.RETENTION_KIT,
      isActive: true,
      unitId: unitA01.id,
      lastSeenAt: now,
    },
    create: {
      deviceCode: "KIT-ESP32-01",
      deviceKey: "esp32-secret-key-01",
      mode: DeviceMode.RETENTION_KIT,
      isActive: true,
      unitId: unitA01.id,
      lastSeenAt: now,
    },
  });
  console.log(`✅ IoT Device KIT-ESP32-01 terpasang ke Unit A-01`);

  // Device 2: Standby (unitId: null)
  await prisma.iotDevice.upsert({
    where: { deviceCode: "KIT-ESP32-02" },
    update: {
      deviceKey: "esp32-secret-key-02",
      mode: DeviceMode.RETENTION_KIT,
      isActive: true,
      unitId: null,
      lastSeenAt: null,
    },
    create: {
      deviceCode: "KIT-ESP32-02",
      deviceKey: "esp32-secret-key-02",
      mode: DeviceMode.RETENTION_KIT,
      isActive: true,
      unitId: null,
      lastSeenAt: null,
    },
  });
  console.log(`✅ IoT Device KIT-ESP32-02 standby`);

  // 4. Contoh Damage Reports (Dinding, Plafon, Pintu, Sanitasi)
  await prisma.damageReport.upsert({
    where: { id: "seed-report-dinding-01" },
    update: {
      unitId: unitA01.id,
      category: DamageCategory.DINDING,
      subIssues: "Retak rambut, Cat mengelupas",
      description: "Dinding ruang tamu tampak retak rambut memanjang vertikal dan cat mengelupas di bawah jendela.",
      reporterWa: "081234567890",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.IN_PROGRESS,
      repairNote: "Sudah dijadwalkan teknisi untuk penambalan plamir dan pengecatan ulang.",
    },
    create: {
      id: "seed-report-dinding-01",
      unitId: unitA01.id,
      category: DamageCategory.DINDING,
      subIssues: "Retak rambut, Cat mengelupas",
      description: "Dinding ruang tamu tampak retak rambut memanjang vertikal dan cat mengelupas di bawah jendela.",
      reporterWa: "081234567890",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.IN_PROGRESS,
      repairNote: "Sudah dijadwalkan teknisi untuk penambalan plamir dan pengecatan ulang.",
    },
  });

  await prisma.damageReport.upsert({
    where: { id: "seed-report-plafon-01" },
    update: {
      unitId: unitA01.id,
      category: DamageCategory.PLAFON,
      subIssues: "Bocor/bercak air, Sambungan retak",
      description: "Ada noda kuning bekas rembesan air di plafon gypsum kamar utama dekat sambungan.",
      reporterWa: "081234567890",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.PENDING,
    },
    create: {
      id: "seed-report-plafon-01",
      unitId: unitA01.id,
      category: DamageCategory.PLAFON,
      subIssues: "Bocor/bercak air, Sambungan retak",
      description: "Ada noda kuning bekas rembesan air di plafon gypsum kamar utama dekat sambungan.",
      reporterWa: "081234567890",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.PENDING,
    },
  });

  await prisma.damageReport.upsert({
    where: { id: "seed-report-pintu-01" },
    update: {
      unitId: unitA02.id,
      category: DamageCategory.PINTU,
      subIssues: "Daun pintu seret, Engsel kendur",
      description: "Pintu utama susah ditutup rapat karena bagian bawah menggesek lantai keramik.",
      reporterWa: "082198765432",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.RESOLVED,
      repairNote: "Engsel telah dikencangkan dan bagian bawah daun pintu diserut 2mm. Selesai.",
    },
    create: {
      id: "seed-report-pintu-01",
      unitId: unitA02.id,
      category: DamageCategory.PINTU,
      subIssues: "Daun pintu seret, Engsel kendur",
      description: "Pintu utama susah ditutup rapat karena bagian bawah menggesek lantai keramik.",
      reporterWa: "082198765432",
      serviceType: ServiceType.WARRANTY,
      status: ReportStatus.RESOLVED,
      repairNote: "Engsel telah dikencangkan dan bagian bawah daun pintu diserut 2mm. Selesai.",
    },
  });

  await prisma.damageReport.upsert({
    where: { id: "seed-report-sanitasi-01" },
    update: {
      unitId: unitB05.id,
      category: DamageCategory.SANITASI,
      subIssues: "Pipa/kran bocor, Bau saluran",
      description: "Kran wastafel kamar mandi menetes terus dan pipa pembuangan tercium bau tidak sedap.",
      reporterWa: "085611223344",
      serviceType: ServiceType.HOME_CARE,
      status: ReportStatus.PENDING,
    },
    create: {
      id: "seed-report-sanitasi-01",
      unitId: unitB05.id,
      category: DamageCategory.SANITASI,
      subIssues: "Pipa/kran bocor, Bau saluran",
      description: "Kran wastafel kamar mandi menetes terus dan pipa pembuangan tercium bau tidak sedap.",
      reporterWa: "085611223344",
      serviceType: ServiceType.HOME_CARE,
      status: ReportStatus.PENDING,
    },
  });
  console.log(`✅ 4 Damage Reports berhasil dibuat/diperbarui`);

  // 5. 10 Data SensorLog historis untuk Unit A-01 (DeviceId: KIT-ESP32-01)
  const sensorLogsData = [
    { temp: 28.2, hum: 62.0, lux: 210, gas: 140, hoursAgo: 24 },
    { temp: 28.8, hum: 64.5, lux: 280, gas: 155, hoursAgo: 21 },
    { temp: 31.0, hum: 68.0, lux: 350, gas: 190, hoursAgo: 18 },
    { temp: 33.5, hum: 72.0, lux: 420, gas: 210, hoursAgo: 15 },
    { temp: 34.8, hum: 76.5, lux: 390, gas: 260, hoursAgo: 12 }, // WARNING (temp > 34, hum > 75)
    { temp: 33.2, hum: 78.0, lux: 310, gas: 240, hoursAgo: 9 },  // WARNING (hum > 75)
    { temp: 30.5, hum: 74.0, lux: 180, gas: 220, hoursAgo: 6 },
    { temp: 29.1, hum: 69.5, lux: 80,  gas: 180, hoursAgo: 4 },
    { temp: 28.0, hum: 67.0, lux: 20,  gas: 160, hoursAgo: 2 },
    { temp: 27.5, hum: 65.0, lux: 10,  gas: 150, hoursAgo: 0.5 },
  ];

  for (let i = 0; i < sensorLogsData.length; i++) {
    const log = sensorLogsData[i];
    const logId = `seed-sensor-log-${(i + 1).toString().padStart(2, "0")}`;
    const createdAt = new Date(now.getTime() - log.hoursAgo * 60 * 60 * 1000);
    const alertLevel = evaluateSensorAlert({
      temperature: log.temp,
      humidity: log.hum,
      lightLux: log.lux,
      gasLevel: log.gas,
    });

    await prisma.sensorLog.upsert({
      where: { id: logId },
      update: {
        deviceId: deviceA01.id,
        unitId: unitA01.id,
        temperature: log.temp,
        humidity: log.hum,
        lightLux: log.lux,
        gasLevel: log.gas,
        alertLevel,
        createdAt,
      },
      create: {
        id: logId,
        deviceId: deviceA01.id,
        unitId: unitA01.id,
        temperature: log.temp,
        humidity: log.hum,
        lightLux: log.lux,
        gasLevel: log.gas,
        alertLevel,
        createdAt,
      },
    });
  }
  console.log(`✅ 10 SensorLog historis berhasil diisi untuk Unit A-01`);

  // 6. 1 AiRecommendation awal untuk Unit A-01
  const aiRec = await prisma.aiRecommendation.upsert({
    where: { id: "seed-ai-rec-01" },
    update: {
      unitId: unitA01.id,
      riskScore: 68,
      residentAdvice:
        "Kelembapan ruangan sempat mencapai 78% saat siang hari. Disarankan untuk membuka ventilasi silang atau menyalakan exhaust fan pada pukul 11:00 - 15:00 guna mencegah potensi tumbuhnya jamur pada dinding dan plafon gypsum.",
      developerAdvice:
        "Terdeteksi anomali kelembapan tinggi bersamaan dengan laporan rembesan plafon di Unit A-01. Prioritaskan inspeksi dak beton / talang atap saat cuaca hujan untuk mencegah pelapukan struktur plafon sebelum masa retensi 100 hari berakhir.",
      triggerSource: "AUTO_ANOMALY",
      createdAt: now,
    },
    create: {
      id: "seed-ai-rec-01",
      unitId: unitA01.id,
      riskScore: 68,
      residentAdvice:
        "Kelembapan ruangan sempat mencapai 78% saat siang hari. Disarankan untuk membuka ventilasi silang atau menyalakan exhaust fan pada pukul 11:00 - 15:00 guna mencegah potensi tumbuhnya jamur pada dinding dan plafon gypsum.",
      developerAdvice:
        "Terdeteksi anomali kelembapan tinggi bersamaan dengan laporan rembesan plafon di Unit A-01. Prioritaskan inspeksi dak beton / talang atap saat cuaca hujan untuk mencegah pelapukan struktur plafon sebelum masa retensi 100 hari berakhir.",
      triggerSource: "AUTO_ANOMALY",
      createdAt: now,
    },
  });
  console.log(`✅ AI Recommendation awal siap untuk Unit A-01 (Risk: ${aiRec.riskScore})`);

  // 7. Contoh Notifikasi Awal untuk Unit A-01
  await prisma.unitNotification.upsert({
    where: { id: "seed-notif-01" },
    update: {
      unitId: unitA01.id,
      type: NotificationType.AI_RECOMMENDATION,
      title: "Anomali Sensor • Blok A-01",
      body: "Suhu 33.2°C, Lembap 78%, Gas 240 ppm — 1 rekomendasi baru (klik untuk melihat selengkapnya)",
      isRead: false,
      createdAt: new Date(now.getTime() - 30 * 60 * 1000),
    },
    create: {
      id: "seed-notif-01",
      unitId: unitA01.id,
      type: NotificationType.AI_RECOMMENDATION,
      title: "Anomali Sensor • Blok A-01",
      body: "Suhu 33.2°C, Lembap 78%, Gas 240 ppm — 1 rekomendasi baru (klik untuk melihat selengkapnya)",
      isRead: false,
      createdAt: new Date(now.getTime() - 30 * 60 * 1000),
    },
  });

  await prisma.unitNotification.upsert({
    where: { id: "seed-notif-02" },
    update: {
      unitId: unitA01.id,
      type: NotificationType.REPORT_UPDATE,
      title: "Update Perbaikan • Blok A-01",
      body: "Laporan Dinding kini berstatus: Diproses — Sudah dijadwalkan teknisi untuk penambalan plamir dan pengecatan ulang.",
      isRead: false,
      createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
    },
    create: {
      id: "seed-notif-02",
      unitId: unitA01.id,
      type: NotificationType.REPORT_UPDATE,
      title: "Update Perbaikan • Blok A-01",
      body: "Laporan Dinding kini berstatus: Diproses — Sudah dijadwalkan teknisi untuk penambalan plamir dan pengecatan ulang.",
      isRead: false,
      createdAt: new Date(now.getTime() - 2 * 60 * 60 * 1000),
    },
  });
  console.log(`✅ 2 Notifikasi awal siap untuk Unit A-01`);

  console.log("✨ Seeding selesai dengan sukses!");
}

main()
  .catch((e) => {
    console.error("❌ Terjadi kesalahan saat seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
