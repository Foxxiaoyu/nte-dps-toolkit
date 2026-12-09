import { describe, expect, it } from "vitest";

import japanese from "@res/languages/ja.json";
import simplifiedChinese from "@res/languages/zh-CN.json";

import { CONSOLE_PAGE_IDS } from "./console-navigation";
import {
  CONSOLE_COMMANDS,
  filterConsoleCommands,
  nextEnabledCommandIndex,
} from "./console-command-palette-model";

describe("Console command palette model", () => {
  it("keeps command IDs unique and exposes every Console page", () => {
    expect(new Set(CONSOLE_COMMANDS.map((command) => command.id)).size).toBe(
      CONSOLE_COMMANDS.length,
    );
    expect(
      CONSOLE_COMMANDS.filter((command) => command.action.kind === "navigate")
        .map((command) =>
          command.action.kind === "navigate" ? command.action.page : null,
        )
        .filter((page) => page !== null),
    ).toEqual(CONSOLE_PAGE_IDS);
  });

  it("matches translated, direct and subsequence queries", () => {
    const translate = (key: string) =>
      key === "Open Settings" ? "打开设置" : key;
    expect(
      filterConsoleCommands(CONSOLE_COMMANDS, "打开设置", translate)[0].id,
    ).toBe("console.settings");
    expect(
      filterConsoleCommands(CONSOLE_COMMANDS, "pcapng", translate),
    ).toHaveLength(2);
    expect(
      filterConsoleCommands(CONSOLE_COMMANDS, "opstg", translate).map(
        (command) => command.id,
      ),
    ).toContain("console.settings");
  });

  it("exposes only enabled commands and skips unavailable entries during navigation", () => {
    expect(CONSOLE_COMMANDS[0].action.kind).toBe("control");
    expect(
      CONSOLE_COMMANDS.some((command) => command.action.kind === "unavailable"),
    ).toBe(false);
    const mixed = [
      CONSOLE_COMMANDS[0],
      {
        id: "synthetic.disabled",
        titleKey: "Disabled",
        categoryKey: "General",
        keywords: [],
        action: { kind: "unavailable" as const },
      },
      CONSOLE_COMMANDS[1],
    ];
    expect(nextEnabledCommandIndex(mixed, 0, 1)).toBe(2);
    expect(nextEnabledCommandIndex(mixed, 2, -1)).toBe(0);
  });

  it("keeps every palette label in the shared Chinese and Japanese dictionaries", () => {
    const keys = new Set([
      "Command palette",
      "Search commands",
      "No matching commands",
      "Disabled",
      ...CONSOLE_COMMANDS.flatMap((command) => [
        command.titleKey,
        command.categoryKey,
      ]),
    ]);
    for (const key of keys) {
      expect(simplifiedChinese).toHaveProperty(key);
      expect(japanese).toHaveProperty(key);
    }
  });
});
