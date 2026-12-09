import { hitSnapshotFixture, hitDetailsFixture } from "./hit-snapshot-fixture";
import { userCharacterArtworkFixture } from "./user-character-fixture";
import frontendPackage from "../package.json";
// Development-only entry; excluded from production Vite inputs.
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type { PacketsSnapshot } from "@/lib/tauri/generated/PacketsSnapshot";
import type { PluginFormSnapshot } from "@/lib/tauri/generated/PluginFormSnapshot";
import type { ReleaseResult } from "@/lib/tauri/generated/ReleaseResult";
import type { SettingsSnapshot } from "@/lib/tauri/generated/SettingsSnapshot";
import type { SkillsSnapshot } from "@/lib/tauri/generated/SkillsSnapshot";
import type { TimelineSnapshot } from "@/lib/tauri/generated/TimelineSnapshot";
import { TIMELINE_UI_PREVIEW } from "@/features/timeline/timeline-ui-preview";
import {
  settingsFixture,
  marketFixture,
  historyFixture,
  skillsFixture,
  packetsFixture,
  equipmentFixture,
  diagnosticsFixture,
  iniFixture,
} from "./fixtures";

const params = new URLSearchParams(location.search);
let previewMode =
  params.get("plugin") === "packet" ? "packet_capture" : "plugin";
let previewLoadingMethod =
  params.get("loading") === "loader" ? "loader" : "proxy";
const settings: SettingsSnapshot = settingsFixture();
settings.adapterVersion = frontendPackage.version;
settings.updates.currentVersion = frontendPackage.version;
settings.interface.darkMode = params.get("theme") !== "light";
settings.interface.reduceMotion = params.get("motion") === "reduced";
if (params.get("accent") === "blue") settings.interface.accent = "blue";
if (params.get("preset") === "high-contrast")
  settings.interface.themePreset = "high_contrast";
if (params.get("preset") === "tactical")
  settings.interface.themePreset = "tactical";
if (params.get("density") === "compact") settings.interface.density = "compact";
if (params.get("density") === "comfortable")
  settings.interface.density = "comfortable";
