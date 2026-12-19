import {
  Chapter,
  ConsolidatedTafsirSection,
  TafsirEdition,
  TafsirEntry,
  Verse,
} from '../types';
import { parseTafsirContent, stripHtmlToPlainText } from '../utils/tafsirParser';

const QURAN_API_BASE = 'https://api.quran.com/api/v4';
const ALQURAN_FALLBACK_BASE = 'https://api.alquran.cloud/v1';
const TAFSIR_CDN_BASE = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir';

const SAHEEH_TRANSLATION_ID = 20;

const TAFSIR_META: Record<
  TafsirEdition,
  {
    cdnSlug: string;
    quranComId: number;
    resourceName: string;
    authorName: string;
  }
> = {
  'ibn-kathir': {
    cdnSlug: 'en-tafisr-ibn-kathir',
    quranComId: 169,
    resourceName: 'Tafsir Ibn Kathir (Abridged)',
    authorName: 'Hafiz Ibn Kathir',
  },
  maarif: {
    cdnSlug: 'en-tafsir-maarif-ul-quran',
    quranComId: 168,
    resourceName: "Ma'arif al-Qur'an",
    authorName: 'Mufti Muhammad Shafi',
  },
};

let chaptersCache: Chapter[] | null = null;
const versesCache = new Map<number, Verse[]>();
const tafsirCache = new Map<string, TafsirEntry>();

interface QuranComChapter {
  id: number;
  name_simple: string;
  name_arabic: string;
  translated_name?: { name?: string };
  revelation_place: string;
  verses_count: number;
  bismillah_pre: boolean;
  pages?: [number, number];
}

interface QuranComVerse {
  id: number;
  verse_number: number;
  verse_key: string;
  juz_number: number;
  page_number: number;
  hizb_number: number;
  text_indopak_nastaleeq?: string;
  text_indopak?: string;
  text_uthmani?: string;
  translations?: Array<{ text: string }>;
}

interface QuranComVersesResponse {
  verses: QuranComVerse[];
  pagination?: {
    current_page: number;
    next_page: number | null;
    total_pages: number;
  };
}

