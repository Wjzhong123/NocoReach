# Creator Workbench（创作工作台）开发蓝图 V1.0

## 1. 决策与边界

- 放弃改造或接入 CGOS 内容增长系统，直接在 NocoReach 内以 **App-local 插件**形式实现「创作工作台」。
- 保留现有未合并的只读 LEPS API 提交（`181b8310`），不回滚、不删除 CGOS 或 NocoReach 旧分支历史。
- 严格遵循 NocoReach 仓库自带的 NocoBase 3 规范：`pnpm create @nocobase/plugin` 脚手架、`defineClientPlugin` / `defineServerPlugin`、`defineAppRoutes`、`defineApiRoutes`、shadcn 组件。
- 包名 `@nocoreach/app-plugin-creator`（`private: true`），本地私有插件；本蓝图交付时仅落盘代码与本地 Docker 部署，不主动 `git commit` / `git push`。
- 代码注释、服务端错误 `message`、Changelog 一律英文；面向用户的文档与界面文案支持中文（`zh-CN`）与英文（`en-US`）。

## 2. 产品定位

创作工作台承接 NocoReach 的机会洞察与内容任务，提供聚焦的「公开链接选题拆解 → 写简报 → 列大纲 → AI 辅助成稿/改写/协作打磨 → 人工审校 → 版本回溯 → 短视频分镜与动效规划」闭环，并提供 Paperclip 风格的「调度台」视图聚合真实阶段、稿件队列、最近动作与关联 NocoReach 任务。协作打磨采用 doc-coauthoring 风格，选题拆解采用 OpenViking 风格，调度台采用 Paperclip 风格，视频模块采用 HyperFrames 风格的口播脚本/分镜结构与 Remotion 风格的文字卡、金句卡、数字滚动与动效层规划，均复用默认 Chat 模型与本插件内置规划器，**不安装或调用外部 Anthropic/OpenViking/Paperclip/HyperFrames/Remotion skill，也不直接渲染 MP4 视频或伪造渲染任务**。V1 不替代 NocoReach 的任务派发与多平台自动发布，只通过 `taskId` / `opportunityId` / `workId` 逻辑关联上游对象，避免跨表强耦合。

## 3. 数据模型（Migration）

迁移文件名与 `name` 全局唯一、自包含、不可变，不使用宿主外键，仅做逻辑关联：

1. `202612250101_creator_create_works` → Collection `nrCreatorWorks`
   - 主键与隔离：`id`（increments）、`projectId`（string(32)，非空，建索引）
   - 内容字段：`title`（string(255)，非空）、`format`（string(20)，默认 `article`，取值 `article|note|social`）、`language`（string(16)，默认 `zh-CN`）、`brief`（text）、`outline`（text）、`content`（text）
   - 来源关联：`opportunityId`（string(64)，可空）、`taskId`（string(64)，可空）
   - 状态与版本：`status`（string(32)，默认 `draft`，取值 `draft|review|approved|changes_requested|archived`）、`version`（integer，非空，默认 1，乐观锁）
   - 审核信息：`reviewNote`（text）、`reviewedBy`（string(64)）、`reviewedAt`（datetime，可空）
   - 审计字段：`createdBy`（string(64)，非空）、`createdAt`（datetime，非空）、`updatedAt`（datetime，非空）
   - 索引：`['projectId', 'status']`、`['projectId', 'updatedAt']`
2. `202612250102_creator_create_versions` → Collection `nrCreatorVersions`
   - `id`（increments）、`workId`（integer，非空，索引）、`projectId`（string(32)，非空）、`version`（integer，非空）
   - `title`（string(255)，非空）、`outline`（text）、`content`（text）、`note`（string(255)，版本说明）
   - `createdBy`（string(64)，非空）、`createdAt`（datetime，非空）
   - 唯一约束：`['workId', 'version']`
