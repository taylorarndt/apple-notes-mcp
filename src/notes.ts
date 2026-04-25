import { asAppleScriptString, runAppleScript, scriptPrelude } from "./applescript.js";
import type { FolderLookup, NoteLookup, NoteSummary, NotesAccount, NotesFolder, NotesStatus } from "./types.js";

function filterClause(accountName?: string, folderName?: string): string {
  const checks = [];
  if (accountName) checks.push(`owningAccountName is ${asAppleScriptString(accountName)}`);
  if (folderName) checks.push(`name of c is ${asAppleScriptString(folderName)}`);
  return checks.length ? `if ${checks.join(" and ")} then` : "if true then";
}

function lookupArgs(lookup: NoteLookup): string {
  return [
    asAppleScriptString(lookup.noteId ?? ""),
    asAppleScriptString(lookup.title ?? ""),
    asAppleScriptString(lookup.accountName ?? ""),
    asAppleScriptString(lookup.folderName ?? ""),
  ].join(", ");
}

function folderArgs(lookup: FolderLookup): string {
  return [
    asAppleScriptString(lookup.accountName ?? ""),
    asAppleScriptString(lookup.folderName ?? ""),
    asAppleScriptString(lookup.accountId ?? ""),
    asAppleScriptString(lookup.folderId ?? ""),
  ].join(", ");
}

export async function getStatus(): Promise<NotesStatus> {
  return runAppleScript<NotesStatus>(`
tell application "Notes"
  set payload to "{\\"ok\\":true,\\"appName\\":\\"" & name & "\\",\\"accountCount\\":" & ((count of accounts) as text) & ",\\"notesCount\\":" & ((count of notes) as text) & ",\\"message\\":\\"Apple Notes automation is available\\"}"
end tell
return payload`);
}

export async function listAccounts(): Promise<NotesAccount[]> {
  return runAppleScript<NotesAccount[]>(`
tell application "Notes"
  set payload to "["
  set firstItem to true
  repeat with a in accounts
    if firstItem then
      set firstItem to false
    else
      set payload to payload & ","
    end if
    set payload to payload & "{\\"id\\":\\"" & id of a & "\\",\\"name\\":\\"" & name of a & "\\"}"
  end repeat
  set payload to payload & "]"
end tell
return payload`);
}

export async function listFolders(accountName?: string): Promise<NotesFolder[]> {
  const accountFilter = accountName ? `if name of a is ${asAppleScriptString(accountName)} then` : "if true then";
  return runAppleScript<NotesFolder[]>(`
tell application "Notes"
  set payload to "["
  set firstItem to true
  repeat with a in accounts
    ${accountFilter}
      repeat with f in folders of a
        if firstItem then
          set firstItem to false
        else
          set payload to payload & ","
        end if
        set payload to payload & "{\\"id\\":\\"" & id of f & "\\",\\"name\\":\\"" & name of f & "\\",\\"accountId\\":\\"" & id of a & "\\",\\"accountName\\":\\"" & name of a & "\\"}"
      end repeat
    end if
  end repeat
  set payload to payload & "]"
end tell
return payload`);
}

export async function searchNotes(options: {
  query?: string;
  accountName?: string;
  folderName?: string;
  limit: number;
  includePlaintext: boolean;
  includeBodyHtml: boolean;
  includeRecentlyDeleted?: boolean;
}): Promise<NoteSummary[]> {
  const query = options.query?.trim();
  const hasQuery = query ? "true" : "false";
  const queryText = asAppleScriptString(query ?? "");
  return runAppleScript<NoteSummary[]>(`${scriptPrelude()}
tell application "Notes"
  set payload to "["
  set firstItem to true
  set matchCount to 0
  repeat with n in (get notes)
    set c to container of n
    set folderId to id of c
    set owningAccountName to ""
    repeat with candidateAccount in accounts
      repeat with candidateFolder in folders of candidateAccount
        if id of candidateFolder is folderId then
          set owningAccountName to name of candidateAccount
          exit repeat
        end if
      end repeat
      if owningAccountName is not "" then exit repeat
    end repeat
    if ${options.includeRecentlyDeleted ? "true" : "false"} or name of c is not "Recently Deleted" then
      ${filterClause(options.accountName, options.folderName)}
        set haystack to ((name of n) & return & (plaintext of n)) as text
        ignoring case
          set isMatch to (${hasQuery} is false or haystack contains ${queryText})
        end ignoring
        if isMatch then
          if firstItem then
            set firstItem to false
          else
            set payload to payload & ","
          end if
          set payload to payload & my noteJson(n, ${options.includePlaintext ? "true" : "false"}, ${options.includeBodyHtml ? "true" : "false"})
          set matchCount to matchCount + 1
          if matchCount >= ${options.limit} then exit repeat
        end if
      end if
    end if
  end repeat
  set payload to payload & "]"
end tell
return payload`);
}

export async function getNote(lookup: NoteLookup): Promise<NoteSummary> {
  return runAppleScript<NoteSummary>(`${scriptPrelude()}
set n to my findNote(${lookupArgs(lookup)})
return my noteJson(n, true, true)`);
}