export async function fetchChapters(): Promise<Chapter[]> {
  if (chaptersCache) return chaptersCache;

  try {
    const res = await fetch(`${QURAN_API_BASE}/chapters?language=en`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { chapters: QuranComChapter[] };

    chaptersCache = data.chapters.map((ch) => ({
      id: ch.id,
      nameSimple: ch.name_simple,
      nameArabic: ch.name_arabic,
      translatedName: ch.translated_name?.name ?? '',
      revelationPlace: ch.revelation_place === 'madinah' ? 'madinah' : 'makkah',
      versesCount: ch.verses_count,
      bismillahPre: ch.bismillah_pre,
      pages: ch.pages ?? [1, 1],
    }));
    return chaptersCache;
  } catch {
    // Fallback to Al-Quran Cloud
    const res = await fetch(`${ALQURAN_FALLBACK_BASE}/surah`);
    if (!res.ok) {
      throw new Error('Unable to load the list of Surahs. Please check your connection.');
    }
    const json = (await res.json()) as {
      data: Array<{
        number: number;
        englishName: string;
        name: string;
        englishNameTranslation: string;
        revelationType: string;
        numberOfAyahs: number;
      }>;
    };

    chaptersCache = json.data.map((ch) => ({
      id: ch.number,
      nameSimple: ch.englishName,
      nameArabic: ch.name.replace(/^سُورَةُ\s*/u, ''),
      translatedName: ch.englishNameTranslation,
      revelationPlace: ch.revelationType.toLowerCase() === 'medinan' ? 'madinah' : 'makkah',
      versesCount: ch.numberOfAyahs,
      bismillahPre: ch.number !== 1 && ch.number !== 9,
      pages: [1, 1],
    }));
    return chaptersCache;
  }
}

function normalizeIndoPakJojom(text: string): string {
  return text
    .replace(/\u0652/g, '\u06E1')
    .replace(/[\u200B\u200F]/g, '')
    .trim();
}

function mapQuranComVerse(v: QuranComVerse, surahNumber: number): Verse {
  const indopak = normalizeIndoPakJojom(v.text_indopak || v.text_uthmani || '');
  const uthmani = (v.text_uthmani || v.text_indopak || '').trim();
  const rawTranslation = v.translations?.[0]?.text ?? '';

  return {
    id: v.id,
    verseKey: v.verse_key,
    verseNumber: v.verse_number,
    surahNumber,
    juzNumber: v.juz_number,
    pageNumber: v.page_number,
    hizbNumber: v.hizb_number,
    textIndopak: indopak,
    textUthmani: uthmani,
    translationSaheeh: stripHtmlToPlainText(rawTranslation),
  };
}

export async function fetchSurahVerses(surahNumber: number): Promise<Verse[]> {
  const cached = versesCache.get(surahNumber);
  if (cached) return cached;

  try {
    const buildUrl = (page: number) =>
      `${QURAN_API_BASE}/verses/by_chapter/${surahNumber}?language=en&fields=text_indopak,text_uthmani&translations=${SAHEEH_TRANSLATION_ID}&per_page=50&page=${page}`;

    const firstRes = await fetch(buildUrl(1));
    if (!firstRes.ok) throw new Error(`HTTP ${firstRes.status}`);
    const firstJson = (await firstRes.json()) as QuranComVersesResponse;

    const allRaw: QuranComVerse[] = [...(firstJson.verses ?? [])];
    const totalPages = firstJson.pagination?.total_pages ?? 1;

    if (totalPages > 1) {
      const pagePromises: Promise<QuranComVersesResponse>[] = [];
      for (let p = 2; p <= totalPages; p += 1) {
        pagePromises.push(
          fetch(buildUrl(p)).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json() as Promise<QuranComVersesResponse>;
          })
        );
      }
      const restPages = await Promise.all(pagePromises);
      for (const pageData of restPages) {
        if (pageData.verses) {
          allRaw.push(...pageData.verses);
        }
      }
    }

    const mapped = allRaw
      .map((v) => mapQuranComVerse(v, surahNumber))
      .sort((a, b) => a.verseNumber - b.verseNumber);

    if (mapped.length === 0) throw new Error('Empty verse payload');

    versesCache.set(surahNumber, mapped);
    return mapped;
  } catch {
    // Fallback to Al-Quran Cloud
    const res = await fetch(
      `${ALQURAN_FALLBACK_BASE}/surah/${surahNumber}/editions/quran-uthmani,en.sahih`
    );
    if (!res.ok) {
      throw new Error(`Unable to load Surah ${surahNumber}. Please check your connection.`);
    }
    const json = (await res.json()) as {
      data: [
        {
          ayahs: Array<{
            number: number;
            numberInSurah: number;
            juz: number;
            page: number;
            hizbQuarter: number;
            text: string;
          }>;
        },
        {
          ayahs: Array<{ text: string }>;
        },
      ];
    };

    const arabicAyahs = json.data[0].ayahs;
    const translationAyahs = json.data[1].ayahs;

    const mapped: Verse[] = arabicAyahs.map((ayah, idx) => ({
      id: ayah.number,
      verseKey: `${surahNumber}:${ayah.numberInSurah}`,
      verseNumber: ayah.numberInSurah,
      surahNumber,
      juzNumber: ayah.juz,
      pageNumber: ayah.page,
      hizbNumber: Math.ceil(ayah.hizbQuarter / 4),
      textIndopak: normalizeIndoPakJojom(ayah.text),
      textUthmani: ayah.text,
      translationSaheeh: stripHtmlToPlainText(translationAyahs[idx]?.text ?? ''),
    }));

    versesCache.set(surahNumber, mapped);
    return mapped;
  }
}

