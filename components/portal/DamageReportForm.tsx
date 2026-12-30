"use client";

import React, { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  DAMAGE_CATEGORIES,
  DAMAGE_CATEGORY_LIST,
  DamageCategoryMeta,
} from "@/lib/constants";
import { DamageCategory } from "@/generated/prisma/enums";
import {
  BrickWall,
  Grid,
  DoorClosed,
  PanelTop,
  AppWindow,
  Droplets,
  Camera,
  X,
  Loader2,
  Check,
  AlertCircle,
  HelpCircle,
  PlusCircle,
  Plus,
} from "lucide-react";

// Icon mapping dictionary
const CATEGORY_ICONS: Record<
  DamageCategory,
  React.ComponentType<{ className?: string }>
> = {
  DINDING: BrickWall,
  LANTAI: Grid,
  PINTU: DoorClosed,
  PLAFON: PanelTop,
  JENDELA: AppWindow,
  SANITASI: Droplets,
  LAINNYA: PlusCircle,
};

const formSchema = z
  .object({
    category: z.nativeEnum(DamageCategory, {
      message: "Silakan pilih salah satu kategori kerusakan",
    }),
    customCategory: z.string().trim().max(80, "Maksimal 80 karakter").optional(),
    subIssues: z
      .array(z.string())
      .min(1, "Pilih atau tambahkan minimal satu gejala kerusakan yang dialami"),
    description: z.string().optional(),
    reporterWa: z
      .string()
      .trim()
      .min(1, "Nomor WhatsApp wajib diisi")
      .regex(/^[0-9+-\s]{8,20}$/, "Format nomor WhatsApp tidak valid"),
  })
  .superRefine((data, ctx) => {
    if (
      data.category === DamageCategory.LAINNYA &&
      (!data.customCategory || data.customCategory.trim().length < 2)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customCategory"],
        message: "Tuliskan area/jenis kerusakan sendiri (minimal 2 karakter)",
      });
    }
  });

type FormInput = z.infer<typeof formSchema>;

interface DamageReportFormProps {
  qrToken: string;
  warrantyIsActive: boolean;
  onSuccess: () => void;
}

/**
 * Mengompresi file gambar di sisi klien menggunakan HTML5 Canvas
 * Resize lebar maksimal 800px dan kualitas JPEG 0.75
 */
