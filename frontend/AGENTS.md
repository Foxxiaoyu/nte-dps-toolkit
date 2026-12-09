# frontend/AGENTS.md

适用于 `frontend/` 目录，优先级高于根 [../AGENTS.md](../AGENTS.md)。本文件是前端工程与 UI 规范的唯一事实源；开发命令、样式 token 表与离线预览用法见 [README.md](README.md)。

## 1. 窗口形态分层约束

面向 Windows 桌面应用（不做移动端适配，不做无止境装饰打磨）：

| 窗口 / 界面类别                                         | 定位与允许差异                                                                                       | 必须守住的底线                                                                                                     |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **常规桌面窗**（Console、Combat Details、Abyss Values） | shadcn/ui（Nova 风格）+ Radix Colors 克制扁平风；密度仅调间距与控件高度，**不改根 `html` font-size** | 复用 `PageHeader`/`PageScrollArea`/`FormRow`/`ActionNotice`/`ui/dialog`；统一字号、阴影、控件高度与间距 token      |
| **主窗口**（Main DPS）                                  | 非透明背景桌面窗（`transparent: false`），通过 Win32 统一透明度与鼠标穿透支持置顶叠加                | 消费同一套语义色板、减少动效与无障碍规则，不跌破 12px 最小字号                                                     |
| **透明游戏叠加层**（HUD、Notification Island）          | 允许真实透明背景（`transparent: true`）、强可读性文字描边、置顶/穿透与高信息密度布局                 | 仍消费语义色板、减少动效偏好与键盘/无障碍规则，不跌破 12px 最小字号                                                |
| **游戏图鉴与配装面板**（Character Data、Empty Curtain） | 允许角色立绘、属性视觉表达与 Canvas 网格                                                             | 样式归属 `@layer components`；Canvas 共用主题语义色与含 `"Microsoft YaHei UI"` 的字体回退链；弹窗/交互与控制台统一 |

## 2. 组件、样式与视觉底线

- **组件与控件**：统一使用 `components/ui` 与 `components/nte`。文本输入用 `Input`，下拉用 `NativeSelect`，表单项用 `FormRow`（标签可关联聚焦/切换控件），浮层提示用 `ActionNotice`（不各页手写 fixed/portal `<Alert>`，不把浮层 `ActionNotice` 塞进文档流），弹窗用 `ui/dialog` / `ui/alert-dialog`。禁止原生 `<select>`、原生 `<input type="text|checkbox">`（滑块/隐藏文件输入/Canvas 等业务控件除外）与原生 `<dialog>`。控制台长页用 `PageHeader` + `PageScrollArea`。
- **色彩与对比度**：统一基于 Radix Colors 3.0.0 映射到 `src/styles/theme.css` 语义 token（`text-success`/`warning`/`info`/`destructive`/`muted-foreground`、`bg-primary`/`card`/`muted` 等）。UI 外框不使用 `emerald-*`/`zinc-*` 等原始调色板类，不在 `theme.css` 与游戏领域文件（如 `lib/character-color.ts`）外写 hex/rgb/oklch 字面量或多余的 `bg-[var(--x)]`。深/浅色与所有主题预设（含悬停/关闭按钮）须保持可读对比度。
- **字号与边框**：3–4 档字号（12/14/20px，关键统计可用 24px），最小 12px，不写任意字号。边框使用 `--ui-border-width`（1x/100% DPI 默认 `1px` 防发虚，HiDPI `>= 1.5dppx` 为 `0.5px`，高对比度模式 `1px`），不手写 `border-2`；嵌套容器保持同心圆角；**禁止卡片左侧彩色竖条**（含绝对定位色条、`border-l-2`、inset 阴影条纹、Canvas 左侧竖条）；同级浮层统一阴影档位。
- **样式层**：自定义共享及页面 CSS 必须放在 `@layer components`，不从祖先选择器覆盖子组件内部（`[data-slot]`、`> aside`/`> section`/`> div:first-child`、`textarea` 等）；`!important` 仅限透明窗口与减少动效两类平台例外。

## 3. 状态、库选型、交互与无障碍

- **架构与类型**：DTO 与共享枚举一律从 `src/lib/tauri/generated/` 导入（`ts-rs` 生成），严禁手写镜像类型或 runtime validator。React 只渲染 read model 与 UI-only state，不复制 Rust reducer/计算/持久化逻辑。
- **组件拆分与竞态**：组件超 ~300 行或 `useState` 超 ~6 个时，修改即按视觉区块拆子组件或提 hook。`useEffect` 依赖不得包含每帧变化的 snapshot（改用 ref、派生状态或 `useEffectEvent`）。异步防竞态只用一种机制（effect 内 `active` 标志或单一 generation ref，不叠加三重守卫）。
- **库选型**：shadcn/ui（Base UI）、Lucide 图标、dnd-kit 拖拽排序、Motion 动效（`WindowMotionBoundary` 统一接入 `MotionConfig`，时长/缓动走 `lib/motion.ts` 与 `120/180/250ms` `ease-out` token，尊重减少动效，不加纯装饰或每帧重播动效）、Zustand 共享客户端状态（`useFrontendLanguage`、`useSettingsPresentation`、`useCharacterAvatarCatalog`、`usePluginFormCatalog`）；可调分栏按需引入 `react-resizable-panels`。不手写拖拽排序、FLIP、数值插值或 `useSyncExternalStore` store。
- **交互与无障碍**：关键操作须覆盖加载、成功、失败、空状态、禁用与键盘操作；破坏性操作（清空文件、批量卸装、重置/卸载等）须二次确认且主按钮用 `variant="destructive"`；不劫持全局 `Tab` 或在输入框内屏蔽右键菜单。纯图标按钮须有 `Tooltip` 与 `aria-label`；表单控件须有 `<label htmlFor>` 或 `aria-label` 并在校验失败时透传 `aria-invalid`；自定义可点击元素须带 `type="button"` 与 `focus-visible:`；Dialog/AlertDialog 须有可访问标题。
- **文案与 i18n**：简洁去冗余，不用中点“·”作分隔符，不加眉题/uppercase overline，页面描述不复述标题。所有可见文案走 i18n（英文为 key），同步维护 `res/languages/zh-CN.json` 与 `res/languages/ja.json`（禁止 TS 硬编码覆盖词典；删除文案同步删两份词典键）。

## 4. 验证

- 常规改动：`pnpm --dir frontend format:check`、`pnpm --dir frontend lint`、`pnpm --dir frontend typecheck` 及对应 `vitest` 文件。
- 涉及 `dev/` 离线预览：补跑 `pnpm --dir frontend exec tsc -p dev/tsconfig.json` 与 `pnpm --dir frontend exec oxlint src dev`。
- 涉及 i18n：补跑 `pwsh -NoProfile -File scripts/test_i18n_source_coverage.ps1`。
