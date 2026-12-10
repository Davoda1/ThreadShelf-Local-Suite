# ThreadShelf Local Suite

## User manual · public release 1.5.0

ThreadShelf Local Suite provides three separate desktop applications: **Local Reader**, **Local Analytics** and **Local Alternative**, plus a search-integration patch for **ThreadShelf 1.3.0, 1.4.1 and 1.5.0**. This manual covers the public 1.5.0 GUI builds. English control labels are used; changing an interface language does not translate archived conversations.

The suite is an independent project maintained by **davoda1**. The original [ThreadShelf server](https://github.com/ChrystianSchutz/ThreadShelf) is a separate upstream project. Obtain the server source there, then follow this manual if you need the suite’s search integration. The suite is not a fork of that repository and does not distribute a configured server installation.

## What changed in 1.5.0

Reader reconnects copies of the same server conversation when the server changes its provider metadata or the spelling of an export member. Import and merge retain conversations that exist only in the older collection, along with their bookmarks and reading positions. Read [server copies and collection identity](Reader/server.md) before cleaning up a collection.

Both readers display saved image groups at the message that requested them. Progress intervals, weighted segments, charts, checklists and nested layouts use the values in the export. An unavailable image retains its caption and source information. The code-copy and whole-message export actions preserve the source text. See [reading a conversation](Reader/reading.md) and [Alternative rendering](Alternative/03-Reading-and-Rendering.md).

Analytics reads Reader's committed local archive into a read-only capture. A refresh compares the logical records, and a disconnected capture can rebuild its own search index. The [Analytics source guide](Analytics/01-Sources.md) explains when to refresh and where the evidence comes from.

## Choose a starting point

| Your goal | Read this |
| --- | --- |
| Install a desktop application | [Installation and first session](Start/installation.md) |
| Decide which application fits your work | [Applications and data sources](Start/applications.md) |
| Import, organize and read an offline archive | [Reader](Reader/index.md) |
| Learn Reader search and optional meaning search | [Archive search](Reader/search.md), [Models](Reader/models.md) |
| Listen to a message or configure speech providers | [Reader Text-to-Speech](Reader/text-to-speech.md), [Alternative Text-to-Speech](Alternative/08-Text-to-Speech.md) |
| Explore local statistics and contributor evidence | [Analytics](Analytics/index.md) |
| Browse a live server with a focused reading workspace | [Alternative](Alternative/index.md) |
| Enable complete server search pagination | [Server patch and connection](Server/index.md) |
| Protect, move or restore an archive | [Data management](Data/index.md) |
| See the actual public interfaces | [Screenshot guides](Screenshots/index.md) |
| Diagnose a problem | [Troubleshooting](Reference/troubleshooting.md) |
| Build or publish the suite | [Developer and maintainer reference](Reference/development.md) |

## Reading this manual

The Gopher-style directory menus group related tasks into focused chapters. Parent links return to the enclosing topic. The document contents list jumps to a section, and the search index searches the documentation without sending a query to a server. Screenshots are local assets with captions; open them at their original size when inspecting a small control.

The built manual works offline. After extracting the Suite source archive, open `docs/index.html` inside the source folder. After extracting the 1.5.0 offline manual ZIP, open `ThreadShelf-Local-Suite-1.5.0-Manual/index.html`. The manual can also be served by an ordinary static HTTP server. Reading it does not open or change your application data.

Reader and Analytics preferences such as a palette normally require **Save settings** or **Save**. Alternative appearance and speech preferences save automatically; key actions use their own controls. Operations such as import, backup, moving records or refreshing a capture have their own action and confirmation rules. Closing Settings does not undo a completed database operation.

## Keep the application roles clear

Reader’s **Activity** and **Server Insights** views are built into Reader. They differ from the separate Local Analytics application. Alternative keeps reading preferences and server navigation state locally; it does not create Reader’s Local conversation database. Reader and Alternative can synthesize audio for existing messages; Analytics has no speech feature. None of the three desktop applications generates new AI answers.

Preserve your original provider exports, inspect import/capture diagnostics, check the selected source and filters before interpreting a result, and keep backups outside the active application profile. Use synthetic examples when reporting bugs. The screenshots in this manual contain invented demonstration conversations and metrics, not a private user archive.

[Suite repository and downloads](https://github.com/Davoda1/ThreadShelf-Local-Suite) · [Original ThreadShelf](https://github.com/ChrystianSchutz/ThreadShelf)