3. `202612250103_creator_create_link_analyses` → Collection `nrCreatorLinkAnalyses`
   - `id`（increments）、`projectId`（string(32)，非空，索引）、`url`（string(2048)，非空）、`sourceType`（string(32)，默认 `generic`，取值 `generic|website|douyin|xiaohongshu|youtube|bilibili`）、`status`（string(32)，默认 `completed`）
   - `analysis`（text，非空，Markdown 五段结构）、`inputChars`（integer，非空）、`outputChars`（integer，非空）
   - `modelService`（string(64)，非空）、`model`（string(128)，非空）、`createdBy`（string(64)，非空）、`createdAt`（datetime，非空）
   - 索引：`['projectId', 'createdAt']`
4. `202612250104_creator_create_video_plans` → Collection `nrCreatorVideoPlans`
   - 隔离与关联：`id`（increments）、`projectId`（string(32)，非空）、`workId`（string(64)，可空，引用已有稿件）、`taskId`（string(64)，可空）
   - 基础参数：`title`、`format='video'`、`language`、`stage`（`storyboard|captions|motion|review`）、`durationSec`（15–1800）、`ratio`（`9:16|16:9|1:1`）
   - 内容与规划 JSON：`script`（非空）、`storyboardJson`（场景数组：index/heading/durationSec/visual/narration/onScreenText/captionText/emphasisWords/motionHint/sourceLine）、`captionsJson`（时间段 + kind `hook|body|cta` + 强调词）、`motionJson`（layerKind `title-card|quote-card|kinetic-text|counter-card|closing-card` + transition/easing/safeArea）
   - 同步与来源：`scriptHash`（SHA-256，用于判断脚本修改后分镜/字幕/动效是否过期 `stale`）、`source`（`ai|manual|editor`）、`notes`、`modelService`、`model`
   - 审计与索引：`createdBy`、`createdAt`、`updatedAt`；索引 `['projectId', 'stage']`、`['projectId', 'updatedAt']`

## 4. 权限与隔离规则

每条 Server 路由独立安装 `authenticationToken.required()`，并在 Service 层执行以下校验（不依赖宿主私有模块）：

1. **成员身份**：查 `user` Collection（存在且 `disabledAt == null`），查 `authorizationPermissionSetAssignments`（`subjectType='user'`）获得权限集 key；`root` / `nr.admin` / `admin` 为管理员（`role='admin'`），其余 `nr.*` 或自定义权限集为成员（须进一步校验项目归属），无权限集或禁用用户拒绝访问（403 `CREATOR_MEMBERSHIP_REQUIRED`）。
2. **项目访问**：管理员可访问所有项目；普通成员必须在 `nrProjectMembers` 中存在 `(projectId, userId)` 记录，否则返回 403 `CREATOR_PROJECT_FORBIDDEN`。所有按 `id` 的操作同时校验记录的 `projectId` 属于调用者可见项目，防止跨项目越权（IDOR）。
3. **项目目录**：从 `nrSnapshots`（`key='project'` 或 `key LIKE 'project:%'`，`payload.id` / `payload.name`）读取项目列表，成员仅返回自己加入的项目。
4. **审核权限（canReview）**：`approve` 与 `requestChanges` 要求 `role='admin'` 或权限集含项目审核授权（V1 简化：管理员审核；普通成员可新建、编辑草稿、提交审核、重新打开退回稿件、恢复版本）。普通成员编辑 `approved` 稿件时自动退回 `draft` 并生成新版本。

## 5. HTTP API（命名空间 `creator`，全部挂在 `/api` 下）

