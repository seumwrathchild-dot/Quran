import {
  BayanUserData,
  DEFAULT_PREFERENCES,
  DriveSyncMeta,
  EMPTY_USER_DATA,
} from '../types';

export const DRIVE_FOLDER_NAME = 'Bayan Quran Reader';
export const DRIVE_DATA_FILE_NAME = 'bayan-reading-data.json';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveAuthExpiredError extends Error {
  constructor() {
    super('Your Google Drive session has expired. Please sign in again to continue syncing.');
    this.name = 'DriveAuthExpiredError';
  }
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new DriveAuthExpiredError();
  }
  return res;
}

function normalizeUserData(raw: unknown): BayanUserData {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_USER_DATA, preferences: { ...DEFAULT_PREFERENCES } };
  }
  const obj = raw as Partial<BayanUserData>;
  return {
    schemaVersion: 1,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    lastRead: obj.lastRead && typeof obj.lastRead.surahNumber === 'number' ? obj.lastRead : null,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(obj.preferences ?? {}),
    },
    bookmarks: Array.isArray(obj.bookmarks) ? obj.bookmarks : [],
    notes: Array.isArray(obj.notes) ? obj.notes : [],
    bukhariLastRead:
      obj.bukhariLastRead &&
      typeof obj.bukhariLastRead.sectionNumber === 'number' &&
      typeof obj.bukhariLastRead.hadithNumber === 'number'
        ? obj.bukhariLastRead
        : null,
    bukhariBookmarks: Array.isArray(obj.bukhariBookmarks) ? obj.bukhariBookmarks : [],
    bukhariNotes: Array.isArray(obj.bukhariNotes) ? obj.bukhariNotes : [],
  };
}

