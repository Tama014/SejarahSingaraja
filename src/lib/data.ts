import { getCollection, render, type CollectionEntry } from 'astro:content';

export type Periode = CollectionEntry<'periode'>;
export type Tokoh = CollectionEntry<'tokoh'>;
export type Situs = CollectionEntry<'situs'>;
export type Kuis = CollectionEntry<'kuis'>;

let cache: ReturnType<typeof muatDanPeriksa> | undefined;

/** Memuat semua koleksi sekali per build dan menggagalkan build bila ada tautan antar-konten yang putus. */
export function data() {
  return (cache ??= muatDanPeriksa());
}

async function muatDanPeriksa() {
  const [periode, tokoh, situs, kuis] = await Promise.all([
    getCollection('periode'),
    getCollection('tokoh'),
    getCollection('situs'),
    getCollection('kuis'),
  ]);
  periode.sort((a, b) => a.data.urutan - b.data.urutan);
  tokoh.sort((a, b) => a.data.nama.localeCompare(b.data.nama, 'id'));
  situs.sort((a, b) => a.data.nama.localeCompare(b.data.nama, 'id'));

  const salah: string[] = [];
  const idPeriode = new Set(periode.map((p) => p.id));
  const cek = (asal: string, slug: string) => {
    if (!idPeriode.has(slug)) salah.push(`${asal}: periode "${slug}" tidak ada di src/content/periode/`);
  };

  // Anchor judul tiap artikel periode, untuk memeriksa tautan pembahasan kuis.
  const judulBagian = new Map<string, Set<string>>();
  for (const p of periode) {
    const { headings } = await render(p);
    judulBagian.set(p.id, new Set(headings.map((h) => h.slug)));
  }

  tokoh.forEach((t) => t.data.periodeTerkait.forEach((s) => cek(`tokoh/${t.id}`, s)));
  situs.forEach((s) => s.data.periodeTerkait.forEach((p) => cek(`situs/${s.id}`, p)));
  for (const k of kuis) {
    cek(`kuis/${k.id}`, k.data.periode);
    k.data.soal.forEach((soal, i) => {
      cek(`kuis/${k.id} soal ${i + 1}`, soal.rujukanPeriode);
      if (soal.bagian && !judulBagian.get(soal.rujukanPeriode)?.has(soal.bagian)) {
        salah.push(`kuis/${k.id} soal ${i + 1}: bagian "#${soal.bagian}" tidak ada di periode "${soal.rujukanPeriode}"`);
      }
    });
  }
  const kuisPer = new Set(kuis.map((k) => k.data.periode));
  periode.filter((p) => !kuisPer.has(p.id)).forEach((p) => salah.push(`periode/${p.id}: belum punya bank soal kuis`));

  if (salah.length) throw new Error(`Validasi konten gagal:\n- ${salah.join('\n- ')}`);

  const dari = <T extends { data: { periodeTerkait: string[] } }>(xs: T[], slug: string) =>
    xs.filter((x) => x.data.periodeTerkait.includes(slug));

  return {
    periode,
    tokoh,
    situs,
    kuis,
    periodeById: new Map(periode.map((p) => [p.id, p])),
    tokohDi: (slug: string) => dari(tokoh, slug),
    situsDi: (slug: string) => dari(situs, slug),
    kuisDi: (slug: string) => kuis.find((k) => k.data.periode === slug)!,
  };
}