| 方法  | 路径                            | 权限                                      | 说明与响应                                                                                                                                                                                                                                                    |
| ----- | ------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET   | `/creator/context?projectId=`   | 登录 + 项目成员                           | 返回 `{ data: { projectId, role, canReview, aiConfigured } }`                                                                                                                                                                                                 |
| GET   | `/creator/projects`             | 登录                                      | 返回调用者可见项目 `{ data, meta: { total } }`                                                                                                                                                                                                                |
| GET   | `/creator/works`                | 登录 + 项目成员                           | 分页列表 `projectId,status,q,page,pageSize`，`{ data, meta: { page, pageSize, total } }`                                                                                                                                                                      |
| POST  | `/creator/works`                | 登录 + 项目成员                           | 创建稿件（201 `{ data }`），写入 version=1 快照                                                                                                                                                                                                               |
| GET   | `/creator/works/:id`            | 登录 + 项目成员                           | 单篇详情 `{ data }`                                                                                                                                                                                                                                           |
| PATCH | `/creator/works/:id`            | 登录 + 项目成员                           | 更新标题/简报/大纲/正文，必须带 `expectedVersion`；冲突返回 409 `ABORTED` / `CREATOR_VERSION_CONFLICT`；正文或大纲变化时 `version+1` 并写快照                                                                                                                 |
| POST  | `/creator/works/:id/transition` | 登录 + 项目成员（审核动作需 `canReview`） | 状态机：`draft/changes_requested --submitReview--> review --approve--> approved`；`review --requestChanges--> changes_requested`；`review --reopen--> draft`（或 approved 撤回为 draft）；审核动作写 `reviewNote/reviewedBy/reviewedAt` 并 `version+1` 存快照 |
| GET   | `/creator/works/:id/versions`   | 登录 + 项目成员                           | 版本历史列表 `{ data, meta: { total } }`                                                                                                                                                                                                                      |
| POST  | `/creator/works/:id/restore`    | 登录 + 项目成员                           | 以指定历史版本内容生成新的 `version+1` 版本（非 `draft` 状态回到 `draft`），`note` 标记 `restore from vN`                                                                                                                                                     |
| POST  | `/creator/works/:id/ai`         | 登录 + 项目成员                           | `mode: outline                                                                                                                                                                                                                                                | draft | rewrite | coauthor`，调 `agentsToken` 模型网关生成文本，返回 `{ data: { mode, text } }`；不直接落库，前端预览确认后再走 PATCH 保存 |
| GET   | `/creator/link-analyses?projectId=` | 登录 + 项目成员                        | 返回当前项目的公开链接拆解历史 `{ data }` |
| GET   | `/creator/dispatch?projectId=`      | 登录 + 项目成员                           | 聚合真实选题拆解、稿件、版本快照与按 `taskId` 关联的任务 `{ data }`；不伪造成本、进度或后台执行数据 |
| POST  | `/creator/link-analyses`        | 登录 + 项目成员                           | `{ projectId, url }`，抓取公开页面文本并调用默认 Chat 模型生成 Markdown 五段拆解，落库返回 201 `{ data }`；抓取失败返回 409 `CREATOR_LINK_*` |
| GET   | `/creator/video-plans?projectId=&stage=&page=&pageSize=` | 登录 + 项目成员 | 分页返回视频方案 `{ data, meta }` |
| GET   | `/creator/video-plans/overview?projectId=` | 登录 + 项目成员 | 返回视频阶段统计、各阶段最新方案与最近方案管线状态 `{ data }` |
| POST  | `/creator/video-plans` | 登录 + 项目成员 | `{ projectId, title, script?, workId?, ratio?, durationSec?, generate?, instruction? }` 创建方案并生成初始分镜/字幕/动效规划，201 `{ data }` |
| GET   | `/creator/video-plans/:id` | 登录 + 项目成员 | 获取视频方案详情 `{ data }`（含 `stale` 与 `updatedAt`） |
| PATCH | `/creator/video-plans/:id` | 登录 + 项目成员 | 更新标题/阶段/脚本/分镜/字幕/动效，必须带 `expectedUpdatedAt`；冲突返回 409 `CREATOR_VERSION_CONFLICT` |
| POST  | `/creator/video-plans/:id/ai` | 登录 + 项目成员 + 已配置默认 Chat 模型 | `target: script\|storyboard\|captions\|motion` 或 `sceneIndex` 单镜重跑，带 `expectedUpdatedAt` 乐观锁，落库返回 `{ data }` |

