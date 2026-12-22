import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { setFrontendLanguage } from "@/lib/i18n";
import { useCharacterAvatarCatalog } from "@/lib/character-avatar";
import type { MainDpsSummarySnapshot } from "@/lib/tauri/generated/MainDpsSummarySnapshot";

import { MainDpsMetrics } from "./main-dps-metrics";

const SUMMARY: MainDpsSummarySnapshot = {
  teamDps: 98_873,
  durationSeconds: 55.2,
  totalDamage: 5_458_302,
  totalDamageTaken: 0,
  maxHitDamage: 1_034_606,
  maxHitCharacterId: 1003,
  maxHitCharacterName: "早雾",
};

describe("main DPS metrics", () => {
  beforeEach(() => {
    setFrontendLanguage("zh-CN");
    useCharacterAvatarCatalog.setState(
      new Map([[1003, "res/images/characters/player_003.png"]]),
      true,
    );
  });

  afterEach(() => {
    useCharacterAvatarCatalog.setState(new Map(), true);
  });

  it("shows the max hit damage owner avatar and name next to the metric", () => {
    const html = renderToStaticMarkup(
      <MainDpsMetrics metrics={["max_hit_damage"]} summary={SUMMARY} />,
    );
    expect(html).toContain("最高伤害");
    expect(html).toContain("早雾");
    expect(html).toContain("player_003.png");
  });

  it("keeps the metric unlabeled when the max hit has no attributed character", () => {
    const html = renderToStaticMarkup(
      <MainDpsMetrics
        metrics={["max_hit_damage"]}
        summary={{
          ...SUMMARY,
          maxHitCharacterId: null,
          maxHitCharacterName: null,
        }}
      />,
    );
    expect(html).toContain("最高伤害");
    expect(html).not.toContain("早雾");
    expect(html).not.toContain("<img");
  });

  it("does not render the max hit metric when it is disabled", () => {
    const html = renderToStaticMarkup(
      <MainDpsMetrics metrics={["team_dps"]} summary={SUMMARY} />,
    );
    expect(html).toContain("队伍 DPS");
    expect(html).not.toContain("最高伤害");
  });
});
