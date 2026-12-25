# NocoReach + Creator Workbench 首投部署说明（K8 主机）

## 1. 首投范围与隔离原则

本说明用于把 **NocoReach + Creator Workbench（创作台）MVP** 投到 K8 服务器。当前主机是 Docker Compose 风格部署（`one@192.168.1.210`，无 `kubectl`），因此用独立 compose project `nocoreach-prod`、独立目录、独立端口、独立 Postgres 数据目录，与现有服务完全隔离。

- 首投包含：官方 NocoReach 基座 + 本地插件 `@nocoreach/app-plugin-creator`（`/creator` 创作台）。
- 首投已包含（内置等价能力，非外部 skill 安装）：doc-coauthoring 风格「协作打磨」、OpenViking 风格「选题拆解」（公开链接抓取 + SSRF 门禁 + 默认 Chat 模型五段拆解）、Paperclip 风格「调度台」（仅聚合真实记录，不伪造成本/进度/后台执行）与 HyperFrames + Remotion 风格「视频制作」规划（口播脚本/分镜/单镜重跑 + 文字卡/金句卡/数字滚动/动效层 JSON 规划）。
- 首投不包含：外部 OpenViking、doc-coauthoring、Paperclip、HyperFrames、Remotion skill 安装包本体、真实 MP4 视频渲染与 Popost 外部多平台自动发布集成（作为 V2 可选扩展）。
- 绝不触碰主机现有 `nocobase`、`nocobase-db`、`yuanshanru-leps-preview` 容器与数据。
- 本地 `13010` 是演示/验收实例，带 `APP_SAMPLE_DATA=true` 与示例项目；**不要把 13010 的数据库复制到 K8**。

## 2. 镜像构建与传输

在代码目录（例如 `/Users/mac/内容运营中心/var/audits/NocoReach`）：

```bash
pnpm build --target linux-x64 --node-version 24
docker build --platform linux/amd64 --build-arg DIST=prebuilt -t nocoreach-creator:20261225-k8 .
```

产物检查：

```bash
cat dist/package.json | grep -A6 buildTarget
# platform=linux, arch=x64, libc=glibc, nodeMajor=24, relocatable=true
docker image inspect nocoreach-creator:20261225-k8 --format '{{.Os}}/{{.Architecture}}'
```

传输到 K8 主机（任选一种）：

```bash
# 方式 A：离线镜像包
docker save nocoreach-creator:20261225-k8 -o nocoreach-creator-20261225-k8.tar
scp nocoreach-creator-20261225-k8.tar one@192.168.1.210:/opt/nocoreach-prod/
ssh one@192.168.1.210 'docker load -i /opt/nocoreach-prod/nocoreach-creator-20261225-k8.tar'

# 方式 B：推到自己的镜像仓库后在主机 docker pull（推荐给后续迭代）
docker tag nocoreach-creator:20261225-k8 <registry>/nocoreach-creator:20261225-k8
docker push <registry>/nocoreach-creator:20261225-k8
ssh one@192.168.1.210 'docker pull <registry>/nocoreach-creator:20261225-k8'
```

## 3. 主机部署目录与 env

主机路径建议 `/opt/nocoreach-prod`，由 `one` 用户拥有：

```bash
ssh one@192.168.1.210 'mkdir -p /opt/nocoreach-prod/{config,data/postgres,data/storage}'
```

把 `deploy/nocoreach-k8/compose.yml` 与 `.env.example` 上传到主机：

```bash
scp deploy/nocoreach-k8/compose.yml deploy/nocoreach-k8/.env.example one@192.168.1.210:/opt/nocoreach-prod/
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && cp .env.example .env'
```

在主机上填写 `.env`（真实密码/Token 不写进文档、不提交仓库）：

| 变量                                            | 说明                                                                                          |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `NOCOREACH_IMAGE`                               | 使用上一步构建/加载的镜像名                                                                   |
| `POSTGRES_IMAGE`                                | 建议 `postgres:16`                                                                            |
| `NOCOREACH_UID` / `NOCOREACH_GID`               | 主机 `id -u one` / `id -g one`，保证 storage 文件属主正确                                     |
| `BIND` / `PORT`                                 | 建议 `127.0.0.1:13012`，通过反代暴露；13012 当前未占用，上线前再复核                          |
| `APP_BASE_PATH`                                 | 根路径用 `/`；若挂在子路径，例如 `/nocoreach`，反代需同步转发并保留该前缀                     |
| `APP_PUBLIC_ORIGIN`                             | 浏览器实际访问 origin，用于回调、重定向与写请求来源校验；例如 `https://nocoreach.example.com` |
| `APP_DEFAULT_LOCALE`                            | 建议 `zh-CN`                                                                                  |
| `POSTGRES_PASSWORD`                             | 生成并妥善保管；仅在新数据库首次初始化时生效                                                  |
| `INITIAL_ADMIN_USERNAME` / `EMAIL` / `PASSWORD` | 仅首次建库时创建管理员；登录后立即改密                                                        |

生成密钥示例：

```bash
openssl rand -hex 32
```

`./config/config.yml` 首次启动会自动生成；也可以先放入最小配置，之后在「设置」中维护模型服务、Agent、Runner。生产必须确保 `APP_SAMPLE_DATA=false`（模板已固定为 `false`）。

## 4. 首次启动与迁移

```bash
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && docker compose -p nocoreach-prod up -d'
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && docker compose -p nocoreach-prod ps'
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && docker compose -p nocoreach-prod logs -f nocoreach'
```