if (params.get("language") === "en") settings.interface.language = "en";
const timeline: TimelineSnapshot = {
  ...TIMELINE_UI_PREVIEW,
  generation: "1",
  scope: "all",
  viewMode: "team",
  bucketSecondsMin: 0.2,
  bucketSecondsMax: 10,
  bucketSecondsStep: 0.1,
  hasData: params.get("state") !== "empty",
  omittedRoleDamage: 0,
  omittedRoleHits: "0",
  timeStopDuration: 5,
  compactedTimeStopIntervals: "0",
  segments: [{ start: 0, end: 48, dps: 118506 }],
};
const previewPackets: PacketsSnapshot = {
  ...packetsFixture,
  packets: Array.from({ length: 8 }, (_, index) => ({
    ...packetsFixture.packets[0],
    sequence: String(index + 1),
    timestamp: packetsFixture.packets[0].timestamp + index * 0.125,
    parsedHits: index % 3 === 0 ? 1 : 0,
  })),
};
const previewSkills: SkillsSnapshot = {
  ...skillsFixture,
  totalDamage: 5688311,
  totalHits: "96",
  characters: [
    { id: 7, name: "真红", color: "#e66a65", damage: 3132330, entries: 3 },
    { id: 8, name: "哈索尔", color: "#d4a54c", damage: 1734840, entries: 3 },
    { id: 9, name: "娜娜莉", color: "#9d86db", damage: 821141, entries: 3 },
  ],
  rows: [3132330, 1734840, 821141].flatMap((damage, index) =>
    [0.5, 0.3, 0.2].map((share, skill) => ({
      ...skillsFixture.rows[0],
      id: `preview-${index}-${skill}`,
      characterId: index + 7,
      characterName: ["真红", "哈索尔", "娜娜莉"][index],
      name: ["普通攻击", "战技", "终结技"][skill],
      hits: String([16, 12, 4][skill]),
      damage:
        skill === 2
          ? damage - Math.floor(damage * 0.5) - Math.floor(damage * 0.3)
          : Math.floor(damage * share),
    })),
  ),
};
let generation = BigInt(settings.generation);
const previewPluginForms: Record<string, PluginFormSnapshot> = {
  "NTE_PluginCombat.dll": {
    owner: "1",
    form: {
      version: 1,
      title: "Combat",
      schema: {
        type: "object",
        properties: {
          frameRateUnlock: { type: "boolean", title: "Unlock frame rate" },
          quickUltimate: { type: "boolean", title: "Quick ultimate" },
        },
      },
      uischema: {
        type: "Group",
        label: "Combat controls",
        elements: [
          {
            type: "Control",
            scope: "#/properties/frameRateUnlock",
            options: { action: "frameRateUnlock" },
          },
          {
            type: "Control",
            scope: "#/properties/quickUltimate",
            options: { action: "quickUltimate" },
          },
        ],
      },
      data: { frameRateUnlock: false, quickUltimate: false },
      translations: {
        "zh-CN": {
          Combat: "战斗插件",
          "Combat controls": "战斗控制",
          "Unlock frame rate": "解锁帧率",
          "Quick ultimate": "快速大招",
        },
      },
      actions: [
        {
          id: "frameRateUnlock",
          label: "Unlock frame rate",
          confirmation: null,
          requiresIdle: false,
          dev: false,
        },
        {
          id: "quickUltimate",
          label: "Quick ultimate",
          confirmation: null,
          requiresIdle: false,
          dev: false,
        },
      ],
    },
  },
  "NTE_PluginUser.dll": {
    owner: "2",
    form: {
      version: 1,
      title: "User",
      schema: {
        type: "object",
        properties: {
          hideUid: { type: "boolean", title: "Hide UID" },
        },
      },
      uischema: {
        type: "Group",
        label: "User controls",
        elements: [
          {
            type: "Control",
            scope: "#/properties/hideUid",
            options: { action: "hideUid" },
          },
        ],
      },
      data: { hideUid: false },
      translations: {
        "zh-CN": {
          User: "角色与背包插件",
          "User controls": "显示控制",
          "Hide UID": "隐藏 UID",
        },
      },
      actions: [
        {
          id: "hideUid",
          label: "Hide UID",
          confirmation: null,
          requiresIdle: false,
          dev: false,
        },
      ],
    },
  },
  "NTE_PluginTraining.dll": {
    owner: "3",
    form: {
      version: 1,
      title: "Training",
      schema: {
        type: "object",
        properties: {
          dummyWheel: { type: "boolean", title: "Tab wooden dummy wheel" },
        },
      },
      uischema: {
        type: "Group",
        label: "Training controls",
        elements: [
          {
            type: "Control",
            scope: "#/properties/dummyWheel",
            options: { action: "dummyWheel" },
          },
        ],
      },
      data: { dummyWheel: true },
      translations: {
        "zh-CN": {
          Training: "训练插件",
          "Training controls": "训练控制",
          "Tab wooden dummy wheel": "Tab 木桩轮盘",
        },
      },
      actions: [
        {
          id: "dummyWheel",
          label: "Tab wooden dummy wheel",
          confirmation: null,
          requiresIdle: false,
          dev: false,
        },
      ],
    },
  },
};
mockWindows("console");
mockIPC(
  (command, args) => {
    const payload =
      args &&
      !(args instanceof ArrayBuffer) &&
      !ArrayBuffer.isView(args) &&
      !Array.isArray(args)
        ? args
        : {};
    if (command === "get_history_snapshot") return historyFixture();
    if (command === "get_skills_snapshot")
      return { ...previewSkills, scope: payload.scope };
    if (command === "get_packets_snapshot") return previewPackets;
    if (command === "get_empty_curtain_snapshot")
      return {
        ...equipmentFixture,
        canOperate: previewMode === "plugin",
      };
    if (command === "get_diagnostics_snapshot") return diagnosticsFixture;
    if (command === "get_encrypted_ini_snapshot") return iniFixture;
    if (command === "get_user_characters") {
      if (params.get("characters") === "unavailable")
        throw {
          code: "plugin_unavailable",
          messageKey: "No account snapshot loaded.",
          messageArguments: [],
        };
      const fixture = userCharacterArtworkFixture();
      if (params.get("characters") === "partial" && fixture.page)
        fixture.page.complete = false;
      // This preview never dispatches real account refreshes to a game.
      return fixture;
    }
    if (command === "get_character_data_snapshot")
      return {
        generation: "1",
        attributes: ["灵", "咒"],
        records: [
          {
            id: 1003,
            nameZh: "早雾",
            nameEn: "Sagiri",
            codename: "Sagiri",
            attribute: "咒",
            verified: true,
            color: "#529f88",
            avatar: "",
          },
          {
            id: 1004,
            nameZh: "娜娜莉",
            nameEn: "Nanally",
            codename: "Nanally",
            attribute: "灵",
            verified: true,
            color: "#a78bfa",
            avatar: "",
          },
        ],
      };
    if (command === "get_plugin_form" && params.get("plugin") === "connected") {
      if (payload.expectedIdentity !== "123:456") {
        throw {
          code: "plugin_session_changed",
          messageKey: "The plugin host session changed. Refresh and retry.",
          messageArguments: [],
        };
      }
      const entry = previewPluginForms[String(payload.file)];
      if (!entry) {
        throw {
          code: "plugin_unsupported",
          messageKey: "This plugin does not expose a control panel.",
          messageArguments: [],
        };
      }
      return structuredClone(entry);
    }
    if (
      command === "invoke_plugin_form_action" &&
      params.get("plugin") === "connected"
    ) {
      const request =
        typeof payload.request === "object" && payload.request !== null
          ? (payload.request as Record<string, unknown>)
          : {};
      const entry = previewPluginForms[String(request.file)];
      if (
        !entry ||
        request.expectedIdentity !== "123:456" ||
        request.expectedOwner !== entry.owner
      ) {
        throw {
          code: "plugin_session_changed",
          messageKey: "The plugin host session changed. Refresh and retry.",
          messageArguments: [],
        };
      }
      const actionId = String(request.action ?? "");
      if (!entry.form.actions.some((action) => action.id === actionId)) {
        throw {
          code: "plugin_unsupported",
          messageKey: "The requested plugin action is not supported.",
          messageArguments: [],
        };
      }
      // Synthetic preview only: update local fixture data without native IPC.
      if (typeof request.data === "object" && request.data !== null) {
        entry.form.data = structuredClone(request.data);
      }
      const preview = JSON.stringify({ preview: true, action: actionId });
      return {
        command: 0,
        preview,
        totalBytes: new TextEncoder().encode(preview).length,
        truncated: false,
      } satisfies ReleaseResult;
    }
    if (command === "get_main_dps_detail_snapshot") return hitDetailsFixture;
    if (command === "get_main_dps_hit_snapshot") {
      const row = hitDetailsFixture.rows.find(
        (row) =>
          row.id === payload.hitId && row.snapshotKey === payload.snapshotKey,
      );
      if (!row) throw new Error("Unknown fixture hit");
      return {
        hitId: row.id,
        snapshotKey: row.snapshotKey,
        snapshot: {
          ...hitSnapshotFixture,
          key: `preview-capture:${row.snapshotKey}`,
          critical: row.critical,
        },
      };
    }
    if (command === "subscribe_main_dps_detail")
      return {
        subscriptionId: payload.subscriptionId,
        streamKind: "mainDpsDetail",
        streamProtocolVersion: 2,
        streamIntervalMs: 100,
        streamGeneration: "1",
      };
    if (command === "unsubscribe_main_dps_detail") return null;
    if (command === "get_mod_market_catalog") return marketFixture;
    if (
      command === "get_plugin_panel" ||
      command === "set_data_mode" ||
      command === "set_host_loading_method"
    ) {
      if (command === "set_data_mode") {
        if (payload.mode !== "plugin" && payload.mode !== "packet_capture")
          throw new Error("Invalid preview mode");
        if (payload.mode === "plugin" && payload.acknowledgeRisk !== true)
          throw new Error("Risk acknowledgement required");
        previewMode = payload.mode;
      }
      if (command === "set_host_loading_method") {
        if (payload.method !== "proxy" && payload.method !== "loader")
          throw new Error("Invalid preview loading method");
        previewLoadingMethod = payload.method;
      }
      const connected = params.get("plugin") === "connected";
      const packet = previewMode === "packet_capture";
      return {
        loadingMethod: previewLoadingMethod,
        gameDirectory: null,
        mode: packet ? "packet_capture" : "plugin",
        connection: packet
          ? "notRequested"
          : connected
            ? "connected"
            : "unavailable",
        connectionIdentity: connected ? "123:456" : null,
        collectorActive: false,
        capabilities: connected
          ? [
              1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 100, 101, 102, 103, 104,
              105, 106, 107, 108, 109, 110, 113, 114, 115, 116, 117, 118, 119,
              120, 121, 122, 123, 124, 125, 126, 400, 403, 410, 200, 300, 301,
              302, 303, 304, 305,
            ]
          : [],
        componentsReady: connected,
        plugins: connected
          ? ["Combat", "User", "Training"].map((name, index) => ({
              file: `NTE_Plugin${name}.dll`,
              state: "loaded",
              serviceOwner: String(index + 1),
            }))
          : [],
        combat: connected
          ? {
              generation: "1",
              capturing: false,
              hits: "824",
              totalDamage: 5626849,
              direct: 5626849,
              correlated: 0,
              inferred: 0,
              unknown: 0,
            }
          : null,
        operation: connected ? { state: "", error: "" } : null,
      };
    }
    if (
      /^subscribe_(skills|packets|empty_curtain|diagnostics|history)$/.test(
        command,
      )
    )
      return {
        subscriptionId: payload.subscriptionId,
        streamKind:
          command === "subscribe_empty_curtain"
            ? "emptyCurtain"
            : command.replace("subscribe_", ""),
        streamProtocolVersion: 2,
        streamIntervalMs: 100,
        streamGeneration: "1",
      };
    if (
      command.startsWith("unsubscribe_") ||
      command === "acknowledge_stream_delivery"
    )
      return null;
    if (command === "get_settings_snapshot") return settings;
    if (command === "set_settings_interface") {
      settings.interface = {
        ...settings.interface,
        ...Object(payload.settings),
      };
      settings.generation = String(++generation);
      return settings;
    }
    if (
      command === "get_timeline_snapshot" ||
      command === "set_timeline_preferences"
    ) {
      if (params.get("state") === "error")
        throw {
          code: "unavailable",
          messageKey: "Timeline data could not be loaded",
          messageArguments: [],
        };
      if (command === "set_timeline_preferences") {
        timeline.bucketSeconds = Number(payload.bucketSeconds);
        timeline.effectiveBucketSeconds = Number(payload.bucketSeconds);
        timeline.viewMode =
          payload.viewMode === "characters" ? "characters" : "team";
      }
      return {
        ...timeline,
        scope: payload.scope,
        generation: String(++generation),
      };
    }
    if (command === "subscribe_settings" || command === "subscribe_timeline") {
      if (command === "subscribe_settings") {
        const channel = payload.onEvent;
        if (
          typeof channel !== "object" ||
          channel === null ||
          !("onmessage" in channel) ||
          typeof channel.onmessage !== "function"
        )
          throw new Error("QA settings channel is missing");
        channel.onmessage({
          streamProtocolVersion: 2,
          events: [{ event: "snapshot", payload: settings }],
        });
      }
      return {
        subscriptionId: payload.subscriptionId,
        streamKind: command === "subscribe_settings" ? "settings" : "timeline",
        streamProtocolVersion: 2,
        streamIntervalMs: 100,
        streamGeneration: String(generation),
      };
    }
    if (
      command === "unsubscribe_settings" ||
      command === "unsubscribe_timeline"
    )
      return null;
    if (command === "plugin:window|is_always_on_top") return false;
    if (
      command === "plugin:window|set_background_color" ||
      command === "plugin:webview|set_webview_background_color"
    )
      return null;
    // Native operations intentionally fail closed in this offline preview.
    throw {
      code: "unavailable",
      messageKey: "Offline fixture: native operation is not available",
      messageArguments: [],
    };
  },
  { shouldMockEvents: true },
);

