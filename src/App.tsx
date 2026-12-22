import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import {
  AppView,
  BayanUserData,
  BookmarkItem,
  BukhariBookmark,
  BukhariHadith,
  BukhariLastRead,
  BukhariNote,
  BukhariSection,
  Chapter,
  DEFAULT_PREFERENCES,
  DriveSyncMeta,
  EMPTY_USER_DATA,
  LastReadLocation,
  ReadingPreferences,
  ReadingSessionRange,
  ReflectionNote,
  TafsirEdition,
  Verse,
} from './types';
import { fetchChapters, fetchSurahVerses } from './services/quranApi';
import { fetchBukhariSections } from './services/bukhariApi';
import { clearAccessToken, googleSignIn, initAuth, logout } from './services/googleAuth';
import {
  deleteDriveDataFile,
  DRIVE_DATA_FILE_NAME,
  DRIVE_FOLDER_NAME,
  DriveAuthExpiredError,
  loadFromDrive,
  saveToDrive,
} from './services/driveSync';
import { truncateText } from './utils/arabic';
import { SignedOutLanding } from './components/SignedOutLanding';
import { TopBar } from './components/TopBar';
import { SurahDirectory } from './components/SurahDirectory';
import { QuranReader } from './components/QuranReader';
import { MarginStudyPanel, StudyTab } from './components/MarginStudyPanel';
import { BukhariView } from './components/BukhariView';
import { BookmarksView } from './components/BookmarksView';
import { NotesView } from './components/NotesView';
import { ConfirmDialog } from './components/ConfirmDialog';

const LOCAL_PREF_THEME_KEY = 'bayan_theme_pref';

function getLocalLastReadKey(uid: string): string {
  return `bayan_last_read_${uid}`;
}

