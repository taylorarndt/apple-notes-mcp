# Support

If something does not work, start with these checks:

1. Run `npm run build`.
2. Confirm Apple Notes is installed and signed into the accounts you expect.
3. Confirm the MCP host has macOS Automation permission to control Notes.
4. Call `notes_status`.
5. If Notes seems stuck after a failed AppleScript operation, quit and reopen Notes.

For bugs, open an issue and include:

- macOS version;
- Node.js version;
- MCP client;
- tool name and arguments;
- error output;
- whether direct AppleScript can list your Notes accounts.
