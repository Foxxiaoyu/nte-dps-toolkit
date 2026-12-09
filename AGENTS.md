# AGENTS.md

适用于整个仓库。优先级：用户当次明确要求 → 目标目录更深层的 `AGENTS.md`（如 [frontend/AGENTS.md](frontend/AGENTS.md)、`UETools-NTE/AGENTS.md`）→ 本文件。文档与代码不一致时以当前代码和可运行测试为准。

本仓库的主要技术债是**校验过度、边界外溢、函数过长、测试结构失衡**。目标是每次交付都更短、更直接、边界更清晰。

## 1. 工作方式与环境事实

- 交付满足当前需求的最小正确改动，不预建扩展点、兼容层或“以后可能用到”的参数；删除优于保留，内联优于抽象，单调用方 wrapper/trait/工厂无理由不写。
- 规则约束**新写和被修改的代码**；改函数时顺手清理函数内违规，不在无关任务里顺手做整仓清理。
- **Shell**：仓库默认运行在 Windows，PowerShell 5.1 不支持 `&&`/`||` 且缺少 `scripts/*.ps1` 使用的 .NET Core API；执行 `scripts/*.ps1` 一律用 `pwsh -NoProfile -File ...`。
- **Cargo 拓扑**：根 `Cargo.toml` 作为单一 Cargo workspace（`members = [".", "src-tauri"]`、`default-members = ["."]`），共享根 `Cargo.lock`、`target/` 与 `.cargo/config.toml` 的 `TS_RS_EXPORT_DIR`；`#[ts(export)]` 同时存在于 `src/` 与 `src-tauri/src/`。
- **私有子目录**：`UETools-NTE/` 为私有原生插件工作区，严禁提交到公开仓库。

## 2. 架构与信任边界

- 桌面 UI 唯一实现：**Tauri 2 + Vite + React + TypeScript + Tailwind CSS + shadcn/ui**（前端细节见 [frontend/AGENTS.md](frontend/AGENTS.md)）。
  - `src/`（Rust 核心）：领域状态、协议解析、DPS 计算、插件 IPC、历史持久化、更新状态机的唯一事实源；
  - `src-tauri/`：仅作薄 adapter（窗口管理、Tauri command 参数转发、Channel 桥接、DTO 投影），不承载协议命令 ID、重试/确认状态机或业务运算；
  - `frontend/`：只渲染 read model 与维护 UI-only state，不复制 reducer/计算/持久化规则，不直接解析原始 `@res/data/` 领域游戏表（仅允许已约定的静态显示资源映射，且需考虑 `external_resources` 边界）。
- `cargo check --bin nte-core --no-default-features --features cli` 不得依赖 Tauri、WebView、egui/wgpu 或 Win32 窗口/DWM/热键库；不恢复旧 `gui` feature。
- 原生扩展只通过外部编译的 `UETools-NTE` Toolkit 插件及通用 JSON Forms 面板接入（`get_plugin_form` / `invoke_plugin_form_action`）。旧脚本工作区（`mod_scripts`）、`mod_sdk`、旧脚本运行时与 v7 `mods_plugin` 管道已下线；现存 `mod_studio` 模块名（`src-tauri/src/{commands,contract}/mod_studio.rs`、`frontend/src/features/mod-studio/`）仅承载 Mod 市场与 Toolkit 插件控制界面。

**只在外部入口校验一次**（先用 metadata 限长再 parse 为强类型；不得 panic；保留既有 typed error 与稳定 code）：

| 外部边界 | 入口 |
| --- | --- |
| 抓包帧、pcapng、回放/历史/队伍导入 | `src/engine/capture.rs`、`src/storage/` 读取入口 |
| Toolkit / Loader IPC、插件表单与返回 | `src/platform/toolkit*.rs`、`src/platform/capture_pipe.rs`、`src/core/toolkit*.rs` |
| CLI stdin JSON-RPC | `src/api/request.rs` |
| 网络（updater、Mod 市场、深渊远端） | `src/platform/update_http.rs`、`src/core/mod_market.rs`、`src/storage/abyss_remote.rs` |
| 本地磁盘与更新事务 | 对应 `storage` load 函数、`src/platform/update_install.rs`（路径锚定与完整性） |
| WebView / Tauri 安全边界 | `src-tauri/tauri.conf.json` CSP、`src-tauri/capabilities/`、command 窗口权限校验 |