// Use the actual production shell, navigation, command palette and pages.
const { ConsolePage } = await import("@/features/console/console-page");
const { MainDpsDetailPage } =
  await import("@/features/main-dps/main-dps-detail-page");
const { DataSourceControl } =
  await import("@/features/main-dps/data-source-control");
const dataSourcePreview = params.get("view") === "data-source";
const hitPreview = params.get("view") === "hit-details";
const foundationPreview = params.get("view") === "ui-kit";
const { UiFoundationPreview } = await import("./ui-foundation-preview");
if (foundationPreview) {
  const { applySettingsPresentation } =
    await import("@/lib/settings-presentation");
  applySettingsPresentation(settings.interface);
}
const { renderWindow } = await import("@/entries/window-bootstrap");
renderWindow(
  <div className="flex h-dvh flex-col">
    <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-muted px-3 py-1 text-xs text-muted-foreground">
      <span>UI 预览 · 示例数据 · 原生操作不可用</span>
      <div className="flex gap-3">
        <a
          href={foundationPreview ? "?theme=light&view=ui-kit" : "?theme=light"}
        >
          浅色
        </a>
        <a href={foundationPreview ? "?theme=dark&view=ui-kit" : "?theme=dark"}>
          深色
        </a>
        <a href="?theme=light&view=ui-kit">UI 规范</a>
        {foundationPreview ? <a href="?theme=light">控制台</a> : null}
        <a href="?theme=light&language=en">English</a>
      </div>
    </div>
    <div className="min-h-0 flex-1">
      {foundationPreview ? (
        <UiFoundationPreview />
      ) : dataSourcePreview ? (
        <DataSourceControl />
      ) : hitPreview ? (
        <MainDpsDetailPage />
      ) : (
        <ConsolePage />
      )}
    </div>
  </div>,
  {
    windowRoute: hitPreview ? "combat-details" : "console",
    characterAvatars: false,
  },
);