- 所有输入使用 `z.strictObject` + `apiValidator`；所有响应为 `{ data }` / `{ data, meta }`；失败统一抛 `ApiError`（domain `creator`），路由通过 `router.onError((err, c) => apiErrorHandler(err, c))` 处理。
- 所有路由带完整 `describeRoute({ tags, summary, operationId, responses })`，满足 `/api/swagger/docs` 文档生成。
- **公开链接抓取与 SSRF 边界**：仅允许 `http/https` 公网地址；拒绝 `localhost`、内网 IPv4/IPv6、链路本地与元数据地址，DNS 全部解析结果均需为公网；手动跟随最多 3 次重定向并逐跳校验；响应体上限 300,000 bytes、文本上限 24,000 chars、超时 10s；仅支持 HTML/XHTML/纯文本/JSON；不抓取登录态、视频画面/音频或隐藏数据，不编造互动指标与评论。
- **AI 模型未配置**：检查 `agents.models.services.defaults()` 的 `effectiveChat`（或 `agents.models.services.list()` 是否无任何可用模型）；未配置时返回 `httpStatus: 409`（`status: 'FAILED_PRECONDITION'`，reason `CREATOR_MODEL_NOT_CONFIGURED`），**绝不伪造 AI 结果**。

## 6. 前端页面与交互

- 菜单入口：`/creator`，标题 key `navigation.creator`（中文「创作台」），图标 `PenLine`（lucide-react），`order: 3.1`（紧跟「任务」下方），`auth: 'required'`，`authz: 'skip'`（页面内自行做权限与项目门控，后端独立鉴权）。
- 详情页：`/creator/works/:id`（`parent: 'creator'` 或同级非菜单路由，`navigation` 省略，`authz: 'skip'`）。
- 调度台页：`/creator/dispatch`（路由名 `creator-dispatch`），显示四阶段卡片（选题拆解 / 撰写中 / 待审核 / 已通过）、稿件队列、最近真实动作（链接拆解 / 稿件更新 / 版本快照）与按 `taskId` 聚合的 NocoReach 任务；明确提示「仅展示本项目的真实记录，不伪造成本、进度或后台执行数据」；列表页提供「调度台」入口。
- 选题拆解页：`/creator/inspiration`（路由名 `creator-inspiration`），输入官网/抖音/小红书/YouTube/B站等公开链接，预览五段拆解并保留项目历史；列表页提供「选题拆解」入口。
- 视频方案列表页：`/creator/video`（路由名 `creator-video`），项目选择、制作阶段统计、方案列表与新建 Dialog（引用已有稿件 / 手工脚本 / AI 生成口播脚本，可选比例与时长）；顶部明确提示内置规划边界（不渲染 MP4、不调用外部 skill）；列表页提供「视频制作」入口。
- 视频方案详情页：`/creator/video/:id`（路由名 `creator-video-detail`），包含口播脚本、分镜场景、文字卡/金句卡、动效层四个 Tab；支持「按脚本重建分镜预览」本地预览后保存、整稿/整段 AI 生成（脚本/分镜/字幕/动效）与**单镜「单独重跑此镜」**（只替换该镜旁白/画面/动效提示并同步局部字幕/动效与脚本文本）；支持乐观锁冲突提示与重新加载最新版本。
- **列表页 `client/pages/creator-list-page.tsx`**：
  - 项目切换下拉（同步顶部选择器默认的 `localStorage['nocoreach:project']`），状态 Tab、关键词搜索、分页。
  - 新建稿件 Dialog：标题、内容形式（文章/短帖/社媒）、简报、可选关联 `taskId` / `opportunityId`。
- **编辑器页 `client/pages/creator-editor-page.tsx`**：
  - 返回列表、标题编辑、状态 Badge、版本号、脏检查保存按钮（409 冲突提示并提供「加载最新版本」）。
  - 状态流转按钮（提交审核 / 通过 / 退回修改（审核意见输入）/ 重新打开）；`taskId` 存在时提供跳转 `/actions/:taskId` 链接。
  - 左侧/主区：简报折叠框、大纲 Textarea、正文「编辑 / Markdown 预览」Tabs（`react-markdown` + `remark-gfm`）。
  - 右侧 AI 面板：生成大纲 / 生成初稿 / 协作打磨（doc-coauthoring 风格，只应用 `## Revised draft`，保留 `## Notes` 在结果预览中）/ 按指令改写，展示 AI 输出预览，用户点「应用」后才写入编辑器，再点保存落库；未配置模型时明确提示去「设置 → 模型服务」配置默认 Chat 模型。
  - 历史版本 Dialog：列出历史版本、时间、说明，支持一键恢复为新版本。
