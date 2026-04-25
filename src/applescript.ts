import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export class AppleNotesError extends Error {
  constructor(message: string, readonly causeText?: string) {
    super(message);
    this.name = "AppleNotesError";
  }
}

export function asAppleScriptString(value: string): string {
  return `"${value
    .replaceAll("\\", "\\\\")
    .replaceAll('"', '\\"')
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")}"`;
}

export function basicPrelude(): string {
  return `
on jsonEscape(valueText)
  set valueText to valueText as text
  set valueText to my replaceText(valueText, "\\\\", "\\\\\\\\")
  set valueText to my replaceText(valueText, quote, "\\\\\\"")
  set valueText to my replaceText(valueText, return, "\\\\n")
  set valueText to my replaceText(valueText, linefeed, "\\\\n")
  set valueText to my replaceText(valueText, tab, "\\\\t")
  return valueText
end jsonEscape

on jsonString(valueText)
  if valueText is missing value then return "null"
  return "\\"" & my jsonEscape(valueText as text) & "\\""
end jsonString

on jsonBool(valueBool)
  if valueBool then return "true"
  return "false"
end jsonBool

on isoDate(valueDate)
  if valueDate is missing value then return ""
  set y to year of valueDate as integer
  set m to month of valueDate as integer
  set d to day of valueDate as integer
  set h to hours of valueDate as integer
  set mn to minutes of valueDate as integer
  set s to seconds of valueDate as integer
  return (y as text) & "-" & my pad2(m) & "-" & my pad2(d) & "T" & my pad2(h) & ":" & my pad2(mn) & ":" & my pad2(s)
end isoDate

on pad2(n)
  if n < 10 then return "0" & (n as text)
  return n as text
end pad2

on replaceText(sourceText, searchText, replacementText)
  set oldDelimiters to AppleScript's text item delimiters
  set AppleScript's text item delimiters to searchText
  set textItems to text items of sourceText
  set AppleScript's text item delimiters to replacementText
  set joinedText to textItems as text
  set AppleScript's text item delimiters to oldDelimiters
  return joinedText
end replaceText
`;
}

export function scriptPrelude(): string {
  return `${basicPrelude()}
on noteJson(n, includePlaintext, includeBody)
  tell application "Notes"
    set c to container of n
    set folderId to id of c
    set accountId to ""
    set accountName to ""
    repeat with candidateAccount in (get accounts)
      repeat with candidateFolder in (get folders of candidateAccount)
        if id of candidateFolder is folderId then
          set accountId to id of candidateAccount
          set accountName to name of candidateAccount
          exit repeat
        end if
      end repeat
      if accountId is not "" then exit repeat
    end repeat
    set payload to "{"
    set payload to payload & "\\"id\\":" & my jsonString(id of n)
    set payload to payload & ",\\"title\\":" & my jsonString(name of n)
    set payload to payload & ",\\"accountId\\":" & my jsonString(accountId)
    set payload to payload & ",\\"accountName\\":" & my jsonString(accountName)
    set payload to payload & ",\\"folderId\\":" & my jsonString(id of c)
    set payload to payload & ",\\"folderName\\":" & my jsonString(name of c)
    set payload to payload & ",\\"createdAt\\":null"
    set payload to payload & ",\\"modifiedAt\\":null"
    set payload to payload & ",\\"passwordProtected\\":false"
    set payload to payload & ",\\"shared\\":false"
    if includePlaintext then set payload to payload & ",\\"plaintext\\":" & my jsonString(plaintext of n)
    if includeBody then set payload to payload & ",\\"bodyHtml\\":" & my jsonString(body of n)
    set payload to payload & "}"
    return payload
  end tell
end noteJson

on findFolder(accountName, folderName, accountId, folderId)
  tell application "Notes"
    repeat with a in (get accounts)
      if (accountName is "" or name of a is accountName) and (accountId is "" or id of a is accountId) then
        repeat with f in (get folders of a)
          if (folderName is "" or name of f is folderName) and (folderId is "" or id of f is folderId) then return f
        end repeat
      end if
    end repeat
  end tell
  error "Folder not found. Provide a valid accountName/folderName or accountId/folderId."
end findFolder

on findNote(noteId, titleText, accountName, folderName)
  tell application "Notes"
    repeat with n in (get notes)
      set c to container of n
      set folderId to id of c
      set owningAccountName to ""
      repeat with candidateAccount in (get accounts)
        repeat with candidateFolder in (get folders of candidateAccount)
          if id of candidateFolder is folderId then
            set owningAccountName to name of candidateAccount
            exit repeat
          end if
        end repeat
        if owningAccountName is not "" then exit repeat
      end repeat
      if (noteId is "" or id of n is noteId) and (titleText is "" or name of n is titleText) and (accountName is "" or owningAccountName is accountName) and (folderName is "" or name of c is folderName) then return n
    end repeat
  end tell
  error "Note not found. Provide noteId when possible; title matching requires an exact title."
end findNote

`;
}

export async function runAppleScript<T>(script: string): Promise<T> {
  try {
    const args = script
      .split("\n")
      .flatMap((line) => ["-e", line]);
    const { stdout } = await execFileAsync("osascript", args, {
      maxBuffer: 25 * 1024 * 1024,
    });
    const trimmed = stdout.trim();
    return trimmed ? (JSON.parse(trimmed) as T) : (null as T);
  } catch (error) {
    const causeText =
      error instanceof Error
        ? "stderr" in error && typeof error.stderr === "string"
          ? error.stderr
          : error.message
        : String(error);
    throw new AppleNotesError(
      "Apple Notes automation failed. Make sure this MCP server has Automation permission for Notes in macOS Privacy & Security settings.",
      causeText,
    );
  }
}
