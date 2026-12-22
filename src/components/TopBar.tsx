import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  FolderOpen,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
  Trash2,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { AppView, DriveSyncMeta, ThemeMode } from '../types';
import { formatRelativeDate } from '../utils/arabic';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  user: User;
  driveMeta: DriveSyncMeta;
  hasUnsavedChanges: boolean;
  isSyncingDrive: boolean;
  onRequestSaveToDrive: () => void;
  onRefreshFromDrive: () => void;
  onRequestDeleteDriveFile: () => void;
  onSignOut: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  bookmarkCount: number;
  noteCount: number;
}

export function TopBar({
  activeView,
  onNavigate,
  user,
  driveMeta,
  hasUnsavedChanges,
  isSyncingDrive,
  onRequestSaveToDrive,
  onRefreshFromDrive,
  onRequestDeleteDriveFile,
  onSignOut,
  theme,
  onToggleTheme,
  bookmarkCount,
  noteCount,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'reader', label: 'Read' },
    { id: 'surahs', label: 'Surahs' },
    { id: 'bukhari', label: 'Bukhari' },
    { id: 'bookmarks', label: bookmarkCount > 0 ? `Bookmarks (${bookmarkCount})` : 'Bookmarks' },
    { id: 'notes', label: noteCount > 0 ? `Notes (${noteCount})` : 'Notes' },
  ];

  const folderUrl = driveMeta.folderId
    ? `https://drive.google.com/drive/folders/${driveMeta.folderId}`
    : 'https://drive.google.com/drive/my-drive';

  return (
    <header className="sticky top-0 z-30 border-b border-[#D9D0C1] bg-[#FBF9F5]/95 backdrop-blur-sm dark:border-[#2F2B25] dark:bg-[#1B1916]/95">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3 sm:px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('surahs')}
          className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] transition-colors hover:text-[#14532D] whitespace-nowrap shrink-0 dark:text-[#EBE6DC] dark:hover:text-[#4D9A73]"
        >
          Bayan
        </button>

        {/* Zone 2: 4 concise single-line text links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'text-[#14532D] dark:text-[#4D9A73]'
                    : 'text-[#676158] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:text-[#EBE6DC]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[13px] h-[2px] bg-[#14532D] dark:bg-[#4D9A73]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action (Google Drive sync & account popover) */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              hasUnsavedChanges
                ? 'bg-[#14532D] text-white hover:bg-[#0F3F22] dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]'
                : 'border border-[#D9D0C1] bg-[#F7F4EE] text-[#1C1917] hover:border-[#14532D]/50 dark:border-[#2F2B25] dark:bg-[#24211D] dark:text-[#EBE6DC] dark:hover:border-[#4D9A73]/60'
            }`}
          >
            <Cloud className="h-3.5 w-3.5 shrink-0" />
            <span>{hasUnsavedChanges ? 'Save to Drive' : 'Google Drive'}</span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-80 rounded-lg border border-[#D9D0C1] bg-[#FBF9F5] p-4 shadow-lg dark:border-[#2F2B25] dark:bg-[#1B1916]"
            >
              <div className="border-b border-[#D9D0C1]/80 pb-3 dark:border-[#2F2B25]">
                <p className="truncate text-sm font-semibold text-[#1C1917] dark:text-[#EBE6DC]">
                  {user.displayName || 'Signed in'}
                </p>
                <p className="truncate text-xs text-[#676158] dark:text-[#988F82]">{user.email}</p>
              </div>

              <div className="py-3 text-xs text-[#676158] dark:text-[#988F82] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span>Drive folder</span>
                  <span className="font-medium text-[#1C1917] dark:text-[#EBE6DC]">
                    {driveMeta.folderName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Sync state</span>
                  <span className="font-medium text-[#1C1917] dark:text-[#EBE6DC]">
                    {hasUnsavedChanges
                      ? 'Unsaved local changes'
                      : driveMeta.lastSyncedAt
                        ? `Saved ${formatRelativeDate(driveMeta.lastSyncedAt)}`
                        : 'Not saved yet'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[#D9D0C1]/80 pt-3 dark:border-[#2F2B25]">
                <button
                  type="button"
                  disabled={isSyncingDrive}
                  onClick={() => {
                    setMenuOpen(false);
                    onRequestSaveToDrive();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-md bg-[#14532D] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#0F3F22] disabled:opacity-60 dark:bg-[#3A7D5C] dark:hover:bg-[#4D9A73]"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>{driveMeta.fileId ? 'Save Changes to Drive' : 'Create Folder & Save'}</span>
                </button>

                <button
                  type="button"
                  disabled={isSyncingDrive}
                  onClick={() => {
                    setMenuOpen(false);
                    onRefreshFromDrive();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-[#44403C] transition-colors hover:bg-[#EBE6DF] disabled:opacity-60 dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncingDrive ? 'animate-spin' : ''}`} />
                  <span>Reload from Google Drive</span>
                </button>

                {driveMeta.folderId && (
                  <a
                    href={folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full items-center justify-between rounded-md px-3 py-2 text-xs text-[#44403C] transition-colors hover:bg-[#EBE6DF] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
                  >
                    <span className="flex items-center gap-2.5">
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Open Drive folder</span>
                    </span>
                    <ExternalLink className="h-3 w-3 opacity-60" />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onToggleTheme();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-[#44403C] transition-colors hover:bg-[#EBE6DF] dark:text-[#C8C0B4] dark:hover:bg-[#24211D]"
                >
                  {theme === 'parchment' ? (
                    <Moon className="h-3.5 w-3.5" />
                  ) : (
                    <Sun className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {theme === 'parchment' ? 'Switch to Night theme' : 'Switch to Parchment theme'}
                  </span>
                </button>

                {driveMeta.fileId && (
                  <button
                    type="button"
                    disabled={isSyncingDrive}
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestDeleteDriveFile();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-red-700 transition-colors hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete saved Drive file</span>
                  </button>
                )}

                <div className="border-t border-[#D9D0C1]/80 pt-1.5 dark:border-[#2F2B25]">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs text-[#676158] transition-colors hover:bg-[#EBE6DF] hover:text-[#1C1917] dark:text-[#988F82] dark:hover:bg-[#24211D] dark:hover:text-[#EBE6DC]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-around border-t border-[#D9D0C1]/70 px-2 py-1.5 dark:border-[#2F2B25]"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-2 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'text-[#14532D] underline underline-offset-4 dark:text-[#4D9A73]'
                  : 'text-[#676158] dark:text-[#988F82]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
