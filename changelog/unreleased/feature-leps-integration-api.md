## Creator Workbench: a focused writing and review plugin

- Added the local `@nocoreach/app-plugin-creator` app plugin with a `创作台` menu, a project-scoped work list, a Markdown editor, and a version history viewer.
- Added `/api/creator/*` routes with authentication, project membership checks, optimistic locking, review status transitions, version snapshots, and AI assist gated on a configured default chat model.
- Added migrations for `nrCreatorWorks` and `nrCreatorVersions`, plus Chinese and English locale resources.
- Added OpenViking-style public link analysis (SSRF-guarded fetch plus five-section AI teardown stored in `nrCreatorLinkAnalyses`) and a Paperclip-style dispatch view aggregating real project stages, work queues, activity records, and linked tasks without fabricating cost or progress metrics.
- Added HyperFrames-style video script and storyboard planning with per-scene AI regeneration and Remotion-style caption and motion-layer planning in `nrCreatorVideoPlans`, including optimistic locking and explicit non-MP4 scope messaging; external skills and real video rendering are not invoked.

