"use client";

import React, { useId, useState } from "react";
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

function StepHeading({
  number,
  title,
  htmlFor,
  isDone = false,
  isOptional = false,
}: {
  number: number;
  title: string;
  htmlFor?: string;
  isDone?: boolean;
  isOptional?: boolean;
}) {
  const content = (
    <>
      <span
        className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-sm font-medium ${
          isDone ? "bg-emerald-700 text-white" : "bg-slate-200 text-slate-700"
        }`}
      >
        {isDone ? (
          <>
            <Check className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">Langkah {number} terisi:</span>
          </>
        ) : (
          number
        )}
      </span>
      <span>
        {title}
        {isOptional && (
          <span className="ml-1.5 text-sm font-normal text-slate-500">
            opsional
          </span>
        )}
      </span>
    </>
  );
  const className =
    "flex items-center gap-3 mb-4 text-lg font-medium text-slate-900";

  return htmlFor ? (
    <label htmlFor={htmlFor} className={className}>
      {content}
    </label>
  ) : (
    <h3 className={className}>{content}</h3>
  );
}

const STEP_CLASS =
  "py-6 border-t border-slate-200 first:pt-0 first:border-t-0";

export default function DamageReportForm({
  qrToken,
  warrantyIsActive,
  onSuccess,
}: DamageReportFormProps) {
  // Form ini bisa dirender dua kali (mobile & desktop), jadi id harus unik
  const formId = useId();
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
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
    formState: { errors, isSubmitting, isSubmitted },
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
  const customCategory = useWatch({ control, name: "customCategory" });
  const selectedSubIssues = useWatch({ control, name: "subIssues" }) || [];

  const handleCategorySelect = (category: DamageCategory) => {
    setValue("category", category, { shouldValidate: true });
    if (category !== DamageCategory.LAINNYA) {
      setValue("customCategory", "", { shouldValidate: false });
    }
    // Reset subIssues & custom symptoms saat berpindah kategori
    setCustomSymptoms([]);
    setCustomSymptomInput("");
    // Jangan tampilkan pesan salah sebelum penghuni sempat memilih
    setValue("subIssues", [], { shouldValidate: isSubmitted });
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
      setPhotoError(null);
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
    setPhotoError(null);

    if (!compressedBlob && !selectedPhoto) {
      setPhotoError("Foto bukti kerusakan wajib dilampirkan");
      setSubmitError(
        "Lampirkan foto bukti kerusakan terlebih dahulu sebelum mengirim laporan."
      );
      return;
    }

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

  const isCategoryDone =
    Boolean(selectedCategory) &&
    (selectedCategory !== DamageCategory.LAINNYA ||
      (customCategory?.trim().length ?? 0) >= 2);

  return (
    <div>
      <h2 className="lg:hidden mb-4 text-xl font-medium text-slate-900">
        Lapor kerusakan
      </h2>

      {submitError && (
        <div
          role="alert"
          className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-800 text-sm leading-relaxed"
        >
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6"
      >
        {/* 1. Kategori Kerusakan */}
        <div className={STEP_CLASS}>
          <StepHeading
            number={1}
            title="Bagian rumah yang rusak"
            isDone={isCategoryDone}
          />
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {DAMAGE_CATEGORY_LIST.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.key];
              const isSelected = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => handleCategorySelect(cat.key)}
                  aria-pressed={isSelected}
                  className={`last:col-span-full min-h-14 flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800"
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="text-base leading-snug">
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
            <div className="mt-4">
              <label
                htmlFor={`${formId}-custom-category`}
                className="block text-sm font-medium text-slate-800 mb-2"
              >
                Bagian rumah yang rusak{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                id={`${formId}-custom-category`}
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
        <div className={STEP_CLASS}>
          <StepHeading
            number={2}
            title="Jenis kerusakan"
            isDone={selectedSubIssues.length > 0}
          />
          {!activeCategoryMeta ? (
            <p className="text-sm text-slate-500">Pilih bagian rumah dulu</p>
          ) : (
            <div className="space-y-3.5">
              <p className="text-sm text-slate-500">Bisa pilih lebih dari satu</p>

              <div className="flex flex-wrap gap-2">
                {[...activeCategoryMeta.quickChips, ...customSymptoms].map(
                  (chip) => {
                    const isChecked = selectedSubIssues.includes(chip);
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => handleToggleChip(chip)}
                        aria-pressed={isChecked}
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-base transition-colors cursor-pointer border ${
                          isChecked
                            ? "bg-emerald-700 text-white border-emerald-700"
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
              <div className="pt-2">
                <label
                  htmlFor={`${formId}-custom-symptom`}
                  className="block text-base text-slate-700 mb-2"
                >
                  Tidak ada di pilihan? Tulis sendiri
                </label>
                <div className="flex gap-2">
                  <input
                    id={`${formId}-custom-symptom`}
                    type="text"
                    value={customSymptomInput}
                    onChange={(e) => setCustomSymptomInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomSymptom();
                      }
                    }}
                    placeholder="Misal: kabel terkelupas"
                    className="flex-1 min-w-0 px-3.5 py-2.5 min-h-11 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 placeholder:text-slate-400 text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomSymptom}
                    disabled={!customSymptomInput.trim()}
                    className="min-h-11 inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-500 rounded-xl transition-colors cursor-pointer shrink-0"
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
        </div>

        {/* 3. Deskripsi Tambahan (Opsional) */}
        <div className={STEP_CLASS}>
          <StepHeading
            number={3}
            title="Keterangan tambahan"
            htmlFor={`${formId}-description`}
            isOptional
          />
          <textarea
            id={`${formId}-description`}
            rows={3}
            placeholder="Contoh: Air menetes saat hujan deras di kamar belakang"
            {...register("description")}
            className="w-full p-3.5 text-base bg-white border border-slate-300 rounded-xl outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 transition-colors placeholder:text-slate-400 text-slate-900 resize-none"
          />
        </div>

        {/* 4. Unggah Foto Bukti (Wajib) */}
        <div className={STEP_CLASS}>
          <StepHeading number={4} title="Foto kerusakan" />

          {!photoPreview ? (
            <div>
              <input
                key={fileInputKey}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
                id={`${formId}-photo`}
              />
              <label
                htmlFor={`${formId}-photo`}
                className={`flex flex-col items-center justify-center gap-2 p-6 border border-dashed rounded-xl hover:bg-slate-50 transition-colors cursor-pointer text-slate-600 ${
                  photoError
                    ? "border-red-400 bg-red-50/40"
                    : "border-slate-400 hover:border-slate-500"
                }`}
              >
                <Camera className="w-6 h-6" aria-hidden="true" />
                <div className="text-center">
                  <p className="text-base font-medium text-slate-800">
                    Tambah foto kerusakan (wajib)
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Dari kamera atau galeri HP (JPG, PNG, WEBP)
                  </p>
                </div>
              </label>
              {photoError && (
                <p className="mt-2 text-xs text-red-600 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{photoError}</span>
                </p>
              )}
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
                <p className="text-sm font-medium text-slate-800 truncate">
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
        <div className={STEP_CLASS}>
          <StepHeading
            number={5}
            title="Nomor WhatsApp Anda"
            htmlFor={`${formId}-wa`}
          />
          <input
            id={`${formId}-wa`}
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
              Teknisi akan menghubungi nomor ini untuk jadwal perbaikan
            </p>
          )}
        </div>

        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting || isCompressing}
            className="w-full min-h-13 py-3.5 px-5 rounded-xl text-base font-medium text-white transition-colors flex items-center justify-center gap-2 cursor-pointer bg-slate-900 hover:bg-slate-800 active:bg-slate-950 disabled:bg-slate-400"
          >
            {isSubmitting || isCompressing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin text-white" aria-hidden="true" />
                <span>
                  {isCompressing
                    ? "Memproses foto..."
                    : "Mengirim laporan..."}
                </span>
              </>
            ) : warrantyIsActive ? (
              <span>Kirim laporan</span>
            ) : (
              <span>Kirim permintaan perbaikan</span>
            )}
          </button>

          {!warrantyIsActive && (
            <div className="mt-4 flex items-start gap-3 text-slate-600 text-sm leading-relaxed">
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