async function findFolderId(accessToken: string): Promise<string | null> {
  const query = `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id, name, modifiedTime)',
    spaces: 'drive',
    pageSize: '5',
  });

  const res = await driveFetch(`${DRIVE_FILES_API}?${params.toString()}`, accessToken);
  if (!res.ok) {
    throw new Error(`Unable to inspect your Google Drive folder (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  return json.files?.[0]?.id ?? null;
}

async function findDataFile(
  accessToken: string,
  folderId: string
): Promise<{ id: string; modifiedTime?: string } | null> {
  const query = `'${folderId}' in parents and name = '${DRIVE_DATA_FILE_NAME}' and trashed = false`;
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id, name, modifiedTime)',
    spaces: 'drive',
    pageSize: '5',
  });

  const res = await driveFetch(`${DRIVE_FILES_API}?${params.toString()}`, accessToken);
  if (!res.ok) {
    throw new Error(`Unable to read files inside "${DRIVE_FOLDER_NAME}" (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as {
    files?: Array<{ id: string; name: string; modifiedTime?: string }>;
  };
  return json.files?.[0] ?? null;
}

/**
 * Read-only lookup: finds the dedicated "Bayan Quran Reader" folder and loads
 * bayan-reading-data.json if present. Never creates or mutates Drive files.
 */
export async function loadFromDrive(accessToken: string): Promise<{
  data: BayanUserData | null;
  meta: DriveSyncMeta;
}> {
  const folderId = await findFolderId(accessToken);
  if (!folderId) {
    return {
      data: null,
      meta: {
        folderId: null,
        folderName: DRIVE_FOLDER_NAME,
        fileId: null,
        fileName: DRIVE_DATA_FILE_NAME,
        lastSyncedAt: null,
      },
    };
  }

  const file = await findDataFile(accessToken, folderId);
  if (!file) {
    return {
      data: null,
      meta: {
        folderId,
        folderName: DRIVE_FOLDER_NAME,
        fileId: null,
        fileName: DRIVE_DATA_FILE_NAME,
        lastSyncedAt: null,
      },
    };
  }

  const contentRes = await driveFetch(`${DRIVE_FILES_API}/${file.id}?alt=media`, accessToken);
  if (!contentRes.ok) {
    throw new Error(`Unable to download your saved Quran progress (HTTP ${contentRes.status}).`);
  }

  const rawJson = (await contentRes.json()) as unknown;
  const normalized = normalizeUserData(rawJson);

  return {
    data: normalized,
    meta: {
      folderId,
      folderName: DRIVE_FOLDER_NAME,
      fileId: file.id,
      fileName: DRIVE_DATA_FILE_NAME,
      lastSyncedAt: file.modifiedTime ?? normalized.updatedAt,
    },
  };
}

/**
 * Mutating operation — MUST ONLY be called after explicit user confirmation in ConfirmDialog.
 * Creates the dedicated "Bayan Quran Reader" folder if needed and creates/updates bayan-reading-data.json.
 */
export async function saveToDrive(
  accessToken: string,
  payload: BayanUserData,
  currentMeta: DriveSyncMeta
): Promise<DriveSyncMeta> {
  const stampedPayload: BayanUserData = {
    ...payload,
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
  };

  let folderId = currentMeta.folderId;
  if (!folderId) {
    folderId = await findFolderId(accessToken);
  }
  if (!folderId) {
    const createFolderRes = await driveFetch(`${DRIVE_FILES_API}?fields=id,name`, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    if (!createFolderRes.ok) {
      throw new Error(`Could not create folder "${DRIVE_FOLDER_NAME}" (HTTP ${createFolderRes.status}).`);
    }
    const created = (await createFolderRes.json()) as { id: string };
    folderId = created.id;
  }

  let fileId = currentMeta.fileId;
  if (!fileId) {
    const existing = await findDataFile(accessToken, folderId);
    fileId = existing?.id ?? null;
  }

  const jsonBody = JSON.stringify(stampedPayload, null, 2);

  if (!fileId) {
    const boundary = `bayan_boundary_${Date.now()}`;
    const metadata = JSON.stringify({
      name: DRIVE_DATA_FILE_NAME,
      mimeType: 'application/json',
      parents: [folderId],
    });
    const multipartBody = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      metadata,
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      jsonBody,
      `--${boundary}--`,
    ].join('\r\n');

    const createFileRes = await driveFetch(
      `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,modifiedTime`,
      accessToken,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      }
    );
    if (!createFileRes.ok) {
      throw new Error(`Could not create "${DRIVE_DATA_FILE_NAME}" in Google Drive (HTTP ${createFileRes.status}).`);
    }
    const createdFile = (await createFileRes.json()) as { id: string; modifiedTime?: string };
    return {
      folderId,
      folderName: DRIVE_FOLDER_NAME,
      fileId: createdFile.id,
      fileName: DRIVE_DATA_FILE_NAME,
      lastSyncedAt: createdFile.modifiedTime ?? stampedPayload.updatedAt,
    };
  }

  const updateRes = await driveFetch(
    `${DRIVE_UPLOAD_API}/${fileId}?uploadType=media&fields=id,modifiedTime`,
    accessToken,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: jsonBody,
    }
  );
  if (!updateRes.ok) {
    throw new Error(`Could not update "${DRIVE_DATA_FILE_NAME}" in Google Drive (HTTP ${updateRes.status}).`);
  }
  const updatedFile = (await updateRes.json()) as { id: string; modifiedTime?: string };
  return {
    folderId,
    folderName: DRIVE_FOLDER_NAME,
    fileId: updatedFile.id,
    fileName: DRIVE_DATA_FILE_NAME,
    lastSyncedAt: updatedFile.modifiedTime ?? stampedPayload.updatedAt,
  };
}

/**
 * Destructive operation — MUST ONLY be called after explicit user confirmation in ConfirmDialog.
 * Deletes bayan-reading-data.json from the "Bayan Quran Reader" folder.
 */
export async function deleteDriveDataFile(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(`${DRIVE_FILES_API}/${fileId}`, accessToken, {
    method: 'DELETE',
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Could not delete "${DRIVE_DATA_FILE_NAME}" from Google Drive (HTTP ${res.status}).`);
  }
}