**非信任边界禁止再校验**：Rust 内部调用、刚产出/持久化的数据、Rust ↔ Tauri ↔ React DTO。DTO 与共享枚举一律由 `ts-rs` 导出到 `frontend/src/lib/tauri/generated/`，React 参数直接用 serde 反序列化，禁止手写镜像类型、`parse_*` 或 runtime validator。

- 禁止二次检长/重序列化、`saturating_*`/`checked_*`/`.max(0)` 防御不可能的越界（不变量用普通运算或 `debug_assert!`）、用 `unwrap_or_default()`/`.ok()`/`?? 0` 静默吞错误，或新增无构造者的错误变体（每领域仅写一次 `From<DomainError> for CommandError`，保留原始 code）。
- **Panic 与锁策略（Release 启用 `panic = "abort"`）**：仅编译期/静态不变量允许 `expect("原因")` / `unreachable!`；凡受外部数据、协议或运行期可变状态影响的路径一律返回 typed error。生产不依赖 `catch_unwind` 或 `Mutex` poison 恢复；锁只保护短临界区纯内存操作，外部调用放锁外以 `Result` 处理。
- 版本号仅用于跨发布边界格式（CLI JSON-RPC、持久化文件、updater 协议、Toolkit 插件 ABI），不为内部 DTO 增加运行时版本比对。

## 3. 代码、死代码、运行时与测试

- **死代码**：不写 `#[allow(dead_code)]`；生产代码不放 `#[cfg(test)]` 钩子、字段或 `_with_limits` 注入点；前端不为测试保留 `create*Client(transport)` 工厂或 test-only export。去掉仅本文件使用的 `pub`/`export`。删除功能时同步清理命令注册、client、hook、样式、`res/languages/zh-CN.json` 与 `ja.json` 键、测试与文档。兼容/迁移代码须注明移除条件或版本。
- **可读性**：函数只做一阶段的事；热路径（如 `process_capture_frame`）只允许变短；修改超过 ~150 行或嵌套 >4 层的函数前先提取命名函数。协议与插件命令 ID 用命名常量（每含义唯一定义）。重复 >=3 次的样板提取 helper。Rust 测试超 ~1,000 行拆分到同目录 `tests.rs`。
- **运行时约束**（仅在改动涉及时遵守）：
  - **抓包线程与热锁**（`event_gate`、权威状态、capture/session 锁）：持锁期间不做 I/O、dialog、sleep、join、阻塞 send、IPC 或全量状态克隆；多锁保持固定加锁顺序。
  - **Tokio 异步线程**：异步 command 与轮询流禁止阻塞磁盘 I/O、OS 进程扫描或自旋 sleep，一律放 `spawn_blocking` 或独立托管线程。
  - **revision / history / Channel**：仅用户可见状态变化时 bump 对应类别 revision（packet/combat/presentation 不混用）；`bounded history + exactly one live row` 由 Rust 保证；可靠 Channel 断开即停止 worker，长期 worker 须有 Rust owner 与取消路径，流推送不含隐藏写副作用。
  - **`unsafe`**：最小化范围并写明具体 `SAFETY:` / `# Safety` 依据；不暴露接受未校验指针/偏移的安全包装。
- **测试**：锁定用户可观察行为与真实缺陷——修缺陷必写回归测试，新行为写正常+真实失败路径（外部入口含畸形输入），多变体合并为表驱动；前端交互/状态/竞态须测真实行为而非仅 `renderToStaticMarkup`。不写且修改时顺手删除：serde 字段名断言（每 DTO 族至多一个往返测试）、逐个镜像 `invoke` 的 client 测试、字段级 contract validator 测试、`?raw` 源码/CSS class 文本断言、私有实现计数/缓存/调用序断言、依赖 unwind 的 poison 恢复测试、已删除功能的负向断言及近似重复测试。纯重构不新增测试。

## 4. 审批、Git、验证与导航

