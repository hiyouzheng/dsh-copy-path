# dsh-copy-path

一个 **Web UI 插件**：在显示文件路径的地方加一个「复制路径」按钮，点一下就把绝对路径放进剪贴板，不用先去资源管理器里绕一圈。

## 显示在哪

| 位置 | 路径来源 |
|---|---|
| **右侧文件预览的头部工具栏**（你点文件打开的那个面板，路径就显示在它左边） | 槽 owner 直接传 `absolutePath`，不碰 DOM |
| **交付文件卡片**（`present` 工具产出的卡） | 卡片预览按钮的 `title`（已是绝对路径） |
| **改动对比页**（右侧 Sidebar 的 review tab） | 文件选择按钮的 `title`（已是绝对路径） |

三处都是 ui-deliverables / ui-sidebar-documentpreview 自己声明的 list slot，插件只往槽里注册按钮，不改任何第一方包。

## 安装

```powershell
dsh plugin --profile desktop add link:D:\AITools\sdh\dsh-copy-path
```

- **首次安装新插件包**：要重启 DSH Desktop（宿主在启动时合成插件树），再刷新页面。
- **只改 `client.js` 内容**：刷新页面（Ctrl+R）即可，不用重装、不用重启。

卸载：

```powershell
dsh plugin --profile desktop remove dsh-copy-path
```

## 交互

- 点一下复制：成功显示对勾（1.2 秒后恢复），失败显示感叹号，`title` 里给出原因。
- 读不到路径时只显示感叹号，不弹窗、不报错、不写剪贴板。
- 剪贴板优先 `navigator.clipboard.writeText`，不可用时退回 `document.execCommand('copy')`。
- 尺寸跟宿主对齐：预览头部与对比页工具栏 28px（15px 图标），交付卡片内 24px（14px 图标）；颜色走 `--dsw-alias-*`，明暗主题自动跟随。

## 文件结构

| 文件 | 作用 |
|---|---|
| `package.json` | `dsh.bundle.patch` + `dsh.client`（`platform: web`、`immediately`、`inject` 排 `@deepseek-ai/dsh-client-ui-deliverables`） |
| `cordis.patch.yml` | 插入一行插件 |
| `index.js` | Host 半边，空 `apply()`（渲染全在浏览器侧） |
| `client.js` | `window.__ModuleLoader__.load({ id, factory })`：往三个槽注册复制按钮 |
| `scripts/smoke-client.mjs` | 无浏览器冒烟测试：假宿主跑一遍 client.js |
| `locale/*.json` | 插件页标题与描述 |
| `icon.svg` | 插件页图标 |

## 验收

```powershell
node --check index.js
node --check client.js
node scripts/smoke-client.mjs
```

`smoke-client.mjs` 覆盖：模块 id、`inject` 依赖、三个槽的注入与注册名、三种路径来源（props / 交付卡片 DOM / 对比页 DOM）、读不到路径时不写剪贴板也不抛异常。

**未验证**：浏览器里的实际观感（按钮间距、明暗主题对比度）。刷新页面后自视一眼；要调大小/位置/文案告诉我。

## 改造别用法的注意点

- 换位置：改 `client.js` 里的 `SLOTS` 数组（还可以加 `sidebar.right.tab.files.actions`，那是文件树的目录头，复制的是目录路径）。
- 交付卡片与对比页取路径的方式和 ui-deliverables 的 DOM 标记绑着（`data-presented-file`、`data-changes-review`、`data-review-file`；`data-copy-path` 是本插件自己的）。第一方包改了标记要跟着改 `pathFromDom`。
- 不要 `require('@deepseek-ai/dsh-client-ui-primitives')`（会被悄悄改坏），也不要在组件渲染时往 `document.body` 追加常驻节点。
