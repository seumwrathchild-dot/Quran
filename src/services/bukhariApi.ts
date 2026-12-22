import { BukhariHadith, BukhariSection } from '../types';

const HADITH_CDN_BASE = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1';

interface RawSectionDetail {
  hadithnumber_first?: number;
  hadithnumber_last?: number;
  arabicnumber_first?: number;
  arabicnumber_last?: number;
}

interface RawInfoResponse {
  bukhari?: {
    metadata?: {
      name?: string;
      sections?: Record<string, string>;
      section_details?: Record<string, RawSectionDetail>;
      section_detail?: Record<string, RawSectionDetail>;
    };
  };
}

interface RawHadithItem {
  hadithnumber?: number | string;
  arabicnumber?: number | string;
  text?: string;
  reference?: {
    book?: number;
    hadith?: number;
  };
}

interface RawSectionResponse {
  metadata?: {
    section?: Record<string, string>;
  };
  hadiths?: RawHadithItem[];
}

let sectionsCache: BukhariSection[] | null = null;
const sectionHadithsCache = new Map<number, BukhariHadith[]>();

export async function fetchBukhariSections(): Promise<BukhariSection[]> {
  if (sectionsCache) return sectionsCache;

  const res = await fetch(`${HADITH_CDN_BASE}/info.json`);
  if (!res.ok) {
    throw new Error('Unable to load the Sahih al-Bukhari book index. Please check your connection.');
  }

  const json = (await res.json()) as RawInfoResponse;
  const meta = json.bukhari?.metadata;
  const rawSections = meta?.sections;
  const rawDetails = meta?.section_details ?? meta?.section_detail ?? {};

  if (!rawSections) {
    throw new Error('Sahih al-Bukhari metadata was unavailable.');
  }

  const list: BukhariSection[] = Object.entries(rawSections)
    .map(([key, title]) => {
      const sectionNumber = Number(key);
      if (!Number.isFinite(sectionNumber) || sectionNumber <= 0) return null;
      const cleanTitle = (title ?? '').trim();
      if (!cleanTitle) return null;
      const detail = rawDetails[key];
      const firstHadith = typeof detail?.hadithnumber_first === 'number' ? detail.hadithnumber_first : 0;
      const lastHadith = typeof detail?.hadithnumber_last === 'number' ? detail.hadithnumber_last : firstHadith;
      const hadithCount =
        firstHadith > 0 && lastHadith >= firstHadith ? lastHadith - firstHadith + 1 : 0;

      return {
        sectionNumber,
        title: cleanTitle,
        firstHadith,
        lastHadith,
        hadithCount,
      };
    })
    .filter((item): item is BukhariSection => item !== null)
    .sort((a, b) => a.sectionNumber - b.sectionNumber);

  if (list.length === 0) {
    throw new Error('No Sahih al-Bukhari books were returned.');
  }

  sectionsCache = list;
  return list;
}

async function fetchRawSectionJson(
  edition: 'eng-bukhari' | 'ara-bukhari',
  sectionNumber: number
): Promise<RawSectionResponse | null> {
  try {
    let res = await fetch(`${HADITH_CDN_BASE}/editions/${edition}/sections/${sectionNumber}.min.json`);
    if (!res.ok) {
      res = await fetch(`${HADITH_CDN_BASE}/editions/${edition}/sections/${sectionNumber}.json`);
    }
    if (!res.ok) return null;
    return (await res.json()) as RawSectionResponse;
  } catch {
    return null;
  }
}

export async function fetchBukhariSectionHadiths(sectionNumber: number): Promise<BukhariHadith[]> {
  const cached = sectionHadithsCache.get(sectionNumber);
  if (cached) return cached;

  const [engJson, araJson] = await Promise.all([
    fetchRawSectionJson('eng-bukhari', sectionNumber),
    fetchRawSectionJson('ara-bukhari', sectionNumber),
  ]);

  if (!engJson) {
    throw new Error(`Unable to load Book ${sectionNumber} of Sahih al-Bukhari.`);
  }

  // Index Arabic hadiths by hadithnumber, arabicnumber, and in-book hadith number for reliable matching
  const arabicByHadithNum = new Map<number, string>();
  const arabicByArabicNum = new Map<number, string>();
  const arabicByBookRef = new Map<number, string>();

  const rawArabicList = Array.isArray(araJson?.hadiths) ? araJson.hadiths : [];
  for (const item of rawArabicList) {
    const arText = typeof item.text === 'string' ? item.text.trim() : '';
    if (!arText) continue;
    const hNum = Number(item.hadithnumber);
    if (Number.isFinite(hNum) && hNum > 0) {
      arabicByHadithNum.set(hNum, arText);
    }
    const aNum =
      item.arabicnumber !== undefined && item.arabicnumber !== '' ? Number(item.arabicnumber) : NaN;
    if (Number.isFinite(aNum) && aNum > 0) {
      arabicByArabicNum.set(aNum, arText);
    }
    if (typeof item.reference?.hadith === 'number' && item.reference.hadith > 0) {
      arabicByBookRef.set(item.reference.hadith, arText);
    }
  }

  const rawList = Array.isArray(engJson.hadiths) ? engJson.hadiths : [];

  const mapped: BukhariHadith[] = rawList
    .map((item): BukhariHadith | null => {
      const hadithNumber = Number(item.hadithnumber);
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!Number.isFinite(hadithNumber) || !text) return null;
      const rawArabic = item.arabicnumber;
      const parsedArabic =
        rawArabic !== undefined && rawArabic !== '' && Number.isFinite(Number(rawArabic))
          ? Number(rawArabic)
          : null;
      const bookHadithNumber =
        typeof item.reference?.hadith === 'number' ? item.reference.hadith : 0;

      const arabicText =
        arabicByHadithNum.get(hadithNumber) ??
        (parsedArabic !== null ? arabicByArabicNum.get(parsedArabic) : undefined) ??
        (bookHadithNumber > 0 ? arabicByBookRef.get(bookHadithNumber) : undefined);

      return {
        hadithNumber,
        arabicNumber: parsedArabic,
        bookNumber:
          typeof item.reference?.book === 'number' ? item.reference.book : sectionNumber,
        bookHadithNumber,
        text,
        arabicText,
      };
    })
    .filter((item): item is BukhariHadith => item !== null)
    .sort((a, b) => a.hadithNumber - b.hadithNumber);

  if (mapped.length === 0) {
    throw new Error(`Book ${sectionNumber} returned no readable hadiths.`);
  }

  sectionHadithsCache.set(sectionNumber, mapped);
  return mapped;
}

export function findBukhariSectionForHadith(
  sections: BukhariSection[],
  hadithNumber: number
): BukhariSection | undefined {
  return sections.find(
    (s) => s.firstHadith > 0 && hadithNumber >= s.firstHadith && hadithNumber <= s.lastHadith
  );
}
