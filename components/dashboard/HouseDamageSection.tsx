import React from "react";

interface CategoryCount {
  key: string;
  name: string;
  count: number;
}

// Letak label tiap bagian rumah, dalam persen terhadap gambar
const LABEL_POSITION: Record<string, { left: string; top: string }> = {
  PLAFON: { left: "50%", top: "40%" },
  DINDING: { left: "18%", top: "60%" },
  JENDELA: { left: "35%", top: "51%" },
  PINTU: { left: "52%", top: "69%" },
  SANITASI: { left: "75%", top: "58%" },
  LANTAI: { left: "36%", top: "86%" },
};

/**
 * Potongan rumah (seperti gambar arsitek) yang menunjukkan bagian mana yang
 * paling sering dilaporkan rusak. Daftar lengkapnya tetap terbaca oleh pembaca layar.
 */
export default function HouseDamageSection({ data }: { data: CategoryCount[] }) {
  const ranked = [...data].sort((a, b) => b.count - a.count);
  const highest = ranked[0]?.count ?? 0;
  const countOf = (key: string) =>
    data.find((item) => item.key === key)?.count ?? 0;
  const isHighest = (key: string) => highest > 0 && countOf(key) === highest;

  const otherCount = countOf("LAINNYA");

  // Bagian terbanyak disorot; sisanya tetap abu-abu
  const part = (key: string) =>
    isHighest(key)
      ? "fill-amber-600 stroke-amber-700"
      : "fill-slate-200 stroke-slate-400";
  const line = (key: string) =>
    isHighest(key) ? "stroke-amber-600" : "stroke-slate-400";

  return (
    <div>
      <div className="relative w-full max-w-2xl mx-auto">
        <svg
          viewBox="0 0 640 400"
          className="w-full h-auto"
          role="img"
          aria-label="Potongan rumah dengan jumlah laporan kerusakan di tiap bagian"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <defs>
            <pattern id="house-soil" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="12" className="stroke-slate-300" strokeWidth="1.5" />
            </pattern>
            <pattern id="house-brick" width="18" height="16" patternUnits="userSpaceOnUse" y="172">
              <path d="M0 0H18M0 8H18M9 0V8M0 8V16" className="stroke-white" strokeWidth="1.5" fill="none" />
            </pattern>
            <pattern id="house-tile" width="28" height="12" patternUnits="userSpaceOnUse" x="110" y="334">
              <path d="M0 0V12" className="stroke-white" strokeWidth="1.5" />
            </pattern>
          </defs>

          {/* Tanah dan pondasi */}
          <rect x="0" y="350" width="640" height="50" fill="url(#house-soil)" />
          <path d="M0 350H640" className="stroke-slate-400" />
          <path d="M104 346H134V372H142V384H96V372H104ZM506 346H536V372H544V384H498V372H506Z" className="fill-slate-300 stroke-slate-400" />

          {/* Pohon di halaman */}
          <path d="M42 350V268" className="stroke-slate-400" />
          <circle cx="42" cy="250" r="26" className="fill-slate-100 stroke-slate-400" />
          <path d="M42 300L56 282M42 288L30 272" className="stroke-slate-400" />

          {/* Ruang dalam */}
          <rect x="128" y="176" width="384" height="158" className="fill-slate-50" />

          {/* Atap: genteng dan rangka kayu */}
          <path d="M110 164L320 66L530 164M320 66V164M215 115L262 164M425 115L378 164M262 164L320 98M378 164L320 98" fill="none" className="stroke-slate-300" />
          <path d="M70 172L320 50L570 172L562 186L320 68L78 186Z" className="fill-slate-300 stroke-slate-400" />
          <path d="M98 158L106 172M126 145L134 159M154 131L162 145M182 117L190 132M210 104L218 118M238 90L246 104M266 76L274 90M294 63L302 77M542 158L534 172M514 145L506 159M486 131L478 145M458 117L450 132M430 104L422 118M402 90L394 104M374 76L366 90M346 63L338 77" className="stroke-slate-400" />

          {/* Plafon */}
          <path d="M170 142V166M246 106V166M394 106V166M470 142V166" className="stroke-slate-300" strokeDasharray="3 4" />
          <rect x="128" y="166" width="384" height="10" className={part("PLAFON")} />

          {/* Dinding luar dan sekat */}
          <rect x="110" y="166" width="18" height="168" className={part("DINDING")} />
          <rect x="110" y="166" width="18" height="168" fill="url(#house-brick)" />
          <rect x="512" y="166" width="18" height="168" className={part("DINDING")} />
          <rect x="512" y="166" width="18" height="168" fill="url(#house-brick)" />
          <rect x="386" y="176" width="10" height="158" className={part("DINDING")} />

          {/* Jendela */}
          <rect x="184" y="222" width="80" height="64" className={part("JENDELA")} />
          <path d="M190 228H221V251H190ZM227 228H258V251H227ZM190 257H221V280H190ZM227 257H258V280H227Z" className="fill-white stroke-slate-400" strokeWidth="1" />
          <path d="M178 288H270" className={line("JENDELA")} strokeWidth="3" />

          {/* Pintu */}
          <rect x="304" y="218" width="56" height="116" className={part("PINTU")} />
          <path d="M312 226H352V266H312ZM312 280H352V326H312Z" fill="none" className="stroke-white" />
          <circle cx="350" cy="273" r="2.5" className="fill-white" />

          {/* Kit sensor di dinding */}
          <rect x="282" y="200" width="14" height="10" rx="2" className="fill-white stroke-slate-400" />
          <circle cx="289" cy="205" r="2" className="fill-emerald-600" />

          {/* Kamar mandi: kloset, wastafel, dan pipa */}
          <path d="M496 184V210M496 210H484M480 214L478 222M485 214L485 222M490 214L492 222" className={line("SANITASI")} strokeWidth="2" />
          <path d="M412 270H440L434 284H418ZM426 284V366" className={part("SANITASI")} strokeWidth="2" />
          <path d="M418 270V262H424" fill="none" className={line("SANITASI")} strokeWidth="2" />
          <path d="M488 276H502V306H488ZM462 304H490V312Q488 322 478 322H484V334H466V320Q460 314 462 304Z" className={part("SANITASI")} />
          <path d="M475 334V366H426M475 366H590" fill="none" className={line("SANITASI")} strokeWidth="4" />

          {/* Lantai keramik */}
          <rect x="110" y="334" width="420" height="12" className={part("LANTAI")} />
          <rect x="110" y="334" width="420" height="12" fill="url(#house-tile)" />
        </svg>

        {data
          .filter((item) => LABEL_POSITION[item.key])
          .map((item) => (
            <span
              key={item.key}
              style={LABEL_POSITION[item.key]}
              aria-hidden="true"
              className={`absolute -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1 h-7 px-2 rounded-md border bg-white text-xs whitespace-nowrap ${
                isHighest(item.key)
                  ? "border-amber-600 text-slate-900 font-medium"
                  : "border-slate-300 text-slate-600"
              }`}
            >
              <span className="hidden sm:inline">{item.name}</span>
              <span className="font-mono tabular-nums">{item.count}</span>
            </span>
          ))}
      </div>

      {/* Di HP nama bagian pindah ke daftar supaya label tidak berdesakan */}
      <ol className="mt-6 space-y-3 text-ui sm:sr-only">
        {ranked.map((item) => (
          <li key={item.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className={isHighest(item.key) ? "text-slate-900 font-medium" : "text-slate-600"}>
                {item.name}
              </span>
              <span className="font-mono tabular-nums text-slate-900">
                {item.count}
              </span>
            </div>
            <div className="mt-1 h-1 rounded-full bg-slate-100">
              <div
                className={`h-1 rounded-full ${
                  isHighest(item.key) ? "bg-amber-600" : "bg-slate-300"
                }`}
                style={{ width: `${highest ? (item.count / highest) * 100 : 0}%` }}
              />
            </div>
          </li>
        ))}
      </ol>

      {otherCount > 0 && (
        <p className="hidden sm:block mt-4 text-ui text-slate-500" aria-hidden="true">
          Di luar bagian ini: {otherCount} laporan lainnya
        </p>
      )}
    </div>
  );
}
