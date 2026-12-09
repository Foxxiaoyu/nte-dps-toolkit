import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";
import { setFrontendLanguage } from "@/lib/i18n";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";

import { AbyssLineSection } from "./abyss-line-section";
import { AbyssMonsterDetail } from "./abyss-monster-detail";

const SAMPLE_BOSS: AbyssMonsterSnapshot = {
  packId: "Abyss_17_12_2_1:1:1:Abyss_17_12_2_1_boss_33_BP:0",
  attributeId: "Abyss_17_12_2_1_boss_33_BP",
  monsterPoolId: "Abyss_17_12_2_1",
  monsterId: "boss_33_BP",
  name: "囿巢鸟",
  count: 1,
  level: 90,
  route: "second",
  wave: 1,
  isBoss: true,
  hpMaxBase: 5_461_864,
  rawProps: {
    HPMaxBase: 5_461_864,
    AtkBase: 2726,
    AtkAdd: 0,
    DefBase: 1080,
    UnbalMax: 50,
    UnbalReduceReset: 5,
    TenacityRecoverSpeed: 100,
    DamageResistCosmosBase: 0.3,
    DamageResistChaosBase: 0.1,
    DamageResistNatureBase: 0.3,
    DamageResistIncantationBase: 0.3,
    DamageResistPsycheBase: 0.1,
    DamageResistLakshanaBase: 0.3,
    DamageResistPsychicallyBase: 0.3,
    DamageResistNormalBase: 0.3,
  },
};

describe("abyss values components", () => {
  beforeEach(() => setFrontendLanguage("en"));

  it("renders monster core metrics, localized resistance labels, and collapsible raw stats", () => {
    const html = renderToStaticMarkup(
      <AbyssMonsterDetail monster={SAMPLE_BOSS} />,
    );

    expect(html).toContain("囿巢鸟");
    expect(html).toContain("5,461,864");
    expect(html).toContain("2,726");
    expect(html).toContain("1,080");
    expect(html).toContain("10%");
    expect(html).toContain("30%");
    expect(html).toContain("Chaos");
    expect(html).toContain("Psyche");
    expect(html).toContain("Tenacity recovery speed");
    expect(html).toContain("<details");
    expect(html).toContain("<table");
  });

  it("renders three-stage route buffs, recommended elements, and star thresholds without empty placeholders", () => {
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AbyssLineSection
          route="middle"
          title="终点站 中行线"
          monsters={[SAMPLE_BOSS]}
          team={{
            dps: 40_000,
            members: [{ id: 1001, dps: 40_000, name: "A" }],
          }}
          canImportCurrent={false}
          selectedPackId={SAMPLE_BOSS.packId}
          recommendedElements={["咒", "魂"]}
          timerMode="independent"
          maxSeconds={300}
          thresholds={[
            { stars: 1, seconds: 300 },
            { stars: 2, seconds: 210 },
            { stars: 3, seconds: 150 },
          ]}
          buff={{
            id: "abyss_15_buff_01",
            name: "众生回唱",
            description: "召唤物伤害提高15%。",
          }}
          pending={false}
          onSelectMonster={() => {}}
          onClearTeam={() => {}}
          onImportTeam={() => {}}
          onImportCurrent={() => {}}
        />
      </TooltipProvider>,
    );

    expect(html).toContain("终点站 中行线");
    expect(html).toContain("众生回唱");
    expect(html).toContain("召唤物伤害提高15%。");
    expect(html).toContain("★3 2m30.0s");
    expect(html).not.toContain(">-<");
  });

  it("uses allocated shared seconds instead of full floor timer on traditional two-route floors", () => {
    const sharedBoss: AbyssMonsterSnapshot = {
      ...SAMPLE_BOSS,
      hpMaxBase: 4_812_345,
      route: "first",
    };
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AbyssLineSection
          route="first"
          title="上行线"
          monsters={[sharedBoss]}
          team={null}
          canImportCurrent={false}
          selectedPackId={sharedBoss.packId}
          recommendedElements={["暗", "光"]}
          timerMode="shared"
          maxSeconds={600}
          thresholds={[
            { stars: 1, seconds: 600 },
            { stars: 2, seconds: 420 },
            { stars: 3, seconds: 300 },
          ]}
          allocatedSeconds={150}
          maxAllocatedSeconds={299}
          onAllocatedSecondsChange={() => {}}
          buff={null}
          pending={false}
          onSelectMonster={() => {}}
          onClearTeam={() => {}}
          onImportTeam={() => {}}
          onImportCurrent={() => {}}
        />
      </TooltipProvider>,
    );

    expect(html).toContain("32,082");
    expect(html).not.toContain("16,041");
    expect(html).not.toContain("★3 5m00.0s");
  });

  it("computes route HP, required DPS, and clear time from unfiltered monsters while rendering only visibleMonsters", () => {
    const firstMonster: AbyssMonsterSnapshot = {
      ...SAMPLE_BOSS,
      packId: "pack:boss",
      name: "Boss Alpha",
      hpMaxBase: 3_000_000,
      route: "first",
    };
    const secondMonster: AbyssMonsterSnapshot = {
      ...SAMPLE_BOSS,
      packId: "pack:mob",
      name: "Guard Beta",
      hpMaxBase: 1_500_000,
      route: "first",
      isBoss: false,
    };
    const html = renderToStaticMarkup(
      <TooltipProvider>
        <AbyssLineSection
          route="first"
          sectionKey="17:12:first"
          title="Ascending Line"
          monsters={[firstMonster, secondMonster]}
          visibleMonsters={[firstMonster]}
          team={{
            dps: 45_000,
            members: [{ id: 1001, dps: 45_000, name: "A" }],
          }}
          canImportCurrent={false}
          selectedPackId={firstMonster.packId}
          recommendedElements={["咒", "魂"]}
          timerMode="independent"
          maxSeconds={300}
          thresholds={[{ stars: 3, seconds: 150 }]}
          buff={null}
          pending={false}
          onSelectMonster={() => {}}
          onClearTeam={() => {}}
          onImportTeam={() => {}}
          onImportCurrent={() => {}}
        />
      </TooltipProvider>,
    );

    // Unfiltered total HP = 4,500,000, Need DPS @ 150s = 30,000, Est @ 45k DPS = 100.0s (1m40.0s)
    expect(html).toContain('title="4,500,000"');
    expect(html).toContain("2 enemies / 2 kinds");
    expect(html).toContain("30,000");
    expect(html).toContain("1m40.0s");
    expect(html).toContain("Incantation");
    expect(html).toContain("Psyche");
    // Only the visible filtered monster chip is rendered
    expect(html).toContain("Boss Alpha");
    expect(html).not.toContain("Guard Beta");
  });
});
