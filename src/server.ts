import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  createFolder,
  createNote,
  deleteNote,
  getNote,
  getStatus,
  listAccounts,
  listFolders,
  moveNote,
  searchNotes,
  updateNote,
} from "./notes.js";

const readOnly = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
};

const writeTool = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

const destructiveTool = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: false,
};

const noteLookupSchema = {
  noteId: z.string().optional().describe("Stable Apple Notes note ID. Prefer this over title."),
  title: z.string().optional().describe("Exact note title. Use with accountName/folderName when noteId is unknown."),
  accountName: z.string().optional().describe("Account name used to disambiguate title lookup."),
  folderName: z.string().optional().describe("Folder name used to disambiguate title lookup."),
};

const folderLookupSchema = {
  accountName: z.string().optional().describe("Destination account name, for example iCloud."),
  folderName: z.string().optional().describe("Destination folder name."),
  accountId: z.string().optional().describe("Stable Apple Notes account ID."),
  folderId: z.string().optional().describe("Stable Apple Notes folder ID."),
};

function jsonContent(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

export function createServer(): McpServer {
  const server = new McpServer({
    name: "apple-notes",
    version: "0.1.0",
  });

  server.tool(
    "notes_status",
    "Check whether Apple Notes automation is available and return account/note counts.",
    {},
    readOnly,
    async () => jsonContent(await getStatus()),
  );

  server.tool(
    "notes_list_accounts",
    "List Apple Notes accounts available to the current macOS user.",
    {},
    readOnly,
    async () => jsonContent(await listAccounts()),
  );

  server.tool(
    "notes_list_folders",
    "List Apple Notes folders, optionally scoped to one account.",
    {
      accountName: z.string().optional().describe("Optional exact account name to filter folders."),
    },
    readOnly,
    async ({ accountName }) => jsonContent(await listFolders(accountName)),
  );

  server.tool(
    "notes_search",
    "Search Apple Notes by title and plaintext body. Returns stable IDs for follow-up read, update, move, and delete tools.",
    {
      query: z.string().optional().describe("Case-insensitive text to search in note title and plaintext."),
      accountName: z.string().optional().describe("Optional exact account name filter."),
      folderName: z.string().optional().describe("Optional exact folder name filter."),
      limit: z.number().int().min(1).max(200).default(25).describe("Maximum notes to return."),
      includePlaintext: z.boolean().default(false).describe("Include plaintext body in each result."),
      includeBodyHtml: z.boolean().default(false).describe("Include Notes HTML body in each result."),
      includeRecentlyDeleted: z.boolean().default(false).describe("Include notes in Recently Deleted folders."),
    },
    readOnly,
    async (args) => jsonContent(await searchNotes(args)),
  );

  server.tool(
    "notes_get",
    "Read a full Apple Note, including plaintext and HTML body.",
    noteLookupSchema,
    readOnly,
    async (args) => jsonContent(await getNote(args)),
  );

  server.tool(
    "notes_create",
    "Create a new Apple Note in a target folder. bodyHtml should be valid lightweight HTML such as div, p, ul, ol, li, h1-h3.",
    {
      title: z.string().min(1).describe("Note title."),
      bodyHtml: z.string().min(1).describe("Note body as HTML."),
      ...folderLookupSchema,
    },
    writeTool,
    async (args) => jsonContent(await createNote(args)),
  );

  server.tool(
    "notes_update",
    "Update a note title and/or HTML body. Prefer noteId lookup for correctness.",
    {
      noteId: z.string().optional().describe("Stable Apple Notes note ID. Prefer this over title."),
      currentTitle: z.string().optional().describe("Exact current title, only used when noteId is unknown."),
      accountName: z.string().optional().describe("Account name used to disambiguate title lookup."),
      folderName: z.string().optional().describe("Folder name used to disambiguate title lookup."),
      newTitle: z.string().optional().describe("New note title."),
      bodyHtml: z.string().optional().describe("Replacement note body as HTML."),
    },
    writeTool,
    async ({ noteId, currentTitle, accountName, folderName, newTitle, bodyHtml }) =>
      jsonContent(
        await updateNote({
          lookup: { noteId, title: currentTitle, accountName, folderName },
          title: newTitle,
          bodyHtml,
        }),
      ),
  );

  server.tool(
    "notes_move",
    "Move a note to another folder, including folders in another account. Defaults to dryRun=true so clients can verify the resolved note and destination before moving.",
    {
      ...noteLookupSchema,
      destinationAccountName: z.string().optional().describe("Destination account name."),
      destinationFolderName: z.string().optional().describe("Destination folder name."),
      destinationAccountId: z.string().optional().describe("Destination account ID."),
      destinationFolderId: z.string().optional().describe("Destination folder ID."),
      dryRun: z.boolean().default(true).describe("When true, resolve note and destination without moving."),
    },
    destructiveTool,
    async (args) =>
      jsonContent(
        await moveNote({
          lookup: {
            noteId: args.noteId,
            title: args.title,
            accountName: args.accountName,
            folderName: args.folderName,
          },
          destination: {
            accountName: args.destinationAccountName,
            folderName: args.destinationFolderName,
            accountId: args.destinationAccountId,
            folderId: args.destinationFolderId,
          },
          dryRun: args.dryRun,
        }),
      ),
  );

  server.tool(
    "notes_delete",
    "Delete an Apple Note. Defaults to dryRun=true so clients can verify the resolved note before deletion.",
    {
      ...noteLookupSchema,
      dryRun: z.boolean().default(true).describe("When true, resolve the note without deleting it."),
    },
    destructiveTool,
    async ({ dryRun, ...lookup }) => jsonContent(await deleteNote(lookup, dryRun)),
  );

  server.tool(
    "notes_create_folder",
    "Create a folder in an Apple Notes account.",
    {
      name: z.string().min(1).describe("New folder name."),
      accountName: z.string().optional().describe("Target account name."),
      accountId: z.string().optional().describe("Target account ID."),
    },
    writeTool,
    async (args) => jsonContent(await createFolder(args)),
  );

  return server;
}
