# AutoOffer Markdown RAG Knowledge Base

Drop domain `.md` documents into this directory (or configure `AI_KB_EXTERNAL_DIR` to point to an external folder of `.md` files).

On startup (or via the admin reindex endpoint in Phase 2), `MarkdownKbIngestionService` scans all `*.md` files (excluding `README.md`), splits sections by Markdown headings (`#`, `##`, `###`) into overlapping chunks (`maxChunkChars = 1200`, `overlapChars = 150`), tracks changes via SHA-256, and persists documents and chunks into `autooffer.ai_kb_documents` and `autooffer.ai_kb_chunks`.

Recommended category filename prefixes:
- `ats-*` or `*resume*` -> `ats_cv`
- `*letter*` -> `cover_letter`
- `*selector*` or `*dom*` -> `selectors`
- `*match*` -> `matching`
- `*market*` or `*salary*` -> `market`
