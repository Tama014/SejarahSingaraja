<script lang="ts">
  import { tick } from 'svelte';
  import { animate } from 'motion/mini';
  import { press, spring, stagger } from 'motion';

  type Soal = {
    pertanyaan: string;
    opsi: string[];
    jawaban: number;
    pembahasan: string;
    tautan: string;
    labelTautan: string;
  };
  type Item = Soal & { urutan: number[] };
  type Skor = { skor: number; total: number };

  let { soal, kunci, jumlah }: { soal: Soal[]; kunci: string; jumlah?: number } = $props();

  const KEY = `kuis-buleleng:${kunci}`;
  const total = Math.min(jumlah ?? soal.length, soal.length);

  let fase = $state<'awal' | 'main' | 'selesai'>('awal');
  let daftar = $state<Item[]>([]);
  let indeks = $state(0);
  let pilihan = $state<number | null>(null);
  let terjawab = $state(false);
  let benar = $state(false);
  let skor = $state(0);
  let salah = $state<{ pertanyaan: string; dipilih: string; kunci: string; tautan: string; labelTautan: string }[]>([]);
  let terbaik = $state<Skor | null>(null);
  let rekorBaru = $state(false);
  let pengumuman = $state('');
  let peringatan = $state('');
  let tandaSebelumnya = '';

  let judulSoal = $state<HTMLElement>();
  let tombolLanjut = $state<HTMLElement>();
  let judulHasil = $state<HTMLElement>();
  let formulir = $state<HTMLFormElement>();

  const sekarang = $derived(daftar[indeks]);

  // ---- Gerak (Motion). Pola "variants" stagger dari variant_builder dan "tap" dari animation_generator,
  // ditulis ulang untuk API vanilla karena situs ini tidak memakai React. Semua dilewati bila gerak dikurangi.
  const gerak = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KELUAR = [0.22, 1, 0.36, 1] as const;
  const PEGAS = { type: spring, stiffness: 420, damping: 28 };

  /** Anak-anak elemen masuk bergiliran: opacity 0 → 1, naik 12 px. */
  function masuk(node: HTMLElement, pilih = ':scope > *') {
    if (!gerak()) return;
    animate(
      node.querySelectorAll(pilih),
      { opacity: [0, 1], translate: ['0 12px', '0 0'] },
      { delay: stagger(0.05), duration: 0.5, ease: KELUAR },
    );
  }

  /** Umpan balik tekan bergaya pegas pada tombol dan pilihan jawaban. */
  function tekan(node: HTMLElement) {
    if (!gerak()) return;
    const lepas = press(node, (el) => {
      animate(el, { scale: 0.97 }, PEGAS);
      return () => animate(el, { scale: 1 }, PEGAS);
    });
    return { destroy: lepas };
  }

  function acak<T>(xs: T[]): T[] {
    const a = [...xs];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // localStorage bisa diblokir (mode privat, kebijakan sekolah): kuis tetap jalan, hanya riwayat yang hilang.
  function bacaSimpanan(): { terbaik?: Skor; riwayat: (Skor & { waktu: string })[] } | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? { riwayat: [] };
    } catch {
      return null;
    }
  }

  $effect(() => {
    terbaik = bacaSimpanan()?.terbaik ?? null;
  });

  $effect(() => {
    if (pilihan !== null) peringatan = '';
  });

  async function mulai() {
    let d: Item[];
    let tanda: string;
    // Acak ulang sampai urutan berbeda dari percobaan sebelumnya (F3.4).
    do {
      d = acak(soal)
        .slice(0, total)
        .map((s) => ({ ...s, urutan: acak(s.opsi.map((_, i) => i)) }));
      tanda = d.map((s) => s.pertanyaan + s.urutan.join('')).join('|');
    } while (tanda === tandaSebelumnya);
    tandaSebelumnya = tanda;
    daftar = d;
    indeks = 0;
    pilihan = null;
    terjawab = false;
    skor = 0;
    salah = [];
    rekorBaru = false;
    pengumuman = '';
    peringatan = '';
    fase = 'main';
    await tick();
    judulSoal?.focus();
  }

  async function periksa(e: SubmitEvent) {
    e.preventDefault();
    if (terjawab) return;
    if (pilihan === null) {
      peringatan = 'Pilih salah satu jawaban dulu, lalu periksa.';
      pengumuman = peringatan;
      formulir?.querySelector<HTMLInputElement>('input[type=radio]')?.focus();
      return;
    }
    const s = sekarang;
    terjawab = true;
    benar = s.urutan[pilihan] === s.jawaban;
    if (benar) {
      skor++;
      pengumuman = `Benar. ${s.pembahasan}`;
    } else {
      salah.push({
        pertanyaan: s.pertanyaan,
        dipilih: s.opsi[s.urutan[pilihan]],
        kunci: s.opsi[s.jawaban],
        tautan: s.tautan,
        labelTautan: s.labelTautan,
      });
      pengumuman = `Kurang tepat. Jawaban yang benar: ${s.opsi[s.jawaban]}. ${s.pembahasan}`;
    }
    await tick();
    if (gerak()) {
      const keliru = formulir?.querySelector('.opsi.salah');
      const tepat = formulir?.querySelector('.opsi.benar');
      if (keliru) animate(keliru, { translate: ['0 0', '-6px 0', '6px 0', '-3px 0', '3px 0', '0 0'] }, { duration: 0.42 });
      if (tepat) animate(tepat, { scale: [1, 1.015, 1] }, { duration: 0.45, ease: KELUAR });
    }
    tombolLanjut?.focus();
  }

  async function lanjut() {
    if (indeks < daftar.length - 1) {
      indeks++;
      pilihan = null;
      terjawab = false;
      pengumuman = '';
      await tick();
      judulSoal?.focus();
      return;
    }
    const simpanan = bacaSimpanan();
    if (simpanan) {
      const lama = simpanan.terbaik;
      const baru = !lama || skor / daftar.length > lama.skor / lama.total ? { skor, total: daftar.length } : lama;
      rekorBaru = baru !== lama;
      try {
        const riwayat = [...simpanan.riwayat, { skor, total: daftar.length, waktu: new Date().toISOString() }].slice(-20);
        localStorage.setItem(KEY, JSON.stringify({ terbaik: baru, riwayat }));
        terbaik = baru;
      } catch {
        rekorBaru = false;
      }
    }
    fase = 'selesai';
    pengumuman = `Kuis selesai. Skor ${skor} dari ${daftar.length}.`;
    await tick();
    judulHasil?.focus();
  }
