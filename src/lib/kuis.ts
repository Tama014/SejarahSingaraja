import type { Kuis, Periode } from './data';

/** Menyiapkan soal untuk island kuis: menambahkan tautan ke bagian artikel yang membahasnya. */
export function siapkanSoal(kuis: Kuis[], periodeById: Map<string, Periode>) {
  return kuis.flatMap((k) =>
    k.data.soal.map((s) => ({
      pertanyaan: s.pertanyaan,
      opsi: s.opsi,
      jawaban: s.jawaban,
      pembahasan: s.pembahasan,
      tautan: `/periode/${s.rujukanPeriode}${s.bagian ? `#${s.bagian}` : ''}`,
      labelTautan: periodeById.get(s.rujukanPeriode)!.data.judul,
    })),
  );
}