**需先确认**（用户已明确要求且范围清楚的除外）：新增或升级依赖（说明用途/许可/体积/替代；前端用 pnpm）、跨边界破坏性变更（CLI 协议、持久化格式、updater、Toolkit ABI、删用户数据）、修改 updater/签名/`vendor/`/`[patch]`/发布 profile/Tauri capabilities/WebView CSP（不扩大 `'unsafe-eval'`）、删除仍可能被使用的兼容路径。

**Git 与隐私**：保留无关未提交改动；不建 `.bak`/备份文件，结束前清理临时文件；未经要求不 commit/push/PR。不提交 `target/`、`out/`、`logs/`、`data/`、`NTE_Assets/`、`UETools-NTE/`、`NTE-Drive-Calculator/`、`nte-resource-exporter/`、`Dumper-7/`、`tools/`、`site/assets/`、`node_modules/`、`.env`、抓包或解包数据；不将 payload、token、key 或本机完整路径写入日志、错误或测试快照。

**本地验证**（`.github/workflows/build.yml` 在 PR 及 push `master` 自动运行 `quality-checks`，`windows-release` 需手动 `workflow_dispatch`；本地按改动范围跑齐对应检查）：

| 改动范围 | 本地验证命令 |
| --- | --- |
| 文档 | `git diff --check -- <files>` |
| 前端 | `pnpm --dir frontend format:check`、`lint`、`typecheck` 及相关 `vitest`；改动 `frontend/dev/` 时补跑 `pnpm --dir frontend exec tsc -p dev/tsconfig.json` 与 `pnpm --dir frontend exec oxlint src dev` |
| i18n / 文案 | `pwsh -NoProfile -File scripts/test_i18n_source_coverage.ps1` |
| Rust 核心 | `cargo fmt --check`、`cargo clippy --all-targets -- -D warnings`、`cargo clippy --all-targets --no-default-features --features cli -- -D warnings`、`cargo test <filter>`（资源改动补跑 `cargo test --features external_resources`） |
| Tauri adapter | 上行 Rust 核心命令加 `--manifest-path src-tauri/Cargo.toml` |
| `#[derive(TS)]` DTO | 删除 `frontend/src/lib/tauri/generated/` 后跑 `cargo test --manifest-path src-tauri/Cargo.toml export_bindings` 与 `cargo test --features tauri_frontend --lib export_bindings` |
| 依赖 / feature / 站点 | `pwsh -NoProfile -File scripts/verify_architecture.ps1`、`cargo check --bin nte-core --no-default-features --features cli`、`pwsh -NoProfile -File scripts/test_site_build.ps1`、`cargo audit --deny warnings`、`pnpm --dir frontend audit --audit-level=high` |

- 依靠编译器、类型、clippy、oxlint 与行为测试验证，不新增基于正则扫描源码的门禁脚本。
- 本次引入的失败必须根因修复；无关失败只记录命令与首错。窗口、HUD、游戏内行为须用户实机验收，未验证项在交付时明示。
- **交付说明**：改了什么、涉及文件、验证命令与结果、未验证项、增删行数；达标即止。

| 主题 | 入口 |
| --- | --- |
| 包解析、战斗模型 | `src/engine/`、`tests/` |
| 状态归并、capture/history/replay | `src/core/reducer.rs`、`src/core/live_capture.rs`、`src/storage/history.rs` |
| CLI 协议 | `docs/CLI_PROTOCOL_ZH.md`、`docs/CLI_PROTOCOL.md`、`src/api/`、`src/cli/` |
| Tauri 命令与 Channel | `src-tauri/src/state.rs`、`src-tauri/src/state/`、`src-tauri/src/commands/`、`src-tauri/src/channels/`、`frontend/src/lib/tauri/` |
| 前端规范与 i18n | `frontend/AGENTS.md`、`frontend/README.md`、`frontend/src/`、`res/languages/{zh-CN,ja}.json` |
| Windows、HUD、窗口 | `src/platform/`、`src-tauri/src/windows/` |
| Toolkit 插件与表单 IPC | `src/platform/toolkit*.rs`、`src/platform/capture_pipe.rs`、`src/core/toolkit*.rs`、`src-tauri/src/commands/plugin_form.rs` |
| 发布与更新 | `src/core/update.rs`、`src/platform/update_install.rs`、`docs/releases/` |
