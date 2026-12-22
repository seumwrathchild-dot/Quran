export type ScriptStyle = 'indopak' | 'uthmani';
export type ReadingMode = 'study' | 'mushaf';
export type TafsirEdition = 'ibn-kathir' | 'maarif';
export type ThemeMode = 'parchment' | 'night';
export type AppView = 'surahs' | 'reader' | 'bukhari' | 'bookmarks' | 'notes';

export interface BukhariSection {
  sectionNumber: number;
  title: string;
  firstHadith: number;
  lastHadith: number;
  hadithCount: number;
}

export interface BukhariHadith {
  hadithNumber: number;
  arabicNumber: number | null;
  bookNumber: number;
  bookHadithNumber: number;
  text: string;
  arabicText?: string;
}

export interface BukhariLastRead {
  sectionNumber: number;
  sectionTitle: string;
  hadithNumber: number;
  textSnippet: string;
  updatedAt: string;
}

export interface BukhariBookmark {
  hadithNumber: number;
  sectionNumber: number;
  sectionTitle: string;
  textSnippet: string;
  arabicTextSnippet?: string;
  createdAt: string;
}

export interface BukhariNote {
  hadithNumber: number;
  sectionNumber: number;
  sectionTitle: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: number;
  nameSimple: string;
  nameArabic: string;
  translatedName: string;
  revelationPlace: 'makkah' | 'madinah';
  versesCount: number;
  bismillahPre: boolean;
  pages: [number, number];
}

export interface Verse {
  id: number;
  verseKey: string;
  verseNumber: number;
  surahNumber: number;
  juzNumber: number;
  pageNumber: number;
  hizbNumber: number;
  textIndopak: string;
  textUthmani: string;
  translationSaheeh: string;
}

export type TafsirBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'arabic'; text: string };

export interface TafsirEntry {
  edition: TafsirEdition;
  verseKey: string;
  surahNumber: number;
  ayahNumber: number;
  resourceName: string;
  authorName: string;
  blocks: TafsirBlock[];
  sourceNote?: string;
}

export interface ReadingSessionRange {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
}

export interface ConsolidatedTafsirSection {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  verseKeys: string[];
  resourceName: string;
  authorName: string;
  blocks: TafsirBlock[];
}

export interface LastReadLocation {
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  surahArabicName: string;
  arabicSnippet: string;
  updatedAt: string;
}

export interface BookmarkItem {
  verseKey: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  surahArabicName: string;
  arabicSnippet: string;
  translationSnippet: string;
  createdAt: string;
}

export interface ReflectionNote {
  verseKey: string;
  surahNumber: number;
  ayahNumber: number;
  surahName: string;
  surahArabicName: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReadingPreferences {
  script: ScriptStyle;
  readingMode: ReadingMode;
  arabicFontSize: number; // 1..5 scale
  translationFontSize: number; // 1..4 scale
  preferredTafsir: TafsirEdition;
  theme: ThemeMode;
}

export interface BayanUserData {
  schemaVersion: 1;
  updatedAt: string;
  lastRead: LastReadLocation | null;
  preferences: ReadingPreferences;
  bookmarks: BookmarkItem[];
  notes: ReflectionNote[];
  bukhariLastRead?: BukhariLastRead | null;
  bukhariBookmarks?: BukhariBookmark[];
  bukhariNotes?: BukhariNote[];
}

export interface DriveSyncMeta {
  folderId: string | null;
  folderName: string;
  fileId: string | null;
  fileName: string;
  lastSyncedAt: string | null;
}

export const DEFAULT_PREFERENCES: ReadingPreferences = {
  script: 'indopak',
  readingMode: 'study',
  arabicFontSize: 3,
  translationFontSize: 2,
  preferredTafsir: 'ibn-kathir',
  theme: 'parchment',
};

export const EMPTY_USER_DATA: BayanUserData = {
  schemaVersion: 1,
  updatedAt: new Date(0).toISOString(),
  lastRead: null,
  preferences: DEFAULT_PREFERENCES,
  bookmarks: [],
  notes: [],
  bukhariLastRead: null,
  bukhariBookmarks: [],
  bukhariNotes: [],
};