</script>

<div class="kuis">
  <p class="sr-only" role="status" aria-live="polite">{pengumuman}</p>

  {#if fase === 'awal'}
    <div class="kartu awal" use:masuk>
      <p>
        {total} soal pilihan ganda, satu soal per layar. Setelah menjawab, Anda langsung melihat pembahasan dan tautan ke
        bagian artikel yang membahasnya.
      </p>
      {#if terbaik}
        <p class="terbaik">Skor terbaik Anda: <strong>{terbaik.skor} dari {terbaik.total}</strong></p>
      {/if}
      <button class="tombol" type="button" onclick={mulai} use:tekan>Mulai kuis</button>
    </div>
  {:else if fase === 'main'}
    <div class="kemajuan">
      <span>Soal {indeks + 1} dari {daftar.length}</span>
      <progress max={daftar.length} value={indeks + (terjawab ? 1 : 0)} aria-label="Kemajuan kuis"></progress>
    </div>

    {#key indeks}
      <form onsubmit={periksa} bind:this={formulir} use:masuk={'legend, .opsi, .tombol'} novalidate>
        <fieldset aria-describedby={peringatan ? 'peringatan-kuis' : undefined}>
          <legend bind:this={judulSoal} tabindex="-1">{sekarang.pertanyaan}</legend>
          {#each sekarang.urutan as asli, i (asli)}
            <label
              class="opsi"
              class:benar={terjawab && asli === sekarang.jawaban}
              class:salah={terjawab && pilihan === i && asli !== sekarang.jawaban}
              use:tekan
            >
              <input type="radio" name="opsi" value={i} bind:group={pilihan} disabled={terjawab} />
              <span class="teks">{sekarang.opsi[asli]}</span>
              {#if terjawab && asli === sekarang.jawaban}
                <span class="cap">✓ Jawaban benar</span>
              {:else if terjawab && pilihan === i}
                <span class="cap">✗ Pilihan Anda</span>
              {/if}
            </label>
          {/each}
        </fieldset>
        {#if peringatan}
          <p class="peringatan" id="peringatan-kuis">{peringatan}</p>
        {/if}
        {#if !terjawab}
          <button class="tombol" type="submit" use:tekan>Periksa jawaban</button>
        {/if}
      </form>
    {/key}

    {#if terjawab}
      <div class="pembahasan" class:benar use:masuk>
        <p class="vonis">{benar ? 'Benar!' : 'Kurang tepat.'}</p>
        <p>{sekarang.pembahasan}</p>
        <p><a href={sekarang.tautan}>Baca: {sekarang.labelTautan}</a></p>
        <button class="tombol" type="button" bind:this={tombolLanjut} onclick={lanjut} use:tekan>
          {indeks < daftar.length - 1 ? 'Soal berikutnya' : 'Lihat hasil'}
        </button>
      </div>
    {/if}
  {:else}
    <div class="hasil" use:masuk>
      <h2 bind:this={judulHasil} tabindex="-1">Skor Anda: {skor} dari {daftar.length}</h2>
      {#if rekorBaru}
        <p>Ini skor terbaik Anda untuk kuis ini.</p>
      {:else if terbaik}
        <p>Skor terbaik Anda sejauh ini: {terbaik.skor} dari {terbaik.total}.</p>
      {/if}

      {#if salah.length}
        <h3>Soal yang perlu dipelajari lagi</h3>
        <ol class="salah-daftar">
          {#each salah as s}
            <li>
              <p class="tanya">{s.pertanyaan}</p>
              <p>Jawaban Anda: {s.dipilih}<br />Jawaban benar: <strong>{s.kunci}</strong></p>
              <a href={s.tautan}>Baca: {s.labelTautan}</a>
            </li>
          {/each}
        </ol>
      {:else}
        <p>Semua jawaban benar. Kerja bagus!</p>
      {/if}
      <button class="tombol" type="button" onclick={mulai} use:tekan>Ulangi dengan urutan baru</button>
    </div>
  {/if}
</div>

<style>
  .kuis {
    max-width: var(--lebar-baca);
  }
  .awal p {
    color: var(--abu);
  }
  .awal .terbaik {
    color: var(--tinta);
  }
  .kemajuan {
    display: flex;
    align-items: center;
    gap: 1.25rem;
    margin-bottom: 2rem;
    font: 500 var(--fs-label) / 1.4 var(--font-isi);
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--abu);
  }
  progress {
    flex: 1;
    height: 2px;
    border: 0;
    appearance: none;
    background: var(--garis);
    color: var(--tinta);
  }
  progress::-webkit-progress-bar {
    background: var(--garis);
  }
  progress::-webkit-progress-value {
    background: var(--tinta);
    transition: inline-size 0.5s cubic-bezier(0.22, 1, 0.36, 1);
  }
  progress::-moz-progress-bar {
    background: var(--tinta);
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0 0 1.5rem;
  }
  legend {
    font: 600 clamp(1.25rem, 1.1rem + 0.6vw, 1.5rem) / 1.35 var(--font-judul);
    letter-spacing: -0.01em;
    margin-bottom: 1.5rem;
    padding: 0;
  }
  legend:focus {
    outline: none;
  }
  .opsi {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    min-height: 52px;
    padding: 0.8rem 1.1rem;
    margin-bottom: 0.6rem;
    border: 1px solid var(--garis);
    border-radius: var(--radius);
    cursor: pointer;
    transition:
      border-color var(--transisi),
      box-shadow var(--transisi);
  }
  .opsi:hover {
    border-color: var(--tinta);
  }
  .opsi:has(input:focus-visible) {
    outline: 2px solid var(--tinta);
    outline-offset: 3px;
  }
  .opsi:not(.benar, .salah):has(input:checked) {
    border-color: var(--tinta);
    box-shadow: inset 3px 0 0 var(--tinta);
  }
  input[type='radio'] {
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
    accent-color: var(--tinta);
  }
  .teks {
    flex: 1;
  }
  .cap {
    font: 500 var(--fs-kecil) / 1.3 var(--font-isi);
  }
  .opsi.benar {
    border-color: var(--laut);
    box-shadow: inset 3px 0 0 var(--laut);
  }
  .opsi.benar .cap {
    color: var(--laut);
  }
  .opsi.salah {
    border-color: var(--bata);
    box-shadow: inset 3px 0 0 var(--bata);
  }
  .opsi.salah .cap {
    color: var(--bata);
  }
  .peringatan {
    margin: -0.5rem 0 1.25rem;
    font-size: var(--fs-kecil);
    color: var(--bata);
  }
  .pembahasan {
    border-left: 1px solid var(--bata);
    padding: 0.1rem 0 0.1rem 1.5rem;
    margin-top: 2rem;
  }
  .pembahasan.benar {
    border-left-color: var(--laut);
  }
  .vonis {
    font: 600 1.25rem/1.3 var(--font-judul);
    margin-bottom: 0.5rem;
  }
  .hasil h2 {
    margin-top: 0;
  }
  .hasil h2:focus {
    outline: none;
  }
  .salah-daftar {
    padding-left: 1.3rem;
  }
  .salah-daftar li {
    margin-bottom: 1.5rem;
  }
  .salah-daftar p {
    margin-bottom: 0.3rem;
  }
  .tanya {
    font-weight: 500;
  }
</style>