function readLocalLastRead(uid: string): LastReadLocation | null {
  try {
    const raw = window.localStorage.getItem(getLocalLastReadKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastReadLocation>;
    if (
      typeof parsed.surahNumber === 'number' &&
      typeof parsed.ayahNumber === 'number' &&
      parsed.surahNumber >= 1 &&
      parsed.surahNumber <= 114 &&
      parsed.ayahNumber >= 1
    ) {
      return {
        surahNumber: parsed.surahNumber,
        ayahNumber: parsed.ayahNumber,
        surahName: typeof parsed.surahName === 'string' ? parsed.surahName : `Surah ${parsed.surahNumber}`,
        surahArabicName: typeof parsed.surahArabicName === 'string' ? parsed.surahArabicName : '',
        arabicSnippet: typeof parsed.arabicSnippet === 'string' ? parsed.arabicSnippet : '',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalLastRead(uid: string, loc: LastReadLocation): void {
  try {
    window.localStorage.setItem(getLocalLastReadKey(uid), JSON.stringify(loc));
  } catch {
    // Ignore storage quota issues
  }
}

function getLocalBukhariLastReadKey(uid: string): string {
  return `bayan_bukhari_last_read_${uid}`;
}

function readLocalBukhariLastRead(uid: string): BukhariLastRead | null {
  try {
    const raw = window.localStorage.getItem(getLocalBukhariLastReadKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BukhariLastRead>;
    if (
      typeof parsed.sectionNumber === 'number' &&
      typeof parsed.hadithNumber === 'number' &&
      parsed.sectionNumber >= 1 &&
      parsed.hadithNumber >= 1
    ) {
      return {
        sectionNumber: parsed.sectionNumber,
        sectionTitle:
          typeof parsed.sectionTitle === 'string'
            ? parsed.sectionTitle
            : `Book ${parsed.sectionNumber}`,
        hadithNumber: parsed.hadithNumber,
        textSnippet: typeof parsed.textSnippet === 'string' ? parsed.textSnippet : '',
        updatedAt:
          typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalBukhariLastRead(uid: string, loc: BukhariLastRead): void {
  try {
    window.localStorage.setItem(getLocalBukhariLastReadKey(uid), JSON.stringify(loc));
  } catch {
    // Ignore storage quota issues
  }
}

type PendingDriveAction =
  | { kind: 'save'; reason?: string }
  | { kind: 'delete-file' }
  | null;

export default function App() {
  // Auth state (strictly gated per Google Workspace integration guidelines)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // User data & Drive sync metadata
  const [userData, setUserData] = useState<BayanUserData>(() => {
    const savedTheme =
      typeof window !== 'undefined' && window.localStorage.getItem(LOCAL_PREF_THEME_KEY) === 'night'
        ? 'night'
        : 'parchment';
    return {
      ...EMPTY_USER_DATA,
      preferences: { ...DEFAULT_PREFERENCES, theme: savedTheme },
    };
  });

  const [driveMeta, setDriveMeta] = useState<DriveSyncMeta>({
    folderId: null,
    folderName: DRIVE_FOLDER_NAME,
    fileId: null,
    fileName: DRIVE_DATA_FILE_NAME,
    lastSyncedAt: null,
  });
  const [isLoadingDrive, setIsLoadingDrive] = useState(false);
  const [isSyncingDrive, setIsSyncingDrive] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingDriveAction, setPendingDriveAction] = useState<PendingDriveAction>(null);

  // App navigation & Quran content state
  const [activeView, setActiveView] = useState<AppView>('surahs');
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [isLoadingChapters, setIsLoadingChapters] = useState(false);
  const [chaptersError, setChaptersError] = useState<string | null>(null);
  const [chaptersRetryCount, setChaptersRetryCount] = useState(0);

  const [activeSurahNumber, setActiveSurahNumber] = useState<number>(1);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [isLoadingVerses, setIsLoadingVerses] = useState(false);
  const [versesError, setVersesError] = useState<string | null>(null);
  const [versesRetryCount, setVersesRetryCount] = useState(0);

  const [selectedVerseKey, setSelectedVerseKey] = useState<string | null>(null);
  const [studyTab, setStudyTab] = useState<StudyTab>('ibn-kathir');
  const [mobileStudyOpen, setMobileStudyOpen] = useState(false);
  const [scrollTargetAyah, setScrollTargetAyah] = useState<number | null>(null);
  const [readingSession, setReadingSession] = useState<ReadingSessionRange>({
    surahNumber: 1,
    startAyah: 1,
    endAyah: 1,
  });
  const hasAutoResumedRef = useRef(false);

  // Bukhari Sharif state (book index loaded lazily only when visiting Bukhari tab)
  const [bukhariSections, setBukhariSections] = useState<BukhariSection[]>([]);
  const [isLoadingBukhariSections, setIsLoadingBukhariSections] = useState(false);
  const [bukhariSectionsError, setBukhariSectionsError] = useState<string | null>(null);
  const [bukhariRetryCount, setBukhariRetryCount] = useState(0);
  const [activeBukhariSection, setActiveBukhariSection] = useState<number | null>(null);
  const [scrollTargetHadith, setScrollTargetHadith] = useState<number | null>(null);

  // Quiet feedback toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  // Apply Tailwind v4 `.dark` class cleanly to <html>
  useEffect(() => {
    const isDark = userData.preferences.theme === 'night';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem(LOCAL_PREF_THEME_KEY, userData.preferences.theme);
    } catch {
      // Ignore storage quota issues
    }
  }, [userData.preferences.theme]);

  // Initialize Firebase Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  // Read-only load from Google Drive folder after authentication + immediate auto-resume
  const fetchDriveState = useCallback(
    async (token: string, uid: string | null, notify = false) => {
      setIsLoadingDrive(true);
      try {
        const result = await loadFromDrive(token);
        setDriveMeta(result.meta);

        const localCachedLastRead = uid ? readLocalLastRead(uid) : null;
        let resolvedLastRead: LastReadLocation | null = result.data?.lastRead ?? null;
        let localIsNewer = false;

        if (localCachedLastRead) {
          if (!resolvedLastRead) {
            resolvedLastRead = localCachedLastRead;
            localIsNewer = true;
          } else {
            const localTime = Date.parse(localCachedLastRead.updatedAt) || 0;
            const driveTime = Date.parse(resolvedLastRead.updatedAt) || 0;
            if (localTime > driveTime) {
              resolvedLastRead = localCachedLastRead;
              localIsNewer = true;
            }
          }
        }

        const localCachedBukhari = uid ? readLocalBukhariLastRead(uid) : null;
        let resolvedBukhariLastRead: BukhariLastRead | null =
          result.data?.bukhariLastRead ?? null;
        let localBukhariIsNewer = false;

        if (localCachedBukhari) {
          if (!resolvedBukhariLastRead) {
            resolvedBukhariLastRead = localCachedBukhari;
            localBukhariIsNewer = true;
          } else {
            const lbTime = Date.parse(localCachedBukhari.updatedAt) || 0;
            const dbTime = Date.parse(resolvedBukhariLastRead.updatedAt) || 0;
            if (lbTime > dbTime) {
              resolvedBukhariLastRead = localCachedBukhari;
              localBukhariIsNewer = true;
            }
          }
        }

        if (result.data) {
          const mergedData: BayanUserData = {
            ...result.data,
            lastRead: resolvedLastRead,
            bukhariLastRead: resolvedBukhariLastRead,
          };
          setUserData(mergedData);
          setStudyTab(mergedData.preferences.preferredTafsir);
          setHasUnsavedChanges(localIsNewer || localBukhariIsNewer);
          if (uid && resolvedLastRead && !localIsNewer) {
            writeLocalLastRead(uid, resolvedLastRead);
          }
          if (uid && resolvedBukhariLastRead && !localBukhariIsNewer) {
            writeLocalBukhariLastRead(uid, resolvedBukhariLastRead);
          }
          if (notify) {
            showToast(`Loaded your reading data from "${DRIVE_FOLDER_NAME}".`);
          }
        } else {
          if (resolvedLastRead || resolvedBukhariLastRead) {
            setUserData((prev) => ({
              ...prev,
              lastRead: resolvedLastRead,
              bukhariLastRead: resolvedBukhariLastRead,
            }));
          }
          setHasUnsavedChanges(localIsNewer || localBukhariIsNewer);
          if (notify) {
            showToast(`No saved file in "${DRIVE_FOLDER_NAME}" yet.`);
          }
        }

        // Direct resume straight to the user's saved ayah as soon as opened
        if (resolvedLastRead && !hasAutoResumedRef.current) {
          hasAutoResumedRef.current = true;
          setActiveSurahNumber(resolvedLastRead.surahNumber);
          setSelectedVerseKey(`${resolvedLastRead.surahNumber}:${resolvedLastRead.ayahNumber}`);
          setScrollTargetAyah(resolvedLastRead.ayahNumber);
          setReadingSession({
            surahNumber: resolvedLastRead.surahNumber,
            startAyah: resolvedLastRead.ayahNumber,
            endAyah: resolvedLastRead.ayahNumber,
          });
          setActiveView('reader');
        }
      } catch (err: unknown) {
        if (err instanceof DriveAuthExpiredError) {
          clearAccessToken();
          setAccessToken(null);
          setNeedsAuth(true);
          setAuthNotice(err.message);
        } else {
          // Even if Drive fails momentarily, still resume from local cache on initial open
          const localCachedLastRead = uid ? readLocalLastRead(uid) : null;
          if (localCachedLastRead && !hasAutoResumedRef.current) {
            hasAutoResumedRef.current = true;
            setUserData((prev) => ({ ...prev, lastRead: localCachedLastRead }));
            setActiveSurahNumber(localCachedLastRead.surahNumber);
            setSelectedVerseKey(
              `${localCachedLastRead.surahNumber}:${localCachedLastRead.ayahNumber}`
            );
            setScrollTargetAyah(localCachedLastRead.ayahNumber);
            setReadingSession({
              surahNumber: localCachedLastRead.surahNumber,
              startAyah: localCachedLastRead.ayahNumber,
              endAyah: localCachedLastRead.ayahNumber,
            });
            setActiveView('reader');
          }
          showToast(
            err instanceof Error ? err.message : 'Unable to read from Google Drive right now.'
          );
        }
      } finally {
        setIsLoadingDrive(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!needsAuth && accessToken) {
      fetchDriveState(accessToken, user?.uid ?? null, false);
    }
  }, [needsAuth, accessToken, user?.uid, fetchDriveState]);

  // Load 114 Surah chapters once signed in
  useEffect(() => {
    if (needsAuth) return;
    let cancelled = false;
    setIsLoadingChapters(true);
    setChaptersError(null);

    fetchChapters()
      .then((list) => {
        if (!cancelled) {
          setChapters(list);
          setIsLoadingChapters(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setChaptersError(err instanceof Error ? err.message : 'Unable to load Surahs.');
          setIsLoadingChapters(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsAuth, chaptersRetryCount]);

  // Load active Surah verses when entering reader or switching Surah
  useEffect(() => {
    if (needsAuth || activeView !== 'reader') return;
    let cancelled = false;
    setIsLoadingVerses(true);
    setVersesError(null);

    fetchSurahVerses(activeSurahNumber)
      .then((list) => {
        if (!cancelled) {
          setVerses(list);
          setIsLoadingVerses(false);
          setSelectedVerseKey((prev) => {
            if (prev && list.some((v) => v.verseKey === prev)) return prev;
            const targetKey = scrollTargetAyah
              ? `${activeSurahNumber}:${scrollTargetAyah}`
              : list[0]?.verseKey ?? null;
            return targetKey;
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setVersesError(
            err instanceof Error ? err.message : `Unable to load Surah ${activeSurahNumber}.`
          );
          setIsLoadingVerses(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsAuth, activeView, activeSurahNumber, versesRetryCount]);

  const currentChapter = useMemo(
    () => chapters.find((ch) => ch.id === activeSurahNumber),
    [chapters, activeSurahNumber]
  );

  const selectedVerse = useMemo(
    () => verses.find((v) => v.verseKey === selectedVerseKey) ?? verses[0] ?? null,
    [verses, selectedVerseKey]
  );

  const bookmarkedKeys = useMemo(
    () => new Set(userData.bookmarks.map((b) => b.verseKey)),
    [userData.bookmarks]
  );

  const notedKeys = useMemo(
    () => new Set(userData.notes.map((n) => n.verseKey)),
    [userData.notes]
  );

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAccessToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      const message = err instanceof Error ? err.message : '';
      let msg = 'Sign-in could not be completed. Please try again.';

      if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        msg = `This domain (${host}) is not authorized for Google Sign-In yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
      } else if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        message.includes('popup-closed-by-user')
      ) {
        msg = 'Sign-in was cancelled. Please tap Sign in with Google when ready.';
      } else if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
        msg = 'Sign-in pop-up was blocked by your browser. Please allow pop-ups and try again.';
      } else if (code) {
        msg = `Sign-in failed (${code}). Please try again.`;
      }
      setAuthNotice(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    hasAutoResumedRef.current = false;
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setHasUnsavedChanges(false);
    setActiveView('surahs');
    setDriveMeta({
      folderId: null,
      folderName: DRIVE_FOLDER_NAME,
      fileId: null,
      fileName: DRIVE_DATA_FILE_NAME,
      lastSyncedAt: null,
    });
  };

  const openSurahAtAyah = useCallback(
    (surahNumber: number, ayahNumber = 1, openStudyOnMobile = false) => {
      setActiveSurahNumber(surahNumber);
      setSelectedVerseKey(`${surahNumber}:${ayahNumber}`);
      setScrollTargetAyah(ayahNumber);
      setReadingSession((prev) =>
        prev.surahNumber === surahNumber
          ? prev
          : { surahNumber, startAyah: ayahNumber, endAyah: ayahNumber }
      );
      setActiveView('reader');
      setMobileStudyOpen(openStudyOnMobile);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  const buildLastReadFromVerse = useCallback(
    (verse: Verse): LastReadLocation => {
      const ch = chapters.find((c) => c.id === verse.surahNumber);
      return {
        surahNumber: verse.surahNumber,
        ayahNumber: verse.verseNumber,
        surahName: ch?.nameSimple ?? `Surah ${verse.surahNumber}`,
        surahArabicName: ch?.nameArabic ?? '',
        arabicSnippet: truncateText(verse.textIndopak || verse.textUthmani, 130),
        updatedAt: new Date().toISOString(),
      };
    },
    [chapters]
  );

  const advanceReadingSessionTo = useCallback((surahNumber: number, ayahNumber: number) => {
    setReadingSession((prev) => {
      if (prev.surahNumber !== surahNumber) {
        return { surahNumber, startAyah: ayahNumber, endAyah: ayahNumber };
      }
      return {
        surahNumber,
        startAyah: ayahNumber < prev.startAyah ? ayahNumber : prev.startAyah,
        endAyah: ayahNumber,
      };
    });
  }, []);

  const handleMarkVerseCircle = useCallback(
    (verse: Verse) => {
      const nextLastRead = buildLastReadFromVerse(verse);
      if (user?.uid) {
        writeLocalLastRead(user.uid, nextLastRead);
      }
      setUserData((prev) => ({
        ...prev,
        lastRead: nextLastRead,
      }));
      setSelectedVerseKey(verse.verseKey);
      advanceReadingSessionTo(verse.surahNumber, verse.verseNumber);
      setHasUnsavedChanges(true);
      showToast(`Saved location at ${nextLastRead.surahName} ${verse.verseKey}.`);
    },
    [buildLastReadFromVerse, user?.uid, advanceReadingSessionTo, showToast]
  );

  const handlePinLastRead = useCallback(
    (verse: Verse) => {
      handleMarkVerseCircle(verse);
    },
    [handleMarkVerseCircle]
  );

  const handleToggleBookmark = useCallback(
    (verse: Verse) => {
      const ch = chapters.find((c) => c.id === verse.surahNumber);
      const isCurrentlyBookmarked = userData.bookmarks.some(
        (b) => b.verseKey === verse.verseKey
      );

      if (isCurrentlyBookmarked) {
        setUserData((prev) => ({
          ...prev,
          bookmarks: prev.bookmarks.filter((b) => b.verseKey !== verse.verseKey),
        }));
        setHasUnsavedChanges(true);
        showToast(`Removed bookmark for ${verse.verseKey}.`);
        return;
      }

      const nextLastRead = buildLastReadFromVerse(verse);
      if (user?.uid) {
        writeLocalLastRead(user.uid, nextLastRead);
      }
      const nextItem: BookmarkItem = {
        verseKey: verse.verseKey,
        surahNumber: verse.surahNumber,
        ayahNumber: verse.verseNumber,
        surahName: ch?.nameSimple ?? `Surah ${verse.surahNumber}`,
        surahArabicName: ch?.nameArabic ?? '',
        arabicSnippet: truncateText(verse.textIndopak || verse.textUthmani, 160),
        translationSnippet: truncateText(verse.translationSaheeh, 200),
        createdAt: new Date().toISOString(),
      };
      setUserData((prev) => ({
        ...prev,
        lastRead: nextLastRead,
        bookmarks: [nextItem, ...prev.bookmarks],
      }));
      advanceReadingSessionTo(verse.surahNumber, verse.verseNumber);
      setHasUnsavedChanges(true);
      showToast(
        `Bookmarked ${nextItem.surahName} ${verse.verseKey}. Hit Save to sync & view consolidated tafsir.`
      );
    },
    [
      chapters,
      userData.bookmarks,
      buildLastReadFromVerse,
      user?.uid,
      advanceReadingSessionTo,
      showToast,
    ]
  );

  const handleRemoveBookmark = useCallback(
    (verseKey: string) => {
      setUserData((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((b) => b.verseKey !== verseKey),
      }));
      setHasUnsavedChanges(true);
      showToast(`Removed bookmark for ${verseKey}.`);
    },
    [showToast]
  );

  const handleSaveNote = useCallback(
    (verse: Verse, body: string) => {
      const ch = chapters.find((c) => c.id === verse.surahNumber);
      const now = new Date().toISOString();
      setUserData((prev) => {
        const existing = prev.notes.find((n) => n.verseKey === verse.verseKey);
        const updatedNote: ReflectionNote = {
          verseKey: verse.verseKey,
          surahNumber: verse.surahNumber,
          ayahNumber: verse.verseNumber,
          surahName: ch?.nameSimple ?? `Surah ${verse.surahNumber}`,
          surahArabicName: ch?.nameArabic ?? '',
          body,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        const others = prev.notes.filter((n) => n.verseKey !== verse.verseKey);
        return {
          ...prev,
          notes: [updatedNote, ...others],
        };
      });
      setHasUnsavedChanges(true);
      showToast(`Saved reflection note for ${verse.verseKey}.`);
    },
    [chapters, showToast]
  );

  const handleUpdateNoteByKey = useCallback(
    (verseKey: string, body: string) => {
      const now = new Date().toISOString();
      setUserData((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.verseKey === verseKey ? { ...n, body, updatedAt: now } : n
        ),
      }));
      setHasUnsavedChanges(true);
      showToast(`Updated note for ${verseKey}.`);
    },
    [showToast]
  );

  const handleDeleteNote = useCallback(
    (verseKey: string) => {
      setUserData((prev) => ({
        ...prev,
        notes: prev.notes.filter((n) => n.verseKey !== verseKey),
      }));
      setHasUnsavedChanges(true);
      showToast(`Deleted note for ${verseKey}.`);
    },
    [showToast]
  );

  // Lazily load Bukhari book index when user opens the Bukhari tab
  useEffect(() => {
    if (needsAuth || activeView !== 'bukhari' || bukhariSections.length > 0) return;
    let cancelled = false;
    setIsLoadingBukhariSections(true);
    setBukhariSectionsError(null);

    fetchBukhariSections()
      .then((list) => {
        if (!cancelled) {
          setBukhariSections(list);
          setIsLoadingBukhariSections(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBukhariSectionsError(
            err instanceof Error ? err.message : 'Unable to load Sahih al-Bukhari.'
          );
          setIsLoadingBukhariSections(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsAuth, activeView, bukhariSections.length, bukhariRetryCount]);

  const bukhariBookmarks = userData.bukhariBookmarks ?? [];
  const bukhariNotes = userData.bukhariNotes ?? [];

  const bukhariBookmarkedNumbers = useMemo(
    () => new Set(bukhariBookmarks.map((b) => b.hadithNumber)),
    [bukhariBookmarks]
  );

  const bukhariNotesByNumber = useMemo(() => {
    const map = new Map<number, BukhariNote>();
    for (const n of bukhariNotes) {
      map.set(n.hadithNumber, n);
    }
    return map;
  }, [bukhariNotes]);

  const handleSelectBukhariSection = useCallback(
    (sectionNumber: number | null, targetHadith: number | null = null) => {
      setActiveBukhariSection(sectionNumber);
      setScrollTargetHadith(targetHadith);
      if (sectionNumber !== null) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    []
  );

  const handleOpenBukhariHadith = useCallback((sectionNumber: number, hadithNumber: number) => {
    setActiveBukhariSection(sectionNumber);
    setScrollTargetHadith(hadithNumber);
    setActiveView('bukhari');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleMarkBukhariCircle = useCallback(
    (hadith: BukhariHadith, section: BukhariSection) => {
      const nextLoc: BukhariLastRead = {
        sectionNumber: section.sectionNumber,
        sectionTitle: section.title,
        hadithNumber: hadith.hadithNumber,
        textSnippet: truncateText(hadith.text, 180),
        updatedAt: new Date().toISOString(),
      };
      if (user?.uid) {
        writeLocalBukhariLastRead(user.uid, nextLoc);
      }
      setUserData((prev) => ({
        ...prev,
        bukhariLastRead: nextLoc,
      }));
      setHasUnsavedChanges(true);
      showToast(`Saved Bukhari position at Hadith #${hadith.hadithNumber}.`);
    },
    [user?.uid, showToast]
  );

  const handleToggleBukhariBookmark = useCallback(
    (hadith: BukhariHadith, section: BukhariSection) => {
      const existingList = userData.bukhariBookmarks ?? [];
      const exists = existingList.some((b) => b.hadithNumber === hadith.hadithNumber);
      if (exists) {
        setUserData((prev) => ({
          ...prev,
          bukhariBookmarks: (prev.bukhariBookmarks ?? []).filter(
            (b) => b.hadithNumber !== hadith.hadithNumber
          ),
        }));
        setHasUnsavedChanges(true);
        showToast(`Removed bookmark for Hadith #${hadith.hadithNumber}.`);
        return;
      }

      const nextLoc: BukhariLastRead = {
        sectionNumber: section.sectionNumber,
        sectionTitle: section.title,
        hadithNumber: hadith.hadithNumber,
        textSnippet: truncateText(hadith.text, 180),
        updatedAt: new Date().toISOString(),
      };
      if (user?.uid) {
        writeLocalBukhariLastRead(user.uid, nextLoc);
      }
      const nextItem: BukhariBookmark = {
        hadithNumber: hadith.hadithNumber,
        sectionNumber: section.sectionNumber,
        sectionTitle: section.title,
        textSnippet: truncateText(hadith.text, 220),
        arabicTextSnippet: hadith.arabicText ? truncateText(hadith.arabicText, 180) : undefined,
        createdAt: new Date().toISOString(),
      };
      setUserData((prev) => ({
        ...prev,
        bukhariLastRead: nextLoc,
        bukhariBookmarks: [nextItem, ...(prev.bukhariBookmarks ?? [])],
      }));
      setHasUnsavedChanges(true);
      showToast(`Bookmarked Sahih al-Bukhari #${hadith.hadithNumber}.`);
    },
    [userData.bukhariBookmarks, user?.uid, showToast]
  );

  const handleRemoveBukhariBookmark = useCallback(
    (hadithNumber: number) => {
      setUserData((prev) => ({
        ...prev,
        bukhariBookmarks: (prev.bukhariBookmarks ?? []).filter(
          (b) => b.hadithNumber !== hadithNumber
        ),
      }));
      setHasUnsavedChanges(true);
      showToast(`Removed bookmark for Hadith #${hadithNumber}.`);
    },
    [showToast]
  );

  const handleSaveBukhariNote = useCallback(
    (hadith: BukhariHadith, section: BukhariSection, body: string) => {
      const now = new Date().toISOString();
      setUserData((prev) => {
        const current = prev.bukhariNotes ?? [];
        const existing = current.find((n) => n.hadithNumber === hadith.hadithNumber);
        const updated: BukhariNote = {
          hadithNumber: hadith.hadithNumber,
          sectionNumber: section.sectionNumber,
          sectionTitle: section.title,
          body,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        return {
          ...prev,
          bukhariNotes: [updated, ...current.filter((n) => n.hadithNumber !== hadith.hadithNumber)],
        };
      });
      setHasUnsavedChanges(true);
      showToast(`Saved note for Sahih al-Bukhari #${hadith.hadithNumber}.`);
    },
    [showToast]
  );

  const handleUpdateBukhariNote = useCallback(
    (hadithNumber: number, body: string) => {
      const now = new Date().toISOString();
      setUserData((prev) => ({
        ...prev,
        bukhariNotes: (prev.bukhariNotes ?? []).map((n) =>
          n.hadithNumber === hadithNumber ? { ...n, body, updatedAt: now } : n
        ),
      }));
      setHasUnsavedChanges(true);
      showToast(`Updated note for Hadith #${hadithNumber}.`);
    },
    [showToast]
  );

  const handleDeleteBukhariNote = useCallback(
    (hadithNumber: number) => {
      setUserData((prev) => ({
        ...prev,
        bukhariNotes: (prev.bukhariNotes ?? []).filter((n) => n.hadithNumber !== hadithNumber),
      }));
      setHasUnsavedChanges(true);
      showToast(`Deleted note for Hadith #${hadithNumber}.`);
    },
    [showToast]
  );

  const handleUpdatePreferences = useCallback((patch: Partial<ReadingPreferences>) => {
    setUserData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
    setHasUnsavedChanges(true);
  }, []);

  const handleSelectVerseForStudy = useCallback(
    (verse: Verse, intent?: 'tafsir' | 'note') => {
      setSelectedVerseKey(verse.verseKey);
      if (intent === 'note') {
        setStudyTab('note');
      } else if (intent === 'tafsir' && (studyTab === 'note' || studyTab === 'session')) {
        setStudyTab(userData.preferences.preferredTafsir);
      }
      setMobileStudyOpen(true);
    },
    [studyTab, userData.preferences.preferredTafsir]
  );

  const handleStepVerse = useCallback(
    (delta: -1 | 1) => {
      if (!selectedVerse) return;
      const nextNumber = selectedVerse.verseNumber + delta;
      const target = verses.find((v) => v.verseNumber === nextNumber);
      if (!target) return;
      setSelectedVerseKey(target.verseKey);
      setScrollTargetAyah(target.verseNumber);
    },
    [selectedVerse, verses]
  );

  const handleChangeStudyTab = useCallback((tab: StudyTab) => {
    setStudyTab(tab);
    if (tab === 'ibn-kathir' || tab === 'maarif') {
      setUserData((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, preferredTafsir: tab },
      }));
    }
  }, []);

  const handleChangePreferredTafsir = useCallback((edition: TafsirEdition) => {
    setUserData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, preferredTafsir: edition },
    }));
  }, []);

  const handleUpdateSessionRange = useCallback(
    (startAyah: number, endAyah: number) => {
      setReadingSession({
        surahNumber: activeSurahNumber,
        startAyah: Math.min(startAyah, endAyah),
        endAyah: Math.max(startAyah, endAyah),
      });
    },
    [activeSurahNumber]
  );

  const handleOpenSessionTafsir = useCallback(() => {
    setStudyTab('session');
    setMobileStudyOpen(true);
  }, []);

  // Confirmed Google Drive Mutation Executor (ONLY runs after ConfirmDialog approval)
  const executeConfirmedDriveAction = async () => {
    if (!pendingDriveAction || !accessToken) return;
    setIsSyncingDrive(true);
    try {
      if (pendingDriveAction.kind === 'save') {
        const updatedMeta = await saveToDrive(accessToken, userData, driveMeta);
        setDriveMeta(updatedMeta);
        setHasUnsavedChanges(false);
        setPendingDriveAction(null);
        if (user?.uid && userData.lastRead) {
          writeLocalLastRead(user.uid, userData.lastRead);
        }
        if (user?.uid && userData.bukhariLastRead) {
          writeLocalBukhariLastRead(user.uid, userData.bukhariLastRead);
        }
        // Automatically open Consolidated Tafsir for the finished reading session
        if (activeView === 'reader') {
          setStudyTab('session');
          setMobileStudyOpen(true);
          const sStart = Math.min(readingSession.startAyah, readingSession.endAyah);
          const sEnd = Math.max(readingSession.startAyah, readingSession.endAyah);
          showToast(
            `Saved to Google Drive. Showing consolidated tafsir for ${readingSession.surahNumber}:${sStart}–${sEnd}.`
          );
        } else {
          showToast(`Saved to Google Drive / ${DRIVE_FOLDER_NAME}.`);
        }
      } else if (pendingDriveAction.kind === 'delete-file' && driveMeta.fileId) {
        await deleteDriveDataFile(accessToken, driveMeta.fileId);
        setDriveMeta((prev) => ({
          ...prev,
          fileId: null,
          lastSyncedAt: null,
        }));
        setHasUnsavedChanges(true);
        setPendingDriveAction(null);
        showToast(`Deleted "${DRIVE_DATA_FILE_NAME}" from Google Drive.`);
      }
    } catch (err: unknown) {
      setPendingDriveAction(null);
      if (err instanceof DriveAuthExpiredError) {
        clearAccessToken();
        setAccessToken(null);
        setNeedsAuth(true);
        setAuthNotice(err.message);
      } else {
        showToast(err instanceof Error ? err.message : 'Google Drive sync failed.');
      }
    } finally {
      setIsSyncingDrive(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F4EE] text-[#1C1917] dark:bg-[#141311] dark:text-[#EBE6DC]">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-6 w-6 animate-spin text-[#14532D] dark:text-[#4D9A73]" />
          <p className="font-display text-xl text-[#676158] dark:text-[#988F82]">
            Preparing Bayan…
          </p>
        </div>
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
        theme={userData.preferences.theme}
        onToggleTheme={() =>
          handleUpdatePreferences({
            theme: userData.preferences.theme === 'parchment' ? 'night' : 'parchment',
          })
        }
      />
    );
  }

  const activeNote = selectedVerse
    ? userData.notes.find((n) => n.verseKey === selectedVerse.verseKey)
    : undefined;

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#1C1917] dark:bg-[#141311] dark:text-[#EBE6DC]">
      <TopBar
        activeView={activeView}
        onNavigate={(view) => {
          setActiveView(view);
          if (view === 'reader' && userData.lastRead && verses.length === 0) {
            setActiveSurahNumber(userData.lastRead.surahNumber);
            setScrollTargetAyah(userData.lastRead.ayahNumber);
          }
        }}
        user={user}
        driveMeta={driveMeta}
        hasUnsavedChanges={hasUnsavedChanges}
        isSyncingDrive={isSyncingDrive || isLoadingDrive}
        onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
        onRefreshFromDrive={() => {
          if (accessToken) fetchDriveState(accessToken, user?.uid ?? null, true);
        }}
        onRequestDeleteDriveFile={() => setPendingDriveAction({ kind: 'delete-file' })}
        onSignOut={handleSignOut}
        theme={userData.preferences.theme}
        onToggleTheme={() =>
          handleUpdatePreferences({
            theme: userData.preferences.theme === 'parchment' ? 'night' : 'parchment',
          })
        }
        bookmarkCount={userData.bookmarks.length + bukhariBookmarks.length}
        noteCount={userData.notes.length + bukhariNotes.length}
      />

      {activeView === 'surahs' && (
        <SurahDirectory
          chapters={chapters}
          isLoadingChapters={isLoadingChapters}
          chaptersError={chaptersError}
          onRetryChapters={() => setChaptersRetryCount((c) => c + 1)}
          lastRead={userData.lastRead}
          script={userData.preferences.script}
          driveMeta={driveMeta}
          hasUnsavedChanges={hasUnsavedChanges}
          isLoadingDrive={isLoadingDrive}
          onOpenSurah={(surahNum, ayahNum) => openSurahAtAyah(surahNum, ayahNum, false)}
          onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
        />
      )}

      {activeView === 'reader' && (
        <div className="mx-auto flex max-w-[1440px] items-stretch">
          <QuranReader
            chapters={chapters}
            currentChapter={currentChapter}
            verses={verses}
            isLoadingVerses={isLoadingVerses}
            versesError={versesError}
            onRetryVerses={() => setVersesRetryCount((c) => c + 1)}
            selectedVerseKey={selectedVerse?.verseKey ?? null}
            lastRead={userData.lastRead}
            readingSession={readingSession}
            bookmarkedKeys={bookmarkedKeys}
            notedKeys={notedKeys}
            preferences={userData.preferences}
            hasUnsavedChanges={hasUnsavedChanges}
            scrollTargetAyah={scrollTargetAyah}
            onClearScrollTarget={() => setScrollTargetAyah(null)}
            onChangeSurah={(surahNum, ayahNum) => openSurahAtAyah(surahNum, ayahNum, false)}
            onSelectVerseForStudy={handleSelectVerseForStudy}
            onMarkVerseCircle={handleMarkVerseCircle}
            onPinLastRead={handlePinLastRead}
            onToggleBookmark={handleToggleBookmark}
            onOpenSessionTafsir={handleOpenSessionTafsir}
            onUpdatePreferences={handleUpdatePreferences}
            onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
          />

          <MarginStudyPanel
            verse={selectedVerse}
            verses={verses}
            chapter={currentChapter}
            totalVerses={currentChapter?.versesCount ?? verses.length}
            activeTab={studyTab}
            onChangeTab={handleChangeStudyTab}
            script={userData.preferences.script}
            preferredTafsir={userData.preferences.preferredTafsir}
            onChangePreferredTafsir={handleChangePreferredTafsir}
            readingSession={readingSession}
            onUpdateSessionRange={handleUpdateSessionRange}
            isBookmarked={selectedVerse ? bookmarkedKeys.has(selectedVerse.verseKey) : false}
            isLastRead={
              Boolean(selectedVerse) &&
              userData.lastRead?.surahNumber === selectedVerse?.surahNumber &&
              userData.lastRead?.ayahNumber === selectedVerse?.verseNumber
            }
            lastRead={userData.lastRead}
            existingNote={activeNote}
            mobileOpen={mobileStudyOpen}
            onCloseMobile={() => setMobileStudyOpen(false)}
            onStepVerse={handleStepVerse}
            onToggleBookmark={handleToggleBookmark}
            onPinLastRead={handlePinLastRead}
            onSaveNote={handleSaveNote}
            onDeleteNote={handleDeleteNote}
            onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </div>
      )}

      {activeView === 'bukhari' && (
        <BukhariView
          sections={bukhariSections}
          isLoadingSections={isLoadingBukhariSections}
          sectionsError={bukhariSectionsError}
          onRetrySections={() => setBukhariRetryCount((c) => c + 1)}
          activeSectionNumber={activeBukhariSection}
          onSelectSection={handleSelectBukhariSection}
          scrollTargetHadith={scrollTargetHadith}
          onClearScrollTarget={() => setScrollTargetHadith(null)}
          lastRead={userData.bukhariLastRead ?? null}
          bookmarkedNumbers={bukhariBookmarkedNumbers}
          notesByNumber={bukhariNotesByNumber}
          script={userData.preferences.script}
          fontSize={userData.preferences.translationFontSize}
          onChangeFontSize={(next) => handleUpdatePreferences({ translationFontSize: next })}
          hasUnsavedChanges={hasUnsavedChanges}
          onMarkHadithCircle={handleMarkBukhariCircle}
          onToggleBookmark={handleToggleBukhariBookmark}
          onSaveNote={handleSaveBukhariNote}
          onDeleteNote={handleDeleteBukhariNote}
          onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
        />
      )}

      {activeView === 'bookmarks' && (
        <BookmarksView
          bookmarks={userData.bookmarks}
          bukhariBookmarks={bukhariBookmarks}
          script={userData.preferences.script}
          hasUnsavedChanges={hasUnsavedChanges}
          onOpenVerse={(surahNum, ayahNum) => openSurahAtAyah(surahNum, ayahNum, false)}
          onRemoveBookmark={handleRemoveBookmark}
          onOpenHadith={handleOpenBukhariHadith}
          onRemoveBukhariBookmark={handleRemoveBukhariBookmark}
          onBrowseSurahs={() => setActiveView('surahs')}
          onBrowseBukhari={() => setActiveView('bukhari')}
          onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
        />
      )}

      {activeView === 'notes' && (
        <NotesView
          notes={userData.notes}
          bukhariNotes={bukhariNotes}
          hasUnsavedChanges={hasUnsavedChanges}
          onOpenVerse={(surahNum, ayahNum) => openSurahAtAyah(surahNum, ayahNum, true)}
          onUpdateNote={handleUpdateNoteByKey}
          onDeleteNote={handleDeleteNote}
          onOpenHadith={handleOpenBukhariHadith}
          onUpdateBukhariNote={handleUpdateBukhariNote}
          onDeleteBukhariNote={handleDeleteBukhariNote}
          onBrowseSurahs={() => setActiveView('surahs')}
          onBrowseBukhari={() => setActiveView('bukhari')}
          onRequestSaveToDrive={() => setPendingDriveAction({ kind: 'save' })}
        />
      )}

      {/* Mandatory User Confirmation Dialog for all Google Drive Writes / Updates / Deletes */}
      <ConfirmDialog
        open={pendingDriveAction !== null}
        title={
          pendingDriveAction?.kind === 'delete-file'
            ? 'Delete Saved Drive File?'
            : driveMeta.fileId
              ? 'Update Google Drive Backup?'
              : 'Create Dedicated Drive Folder?'
        }
        description={
          pendingDriveAction?.kind === 'delete-file'
            ? `This will permanently delete "${DRIVE_DATA_FILE_NAME}" from your "${DRIVE_FOLDER_NAME}" folder in Google Drive. Your current session will remain open until you leave or sign out.`
            : driveMeta.fileId
              ? `Save your latest Quran reading position, bookmarks, reflection notes, and display preferences by updating "${DRIVE_DATA_FILE_NAME}" inside your dedicated Google Drive folder.`
              : `Create a separate "${DRIVE_FOLDER_NAME}" folder in your Google Drive and save "${DRIVE_DATA_FILE_NAME}" inside it.`
        }
        targetPath={`Google Drive / ${DRIVE_FOLDER_NAME} / ${DRIVE_DATA_FILE_NAME}`}
        details={
          pendingDriveAction?.kind === 'save'
            ? [
                userData.lastRead
                  ? `Quran last read: ${userData.lastRead.surahName} (${userData.lastRead.surahNumber}:${userData.lastRead.ayahNumber})`
                  : 'Quran last read: Not tracked yet',
                userData.bukhariLastRead
                  ? `Bukhari last read: Hadith #${userData.bukhariLastRead.hadithNumber} (${userData.bukhariLastRead.sectionTitle})`
                  : 'Bukhari last read: Not tracked yet',
                `Bookmarks: ${userData.bookmarks.length + bukhariBookmarks.length} saved · Notes: ${userData.notes.length + bukhariNotes.length} saved`,
                `Script & layout: ${userData.preferences.script === 'indopak' ? 'Indo-Pak' : 'Uthmani'} · ${
                  userData.preferences.readingMode === 'mushaf' ? 'Ruled Mushaf' : 'Study View'
                }`,
              ]
            : undefined
        }
        confirmLabel={
          pendingDriveAction?.kind === 'delete-file'
            ? 'Delete from Drive'
            : driveMeta.fileId
              ? 'Save to Drive'
              : 'Create Folder & Save'
        }
        destructive={pendingDriveAction?.kind === 'delete-file'}
        isSubmitting={isSyncingDrive}
        onConfirm={executeConfirmedDriveAction}
        onCancel={() => {
          if (!isSyncingDrive) setPendingDriveAction(null);
        }}
      />

      {/* Quiet Editorial Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-md border border-[#2F2B25] bg-[#1C1917] px-4 py-2.5 text-xs text-[#FBF9F5] shadow-lg dark:border-[#D9D0C1]/30 dark:bg-[#FBF9F5] dark:text-[#1C1917]"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
