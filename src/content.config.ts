import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const teks = z.string().trim().min(1);

const sumber = z
  .array(
    z.object({
      judul: teks,
      penulis: z.string().optional(),
      penerbit: z.string().optional(),
      tahun: z.union([z.number(), z.string()]).optional(),
      url: z.url().optional(),
      catatan: z.string().optional(),
    }),
  )
  .min(1, 'Setiap artikel wajib mencantumkan minimal satu sumber.');

// Kotak batas kasar Kabupaten Buleleng: menangkap lintang/bujur yang tertukar atau salah ketik.
const BATAS = { lintang: [-8.4, -7.95], bujur: [114.4, 115.5] } as const;
const koordinat = z
  .tuple([z.number(), z.number()])
  .refine(
    ([lat, lon]) =>
      lat >= BATAS.lintang[0] && lat <= BATAS.lintang[1] && lon >= BATAS.bujur[0] && lon <= BATAS.bujur[1],
    'Koordinat [lintang, bujur] berada di luar Kabupaten Buleleng. Periksa apakah urutannya tertukar.',
  );

const foto = (image: any) =>
  z.object({
    berkas: image(),
    alt: teks,
    tahun: z.union([z.number(), teks]),
    sumber: teks,
    lisensi: teks,
    urlSumber: z.url().optional(),
  });

const periode = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/periode' }),
  schema: z.object({
    judul: teks,
    urutan: z.number().int().min(1),
    labelTahun: teks,
    ringkas: teks.max(160, 'Ringkasan garis waktu maksimal 160 karakter.'),
    intisari: teks,
    sumber,
  }),
});

const tokoh = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/tokoh' }),
  schema: ({ image }) =>
    z.object({
      nama: teks,
      peran: teks,
      masaAktif: teks,
      intisari: teks,
      periodeTerkait: z.array(teks).min(1),
      foto: foto(image).optional(),
      sumber,
    }),
});

const situs = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/situs' }),
  // Foto boleh sepasang (dulu + sekarang) atau salah satu saja.
  schema: ({ image }) =>
    z
      .object({
        nama: teks,
        ringkas: teks.max(200),
        koordinat,
        koordinatPerkiraan: z.boolean().default(false),
        kecamatan: teks,
        periodeTerkait: z.array(teks).min(1),
        masihAda: z.boolean(),
        fotoDulu: foto(image).optional(),
        fotoSekarang: foto(image).optional(),
        sudutSebanding: z.boolean().default(true),
        sumber,
      }),
});

const kuis = defineCollection({
  loader: glob({ pattern: '*.yaml', base: './src/content/kuis' }),
  schema: z.object({
    periode: teks,
    soal: z
      .array(
        z
          .object({
            pertanyaan: teks,
            opsi: z.array(teks).length(4, 'Setiap soal wajib punya tepat empat opsi.'),
            jawaban: z.number().int(),
            pembahasan: teks,
            rujukanPeriode: teks,
            bagian: z.string().optional(),
          })
          .refine((s) => s.jawaban >= 0 && s.jawaban < s.opsi.length, 'Indeks jawaban tidak valid untuk daftar opsi.'),
      )
      .min(5, 'Minimal 5 soal per periode.'),
  }),
});

export const collections = { periode, tokoh, situs, kuis };
