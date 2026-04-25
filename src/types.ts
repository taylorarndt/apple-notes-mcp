export type NotesAccount = {
  id: string;
  name: string;
};

export type NotesFolder = {
  id: string;
  name: string;
  accountId: string;
  accountName: string;
};

export type NoteSummary = {
  id: string;
  title: string;
  accountId: string;
  accountName: string;
  folderId: string;
  folderName: string;
  createdAt: string | null;
  modifiedAt: string | null;
  passwordProtected: boolean;
  shared: boolean;
  plaintext?: string;
  bodyHtml?: string;
};

export type NoteLookup = {
  noteId?: string;
  title?: string;
  accountName?: string;
  folderName?: string;
};

export type FolderLookup = {
  accountName?: string;
  folderName?: string;
  accountId?: string;
  folderId?: string;
};

export type NotesStatus = {
  ok: boolean;
  appName?: string;
  accountCount?: number;
  notesCount?: number;
  message: string;
};
