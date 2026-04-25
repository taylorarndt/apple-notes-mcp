# Security

## Supported Versions

This project is pre-1.0. Security fixes land on `main`.

## Reporting a Vulnerability

Please open a GitHub issue if the report does not contain sensitive personal data.

If your report includes private note contents, credentials, or other sensitive data, do not paste that into a public issue. Instead, describe the issue without private content and ask for a private contact path.

## Local Data Model

This MCP runs locally and talks to Apple Notes through macOS automation. It does not ship note contents to a server by itself.

The AI client you connect it to may receive note contents when you call tools such as `notes_search` with `includePlaintext`, or `notes_get`. Review your AI client's privacy model before exposing sensitive notes.

## Permissions

macOS controls access through Automation permissions. Only grant Notes automation permission to MCP hosts you trust.