export async function createNote(options: {
  title: string;
  bodyHtml: string;
  accountName?: string;
  folderName?: string;
  accountId?: string;
  folderId?: string;
}): Promise<NoteSummary> {
  return runAppleScript<NoteSummary>(`${scriptPrelude()}
set targetFolder to my findFolder(${folderArgs(options)})
tell application "Notes"
  set n to make new note at targetFolder with properties {name:${asAppleScriptString(options.title)}, body:${asAppleScriptString(options.bodyHtml)}}
end tell
return my noteJson(n, true, true)`);
}

export async function updateNote(options: {
  lookup: NoteLookup;
  title?: string;
  bodyHtml?: string;
}): Promise<NoteSummary> {
  const updates = [];
  if (options.title !== undefined) updates.push(`set name of n to ${asAppleScriptString(options.title)}`);
  if (options.bodyHtml !== undefined) updates.push(`set body of n to ${asAppleScriptString(options.bodyHtml)}`);
  if (!updates.length) throw new Error("updateNote requires title or bodyHtml.");

  return runAppleScript<NoteSummary>(`${scriptPrelude()}
set n to my findNote(${lookupArgs(options.lookup)})
tell application "Notes"
  ${updates.join("\n  ")}
end tell
return my noteJson(n, true, true)`);
}

export async function moveNote(options: {
  lookup: NoteLookup;
  destination: FolderLookup;
  dryRun: boolean;
}): Promise<{ dryRun: boolean; note: NoteSummary; destination: NotesFolder; moved: boolean }> {
  return runAppleScript(`${scriptPrelude()}
set n to my findNote(${lookupArgs(options.lookup)})
set targetFolder to my findFolder(${folderArgs(options.destination)})
tell application "Notes"
  set sourceFolder to container of n
  set sourceFolderId to id of sourceFolder
  set sourceAccountId to ""
  set targetFolderId to id of targetFolder
  set targetAccountId to ""
  set targetAccountName to ""
  repeat with candidateAccount in accounts
    repeat with candidateFolder in folders of candidateAccount
      if id of candidateFolder is sourceFolderId then
        set sourceAccountId to id of candidateAccount
      end if
      if id of candidateFolder is targetFolderId then
        set targetAccountId to id of candidateAccount
        set targetAccountName to name of candidateAccount
      end if
    end repeat
    if sourceAccountId is not "" and targetAccountId is not "" then exit repeat
  end repeat
  set destJson to "{\\"id\\":" & my jsonString(id of targetFolder) & ",\\"name\\":" & my jsonString(name of targetFolder) & ",\\"accountId\\":" & my jsonString(targetAccountId) & ",\\"accountName\\":" & my jsonString(targetAccountName) & "}"
  set resultNote to n
  if ${options.dryRun ? "false" : "true"} then
    if sourceAccountId is targetAccountId then
      move n to targetFolder
      set resultNote to n
    else
      set originalBody to body of n
      set resultNote to make new note at targetFolder with properties {body:originalBody}
      delete n
    end if
  end if
end tell
set payload to "{\\"dryRun\\":${options.dryRun ? "true" : "false"},\\"note\\":" & my noteJson(resultNote, true, false) & ",\\"destination\\":" & destJson & ",\\"moved\\":${options.dryRun ? "false" : "true"}}"
return payload`);
}

export async function deleteNote(lookup: NoteLookup, dryRun: boolean): Promise<{ dryRun: boolean; note: NoteSummary; deleted: boolean }> {
  return runAppleScript(`${scriptPrelude()}
set n to my findNote(${lookupArgs(lookup)})
set notePayload to my noteJson(n, true, false)
tell application "Notes"
  if ${dryRun ? "false" : "true"} then delete n
end tell
return "{\\"dryRun\\":${dryRun ? "true" : "false"},\\"note\\":" & notePayload & ",\\"deleted\\":${dryRun ? "false" : "true"}}"`);
}

export async function createFolder(options: { name: string; accountName?: string; accountId?: string }): Promise<NotesFolder> {
  const accountName = asAppleScriptString(options.accountName ?? "");
  const accountId = asAppleScriptString(options.accountId ?? "");
  return runAppleScript<NotesFolder>(`${scriptPrelude()}
tell application "Notes"
  set targetAccount to missing value
  repeat with a in accounts
    if (${accountName} is "" or name of a is ${accountName}) and (${accountId} is "" or id of a is ${accountId}) then
      set targetAccount to a
      exit repeat
    end if
  end repeat
  if targetAccount is missing value then error "Account not found."
  set f to make new folder at targetAccount with properties {name:${asAppleScriptString(options.name)}}
  set payload to "{\\"id\\":" & my jsonString(id of f) & ",\\"name\\":" & my jsonString(name of f) & ",\\"accountId\\":" & my jsonString(id of targetAccount) & ",\\"accountName\\":" & my jsonString(name of targetAccount) & "}"
end tell
return payload`);
}