- 样式与组件：全部使用插件内 shadcn 组件（`button, card, input, textarea, select, tabs, badge, alert, separator, label, dialog`），导入路径统一使用相对路径 `.js`（不用 `#components` 别名，避免 vendor 拷贝丢失 `imports` 的问题），文案通过 `useTranslation()` + 12 个语言文件（`CreatorResource` 类型强制对齐）提供。

## 7. 测试与验收计划

1. **插件测试（`packages/app-plugin-creator/tests/`）**：
   - `tests/database/migrations.test.ts`：`validateMigrations` + 四个真实 migration 的 `describeMigration`（SQLite 实库 up/down/reapply + 字段断言）。
   - `tests/server/link-fetch.test.ts` 与 `tests/server/source-type.test.ts`：验证 SSRF 门禁（私网/本地/元数据地址与协议限制）及平台来源分类。
   - `tests/server/routes.test.ts`：真实测试库 + 真实 `Auth`（`getSession` 注入不同用户）+ `createRouter()`，覆盖匿名 401、无成员身份 403、非项目成员 403、CRUD 正常流程、乐观锁冲突 409、非法状态流转 409、审核权限 403、跨项目隔离 403、版本恢复、AI 未配置模型 409、doc-coauthoring 风格协作打磨、OpenViking 风格公开链接拆解与存储、调度台真实聚合与项目隔离、视频方案权限/模型门禁/乐观锁 409/单镜重跑/OpenAPI 校验。
   - `tests/server/service-provider.test.ts`：验证 `CreatorProvider` 单例绑定。
   - `tests/client/routes.test.ts` 验证 6 条路由声明；`tests/client/component.test.tsx` 验证列表页与权限提示；`tests/client/dispatch.test.tsx` 验证中文调度台、真实队列/动作/关联任务与不伪造数据文案；`tests/client/inspiration.test.tsx` 验证选题拆解中文页与历史记录；`tests/client/video.test.tsx` 验证视频列表中文/边界提示与详情页单镜重跑入口。
2. **宿主校验**：插件 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`（检查 `dist/database/migrations/*.js` 与 manifest）；根目录 `pnpm exec vitest run tests/logic/comment-language.test.ts tests/logic/changelog.test.ts`；新增根业务测试 `tests/nocoreach/creator-plugin.test.ts`。
3. **Docker 构建与部署**：
   - 构建自包含部署包：`pnpm build --target linux-x64 --node-version 24`，再 `docker build --platform linux/amd64 --build-arg DIST=prebuilt -t nocoreach-local:creator1 .`（失败则回退 `DIST=source`）。
   - 备份 Postgres（`pg_dump` 到 `var/nocoreach-local/backups/`），修改 `var/nocoreach-local/.env` 的 `NOCOREACH_IMAGE`，`docker compose -p nocoreach-local up -d`（不动 postgres 容器和其他容器，不执行 `down -v`）。
   - 确认迁移执行（必要时 `docker exec -u root -e HOME=/tmp ... node cli/index.js db apply --json`），`psql` 确认 `nrCreatorWorks`、`nrCreatorVersions`、`nrCreatorLinkAnalyses`、`nrCreatorVideoPlans` 表与 migration 记录。
4. **真实环境验收**：
   - `curl` 登录 `admin@example.com` 获取会话，验证 `/api/creator/*` 全链路。
   - Playwright 浏览器打开 `http://127.0.0.1:13010/creator`，截图验证菜单、中文文案、列表、新建、编辑保存、提交审核全链路无控制台错误。
   - 交付说明包含访问地址、账号密码位置、AI 配置说明与一键回滚方法（切回 `nocobase/nocoreach:latest`，新增表保留不影响官方镜像）。
