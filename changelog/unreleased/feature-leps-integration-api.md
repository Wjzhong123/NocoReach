## Creator Workbench: a focused writing and review plugin

- Added the local `@nocoreach/app-plugin-creator` app plugin with a `创作台` menu, a project-scoped work list, a Markdown editor, and a version history viewer.
- Added `/api/creator/*` routes with authentication, project membership checks, optimistic locking, review status transitions, version snapshots, and AI assist gated on a configured default chat model.
- Added migrations for `nrCreatorWorks` and `nrCreatorVersions`, plus Chinese and English locale resources.