async function compressImage(
  file: File,
  maxWidth = 800,
  quality = 0.75
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Gagal menginisialisasi canvas context"));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error("Gagal mengompresi gambar"));
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

export default function DamageReportForm({
  qrToken,
  warrantyIsActive,
  onSuccess,
}: DamageReportFormProps) {
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [customSymptomInput, setCustomSymptomInput] = useState("");
  const [customSymptoms, setCustomSymptoms] = useState<string[]>([]);

  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FormInput>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      category: undefined,
      customCategory: "",
      subIssues: [],
      description: "",
      reporterWa: "",
    },
  });

  const selectedCategory = useWatch({ control, name: "category" });
  const selectedSubIssues = useWatch({ control, name: "subIssues" }) || [];

  const handleCategorySelect = (category: DamageCategory) => {
    setValue("category", category, { shouldValidate: true });
    if (category !== DamageCategory.LAINNYA) {
      setValue("customCategory", "", { shouldValidate: false });
    }
    // Reset subIssues & custom symptoms saat berpindah kategori
    setCustomSymptoms([]);
    setCustomSymptomInput("");
    setValue("subIssues", [], { shouldValidate: true });
  };

  const handleToggleChip = (chip: string) => {
    const current = selectedSubIssues;
    const exists = current.includes(chip);
    const updated = exists
      ? current.filter((c) => c !== chip)
      : [...current, chip];
    setValue("subIssues", updated, { shouldValidate: true });
  };

  const handleAddCustomSymptom = () => {
    const trimmed = customSymptomInput.trim();
    if (!trimmed) return;

    const alreadyInSelected = selectedSubIssues.some(
      (s) => s.toLowerCase() === trimmed.toLowerCase()
    );
    const alreadyInCustom = customSymptoms.some(
      (s) => s.toLowerCase() === trimmed.toLowerCase()
    );

    if (!alreadyInCustom) {
      setCustomSymptoms((prev) => [...prev, trimmed]);
    }
    if (!alreadyInSelected) {
      setValue("subIssues", [...selectedSubIssues, trimmed], {
        shouldValidate: true,
      });
    }
    setCustomSymptomInput("");
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsCompressing(true);
      setSelectedPhoto(file);

      // Buat URL pratinjau langsung
      const previewUrl = URL.createObjectURL(file);
      setPhotoPreview(previewUrl);

      // Kompres gambar
      const compressed = await compressImage(file, 800, 0.75);
      setCompressedBlob(compressed);
    } catch (err) {
      console.error("Gagal mengompres foto:", err);
      setSubmitError("Gagal memproses foto. Silakan coba pilih foto lain.");
    } finally {
      setIsCompressing(false);
    }
  };

  const handleRemovePhoto = () => {
    setSelectedPhoto(null);
    setCompressedBlob(null);
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
      setPhotoPreview(null);
    }
    setFileInputKey((prev) => prev + 1);
  };

  const onSubmit = async (data: FormInput) => {
    setSubmitError(null);

    try {
      const formData = new FormData();
      formData.append("qrToken", qrToken);
      formData.append("category", data.category);
      if (data.category === DamageCategory.LAINNYA && data.customCategory) {
        formData.append("customCategory", data.customCategory.trim());
      }
      formData.append("subIssues", data.subIssues.join(", "));
      if (data.description) formData.append("description", data.description);
      if (data.reporterWa) formData.append("reporterWa", data.reporterWa);

      if (compressedBlob) {
        formData.append("photo", compressedBlob, "foto-kerusakan.jpg");
      } else if (selectedPhoto) {
        formData.append("photo", selectedPhoto);
      }

      const res = await fetch("/api/reports", {
        method: "POST",
        body: formData,
      });

      const resJson = await res.json();

      if (!res.ok) {
        throw new Error(resJson.error || "Gagal mengirimkan laporan kerusakan");
      }

      // Bersihkan foto preview
      handleRemovePhoto();

      // Panggil callback sukses agar halaman beralih ke Tab Riwayat & refresh
      onSuccess();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kendala jaringan";
      setSubmitError(msg);
    }
  };

  const activeCategoryMeta: DamageCategoryMeta | undefined = selectedCategory
    ? DAMAGE_CATEGORIES[selectedCategory]
    : undefined;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6">
      <div className="mb-5 pb-3.5 border-b border-slate-100">
        <h2 className="text-lg font-bold text-slate-900">
          Form Laporan Kerusakan
        </h2>
        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
          Pilih bagian rumah yang bermasalah dan tandai kerusakan yang terjadi
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-800 text-sm leading-relaxed"
        >
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* 1. Kategori Kerusakan */}
        <div>
          <label className="block text-base font-bold text-slate-900 mb-2.5">
            1. Bagian Rumah yang Rusak <span className="text-red-500">*</span>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {DAMAGE_CATEGORY_LIST.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.key];
              const isSelected = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleCategorySelect(cat.key)}
                  className={`min-h-13 flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      isSelected
                        ? "bg-slate-800 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-semibold leading-snug">
                    {cat.label}
                  </span>
                </button>
              );
            })}
          </div>
          {errors.category && (
            <p className="mt-1.5 text-sm text-red-600">
              {errors.category.message}
            </p>
          )}

          {/* Input Area / Jenis Kerusakan Sendiri saat memilih "Lainnya" */}
          {selectedCategory === DamageCategory.LAINNYA && (
            <div className="mt-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <label
                htmlFor="customCategory"
                className="block text-sm font-semibold text-slate-800 mb-2"
              >
                Tulis Bagian Rumah yang Rusak{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                id="customCategory"
                type="text"
                placeholder="Contoh: Atap genteng, Stopkontak, Kanopi"
                {...register("customCategory")}
                className={`w-full px-3.5 py-2.5 min-h-11 text-base bg-white border rounded-xl outline-none transition-colors placeholder:text-slate-400 text-slate-900 ${
                  errors.customCategory
                    ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                    : "border-slate-300 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15"
                }`}
              />
              {errors.customCategory && (
                <p className="mt-1.5 text-sm text-red-600">
                  {errors.customCategory.message}
                </p>
              )}
            </div>
          )}
        </div>

        {/* 2. Gejala Cepat (Quick Chips Multi-Select + Tambah Gejala Sendiri) */}
        {activeCategoryMeta && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl transition-all space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <span>Pilih Jenis Kerusakan</span>
                <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-slate-500">
                Bisa pilih lebih dari satu
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {[...activeCategoryMeta.quickChips, ...customSymptoms].map(
                (chip) => {
                  const isChecked = selectedSubIssues.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => handleToggleChip(chip)}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-sm font-medium transition-all cursor-pointer border ${
                        isChecked
                          ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs"
                          : "bg-white text-slate-800 border-slate-300 hover:border-slate-400 hover:bg-slate-100"
                      }`}
                    >
                      {isChecked && <Check className="w-4 h-4 text-white" aria-hidden="true" />}
                      <span>{chip}</span>
                    </button>
                  );
                }
              )}
            </div>

            {/* Tambah Gejala Sendiri */}
            <div className="pt-3 border-t border-slate-200/80">
              <label
                htmlFor="custom-symptom-input"
                className="block text-sm font-medium text-slate-700 mb-2"
              >
                Tidak ada di pilihan? Tulis sendiri:
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-symptom-input"
                  type="text"
                  value={customSymptomInput}
                  onChange={(e) => setCustomSymptomInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomSymptom();
                    }
                  }}
                  placeholder="Misal: Kabel terkelupas..."
                  className="flex-1 px-3.5 py-2.5 min-h-11 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 placeholder:text-slate-400 text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSymptom}
                  disabled={!customSymptomInput.trim()}
                  className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 rounded-xl transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>

            {errors.subIssues && (
              <p className="text-sm text-red-600">{errors.subIssues.message}</p>
            )}
          </div>
        )}

        {/* 3. Deskripsi Tambahan (Opsional) */}
        <div>
          <label
            htmlFor="description"
            className="block text-base font-bold text-slate-900 mb-2"
          >
            2. Keterangan Tambahan (Opsional)
          </label>
          <textarea
            id="description"
            rows={3}
            placeholder="Contoh: Air menetes saat hujan deras di kamar belakang..."
            {...register("description")}
            className="w-full p-3.5 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 transition-colors placeholder:text-slate-400 text-slate-900 resize-none"
          />
        </div>

        {/* 4. Unggah Foto Bukti */}
        <div>
          <label className="block text-base font-bold text-slate-900 mb-2">
            3. Foto Kerusakan (Opsional)
          </label>

          {!photoPreview ? (
            <div>
              <input
                key={fileInputKey}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
                id="photo-upload"
              />
              <label
                htmlFor="photo-upload"
                className="flex flex-col items-center justify-center gap-2.5 p-5 border-2 border-dashed border-slate-300 rounded-2xl hover:border-slate-400 hover:bg-slate-50 transition-colors cursor-pointer text-slate-600"
              >
                <div className="w-11 h-11 rounded-full bg-slate-100 flex items-center justify-center text-slate-700">
                  <Camera className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="text-center">
                  <p className="text-base font-semibold text-slate-800">
                    Ambil Foto Kamera / Pilih Galeri
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Foto otomatis dikecilkan agar cepat terkirim
                  </p>
                </div>
              </label>
            </div>
          ) : (
            <div className="relative border border-slate-200 rounded-xl overflow-hidden bg-slate-100 p-3 flex items-center gap-3">
              <div className="relative w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-black">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreview}
                  alt="Pratinjau foto kerusakan"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-800 truncate">
                  {selectedPhoto?.name || "foto-kerusakan.jpg"}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isCompressing
                    ? "Memproses foto..."
                    : `Siap dikirim (${
                        compressedBlob
                          ? (compressedBlob.size / 1024).toFixed(0)
                          : 0
                      } KB)`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRemovePhoto}
                aria-label="Hapus foto"
                className="min-w-11 min-h-11 p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {/* 5. Nomor WhatsApp */}
        <div>
          <label
            htmlFor="reporterWa"
            className="block text-base font-bold text-slate-900 mb-2"
          >
            4. Nomor WhatsApp Anda <span className="text-red-500">*</span>
          </label>
          <input
            id="reporterWa"
            type="tel"
            autoComplete="tel"
            placeholder="Contoh: 081234567890"
            {...register("reporterWa")}
            className={`w-full px-3.5 py-2.5 min-h-11 text-base bg-white border rounded-xl outline-none transition-colors placeholder:text-slate-400 text-slate-900 ${
              errors.reporterWa
                ? "border-red-400 focus:border-red-500 focus:ring-2 focus:ring-red-500/20"
                : "border-slate-300 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15"
            }`}
          />
          {errors.reporterWa ? (
            <p className="mt-1.5 text-sm text-red-600">
              {errors.reporterWa.message}
            </p>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">
              Dipakai teknisi untuk menghubungi jadwal kunjungan perbaikan.
            </p>
          )}
        </div>

        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || isCompressing}
            className={`w-full min-h-13 py-3.5 px-5 rounded-xl text-base font-bold text-white transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer ${
              warrantyIsActive
                ? "bg-slate-900 hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-400"
                : "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:bg-blue-400"
            }`}
          >
            {isSubmitting || isCompressing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-white" aria-hidden="true" />
                <span>
                  {isCompressing
                    ? "Memproses Foto..."
                    : "Mengirim Laporan..."}
                </span>
              </>
            ) : warrantyIsActive ? (
              <span>Kirim Laporan Kerusakan</span>
            ) : (
              <span>Kirim Permintaan Perbaikan</span>
            )}
          </button>

          {!warrantyIsActive && (
            <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-start gap-2.5 text-slate-600 text-sm leading-relaxed">
              <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
              <span>
                Masa garansi rumah sudah berakhir. Permintaan perbaikan akan
                diproses melalui layanan perawatan berbayar dari pengelola.
              </span>
            </div>
          )}
        </div>
      </form>
    </div>
  );
}