export async function fetchVerseTafsir(
  edition: TafsirEdition,
  surahNumber: number,
  ayahNumber: number
): Promise<TafsirEntry> {
  const cacheKey = `${edition}:${surahNumber}:${ayahNumber}`;
  const cached = tafsirCache.get(cacheKey);
  if (cached) return cached;

  const meta = TAFSIR_META[edition];
  const verseKey = `${surahNumber}:${ayahNumber}`;

  // 1. Primary: Quran.com API v4 by_ayah (handles grouped multi-verse tafsir seamlessly!)
  try {
    const res = await fetch(`${QURAN_API_BASE}/tafsirs/${meta.quranComId}/by_ayah/${verseKey}`);
    if (res.ok) {
      const json = (await res.json()) as {
        tafsir?: {
          text?: string;
          resource_name?: string;
          verses?: Record<string, unknown>;
        };
      };
      const rawText = json.tafsir?.text ?? '';
      const blocks = parseTafsirContent(rawText);
      if (blocks.length > 0) {
        const coveredKeys = json.tafsir?.verses ? Object.keys(json.tafsir.verses) : [];
        const sourceNote =
          coveredKeys.length > 1
            ? `Grouped commentary covering verses ${coveredKeys[0]}–${coveredKeys[coveredKeys.length - 1]}`
            : undefined;
        const entry: TafsirEntry = {
          edition,
          verseKey,
          surahNumber,
          ayahNumber,
          resourceName: meta.resourceName,
          authorName: meta.authorName,
          blocks,
          sourceNote,
        };
        tafsirCache.set(cacheKey, entry);
        return entry;
      }
    }
  } catch {
    // Fall through to CDN
  }

  // 2. Resilient CDN Fallback: spa5k/tafsir_api on jsDelivr
  try {
    const res = await fetch(`${TAFSIR_CDN_BASE}/${meta.cdnSlug}/${surahNumber}/${ayahNumber}.json`);
    if (res.ok) {
      const json = (await res.json()) as { text?: string; ayah?: number };
      const blocks = parseTafsirContent(json.text ?? '');
      if (blocks.length > 0) {
        const entry: TafsirEntry = {
          edition,
          verseKey,
          surahNumber,
          ayahNumber,
          resourceName: meta.resourceName,
          authorName: meta.authorName,
          blocks,
        };
        tafsirCache.set(cacheKey, entry);
        return entry;
      }
    }
  } catch {
    // Fall through
  }

  // 3. Final graceful check: if this ayah's commentary is grouped under the immediately preceding ayah on CDN
  if (ayahNumber > 1) {
    try {
      const prevRes = await fetch(
        `${TAFSIR_CDN_BASE}/${meta.cdnSlug}/${surahNumber}/${ayahNumber - 1}.json`
      );
      if (prevRes.ok) {
        const prevJson = (await prevRes.json()) as { text?: string };
        const blocks = parseTafsirContent(prevJson.text ?? '');
        if (blocks.length > 0) {
          const entry: TafsirEntry = {
            edition,
            verseKey,
            surahNumber,
            ayahNumber,
            resourceName: meta.resourceName,
            authorName: meta.authorName,
            blocks,
            sourceNote: `Grouped with the commentary of verse ${surahNumber}:${ayahNumber - 1}.`,
          };
          tafsirCache.set(cacheKey, entry);
          return entry;
        }
      }
    } catch {
      // Ignore
    }
  }

  throw new Error(
    `Could not retrieve ${meta.resourceName} for verse ${verseKey}. Please try again.`
  );
}

const MAX_CONSOLIDATED_AYAHS = 25;

function getBlocksFingerprint(blocks: TafsirEntry['blocks']): string {
  return blocks
    .map((b) => b.text)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

/**
 * Fetches and consolidates classical tafsir across a session range [startAyah..endAyah],
 * automatically merging adjacent ayahs that share grouped commentary so nothing repeats.
 */
export async function fetchConsolidatedTafsir(
  edition: TafsirEdition,
  surahNumber: number,
  rawStartAyah: number,
  rawEndAyah: number
): Promise<{
  sections: ConsolidatedTafsirSection[];
  effectiveStart: number;
  effectiveEnd: number;
  wasCapped: boolean;
}> {
  const start = Math.max(1, Math.min(rawStartAyah, rawEndAyah));
  const end = Math.max(start, rawEndAyah);

  const wasCapped = end - start + 1 > MAX_CONSOLIDATED_AYAHS;
  const effectiveStart = wasCapped ? end - MAX_CONSOLIDATED_AYAHS + 1 : start;
  const effectiveEnd = end;

  const ayahNumbers: number[] = [];
  for (let a = effectiveStart; a <= effectiveEnd; a += 1) {
    ayahNumbers.push(a);
  }

  // Fetch in small concurrent batches of 4 to stay fast and polite to public APIs
  const entries: Array<TafsirEntry | null> = [];
  for (let i = 0; i < ayahNumbers.length; i += 4) {
    const batch = ayahNumbers.slice(i, i + 4);
    const results = await Promise.all(
      batch.map((ayahNum) =>
        fetchVerseTafsir(edition, surahNumber, ayahNum).catch(() => null)
      )
    );
    entries.push(...results);
  }

  const sections: ConsolidatedTafsirSection[] = [];
  let lastFingerprint = '';

  for (const entry of entries) {
    if (!entry || entry.blocks.length === 0) continue;
    const fp = getBlocksFingerprint(entry.blocks);
    const prev = sections[sections.length - 1];

    if (prev && fp && fp === lastFingerprint) {
      prev.endAyah = entry.ayahNumber;
      prev.verseKeys.push(entry.verseKey);
    } else {
      sections.push({
        surahNumber,
        startAyah: entry.ayahNumber,
        endAyah: entry.ayahNumber,
        verseKeys: [entry.verseKey],
        resourceName: entry.resourceName,
        authorName: entry.authorName,
        blocks: entry.blocks,
      });
      lastFingerprint = fp;
    }
  }

  if (sections.length === 0) {
    const meta = TAFSIR_META[edition];
    throw new Error(
      `Could not load consolidated ${meta.resourceName} for ${surahNumber}:${effectiveStart}–${effectiveEnd}.`
    );
  }

  return {
    sections,
    effectiveStart,
    effectiveEnd,
    wasCapped,
  };
}