首启会创建空库与 Creator Workbench 四张业务表：

- `nrCreatorWorks`
- `nrCreatorVersions`
- `nrCreatorLinkAnalyses`
- `nrCreatorVideoPlans`

健康检查：

```bash
ssh one@192.168.1.210 'curl -fsS http://127.0.0.1:13012/api/healthz'
# 若 APP_BASE_PATH=/nocoreach：
# curl -fsS http://127.0.0.1:13012/nocoreach/api/healthz
```

浏览器打开 `APP_PUBLIC_ORIGIN`（或经反代的公网地址），用首次管理员登录；进入 `/creator`（若配置 `APP_BASE_PATH=/nocoreach`，则为 `/nocoreach/creator`）确认「创作台」菜单与中文界面，并通过列表页「调度台」进入 `/creator/dispatch`（或 `/nocoreach/creator/dispatch`）确认真实阶段、稿件队列、最近动作与关联任务；从列表页「视频制作」进入 `/creator/video`（或 `/nocoreach/creator/video`），确认视频方案列表、新建入口与「不直接渲染 MP4」边界提示可见，进入任一方案详情确认分镜 Tab 与「单独重跑此镜」按钮可用。前端变更后需硬刷新 `Cmd + Shift + R`。

## 5. 反代 / 服务暴露建议

如果通过 Nginx / Caddy 暴露：

- 把 `APP_PUBLIC_ORIGIN` 设置为浏览器看到的最终 origin（协议 + 域名 + 可选端口），不能与写请求实际来源不一致。
- 透传 `Host`、`X-Forwarded-Proto`、`X-Forwarded-Host`、`X-Forwarded-For`。
- 入口地址为 `127.0.0.1:13012`（或实际 `BIND:PORT`）。
- 如使用子路径挂载，应用镜像默认 `APP_BASE_PATH=/main`，模板已显式覆盖为 `/` 或用户指定值，必须与反代路径一致。

## 6. 模型服务 / Agent / Runner 配置

Creator Workbench 的 AI 辅助不伪造结果：未配置默认 Chat 模型时，点击生成大纲/初稿/改写会返回 `409 CREATOR_MODEL_NOT_CONFIGURED` 并提示前往「设置 → 模型服务」。

首次登录后按业务需要在 NocoReach 内配置：

1. 模型服务与默认 Chat 模型；
2. Agent / Runner（如需使用官方 Agents 与在线任务）；「选题拆解」直接复用默认 Chat 模型，不额外需要 Agent / Runner；
3. 邀请真实成员并分配项目成员关系。

生产数据库为空库，不会包含 13010 的示例项目或 QA 验收稿件。

## 7. 备份与恢复

在 K8 主机上：

```bash
# 备份（包含 Postgres 数据库、持久化存储与配置）
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && tar -czf backups/nocoreach-prod-$(date +%F).tar.gz config data'

# 恢复前先停服务，且只在确认目标目录不再有写入时操作
ssh one@192.168.1.210 'cd /opt/nocoreach-prod && docker compose -p nocoreach-prod stop'
# 将备份解压到新的隔离目录，校验权限后切换挂载并启动
```

不要把备份、`.env`、`config/config.yml` 提交到公开仓库。

## 8. 验收清单

| 验收项     | 命令 / 方法                                                                              | 通过标准                                       |
| ---------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 独立容器   | `docker compose -p nocoreach-prod ps`                                                    | 仅 `nocoreach` 与 `postgres`，不影响其他容器   |
| 健康       | `curl -fsS http://127.0.0.1:13012/api/healthz`                                           | HTTP 200，`ok: true`                           |
| 创作台入口 | 浏览器登录 `APP_PUBLIC_ORIGIN`，打开 `/creator`                                          | 菜单显示「创作台」，中文无 i18n key 直出       |
| 调度台入口 | 从列表页进入 `/creator/dispatch`                                                           | 显示真实阶段、队列、最近动作与关联任务，无伪造成本/进度/后台执行 |
| 视频制作入口 | 从列表页进入 `/creator/video` 并打开方案详情 | 显示方案列表、分镜/文字卡/动效 Tab 与单镜重跑，明确提示不渲染 MP4 |
| 空库       | 项目列表 / 稿件列表                                                                      | 无 Acme、无 QA 验收稿                          |
| 真实写入   | 新建项目/稿件并保存、提交审核                                                            | 可写可读，版本与状态流转正常                   |
| AI 门禁    | 未配置模型时点击 AI 辅助                                                                 | 返回明确配置提示，不伪造结果                   |
| 迁移表     | `docker compose -p nocoreach-prod exec postgres psql -U nocoreach -d nocoreach -c '\dt'` | 存在 `nrCreatorWorks`、`nrCreatorVersions`、`nrCreatorLinkAnalyses`、`nrCreatorVideoPlans` |
| 重启持久化 | `docker compose -p nocoreach-prod restart nocoreach`                                     | 数据与登录态保留                               |

## 9. 代码仓库与推送边界

当前工作仓库 `origin` 是官方上游 `https://github.com/nocobase/NocoReach.git`，**禁止直接 push 到官方上游**。提交并推送前需要先准备自己的 fork / 私有部署仓库，并添加为 `deploy` remote：

```bash
git remote add deploy <your-private-repo>
git push deploy feature/leps-integration-api
```

只精确 `git add` 本次改动文件，排除 `test-results/`，不要 `git add -A`，不要 `git reset/checkout`。
