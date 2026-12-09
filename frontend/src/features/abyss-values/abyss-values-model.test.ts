import { describe, expect, it } from "vitest";

import type { AbyssFloorSnapshot } from "@/lib/tauri/generated/AbyssFloorSnapshot";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";
import type { AbyssSeasonSnapshot } from "@/lib/tauri/generated/AbyssSeasonSnapshot";

import {
  achievedStars,
  defaultStarTarget,
  elementLabelKey,
  extractMonsterBreakdown,
  filterMonsters,
  findFloor,
  floorRoutes,
  formatCompactHp,
  formatPercent,
  formatSeconds,
  initialFloorKey,
  isThreeStageFloor,
  lineTotalHp,
  monsterImageStemCandidates,
  monsterImageUrl,
  monstersForRoute,
  predictedSeconds,
  requiredDps,
  splitSharedTarget,
  summarizeWaves,
  teamHeaderMembers,
} from "./abyss-values-model";

function monster(
  overrides: Partial<AbyssMonsterSnapshot> = {},
): AbyssMonsterSnapshot {
  return {
    packId: "pack:0",
    attributeId: "attribute",
    monsterPoolId: "pool",
    monsterId: "mon_35_Red_BP",
    name: "罐头锡兵",
    count: 2,
    level: 77,
    route: "first",
    wave: 1,
    isBoss: false,
    hpMaxBase: 1000,
    rawProps: { HPMaxBase: 1000 },
    ...overrides,
  };
}

describe("abyss values view model", () => {
  it("uses the latest season and finds the selected floor", () => {
    const seasons = [
      { season: 6, name: null, buff: null, floors: [] },
      {
        season: 7,
        name: "月恒环线",
        buff: null,
        floors: [{ season: 7, floor: 8 }],
      },
    ] as AbyssSeasonSnapshot[];

    const key = initialFloorKey(seasons);
    expect(key).toEqual({ season: 7, floor: 8 });
    expect(findFloor(seasons, key)?.floor).toBe(8);
  });

  it("filters by every stable monster identifier", () => {
    const values = [monster()];

    expect(filterMonsters(values, "锡兵")).toHaveLength(1);
    expect(filterMonsters(values, "PACK:0")).toHaveLength(1);
    expect(filterMonsters(values, "mon_35")).toHaveLength(1);
    expect(filterMonsters(values, "missing")).toHaveLength(0);
  });

  it("calculates line HP, target DPS, predictions, and wave groups", () => {
    const values = [
      monster(),
      monster({
        packId: "pack:1",
        count: 1,
        hpMaxBase: 3000,
        wave: 2,
      }),
    ];

    expect(lineTotalHp(values)).toBe(5000);
    expect(requiredDps(values, 100)).toBe(50);
    expect(predictedSeconds(values, { dps: 100, members: [] })).toBe(50);
    expect(summarizeWaves(values)).toEqual([
      { wave: 1, hp: 2000, monsterCount: 2 },
      { wave: 2, hp: 3000, monsterCount: 1 },
    ]);
    expect(formatSeconds(420)).toBe("7m00.0s");
    expect(formatPercent(0.1)).toBe("10%");
    expect(formatCompactHp(5_461_864, "zh-CN")).toBe("546.2万");
  });

  it("detects three-stage floors and resolves ordered routes with legacy fallback", () => {
    const threeStageFloor: AbyssFloorSnapshot = {
      season: 17,
      seasonName: "缄默环线",
      floor: 12,
      name: "终点站",
      monsterCount: 3,
      waveCount: 1,
      maxSeconds: 300,
      timerMode: "independent",
      starThresholds: [
        { stars: 1, seconds: 300 },
        { stars: 2, seconds: 210 },
        { stars: 3, seconds: 150 },
      ],
      recommendedElements: {
        firstHalf: ["咒", "暗"],
        middle: ["咒", "魂"],
        secondHalf: ["暗", "魂"],
      },
      routes: [],
      monsters: [
        monster({ packId: "up", route: "first", name: "波普" }),
        monster({ packId: "mid", route: "middle", name: "桀桀熊" }),
        monster({ packId: "down", route: "second", name: "囿巢鸟" }),
      ],
    };

    expect(isThreeStageFloor(threeStageFloor)).toBe(true);
    expect(floorRoutes(threeStageFloor).map((item) => item.route)).toEqual([
      "first",
      "middle",
      "second",
    ]);
    expect(monstersForRoute(threeStageFloor.monsters, "middle")).toHaveLength(
      1,
    );
  });

  it("splits shared floor timers across upper and lower halves and scores stars accurately", () => {
    const sharedThresholds = [
      { stars: 1, seconds: 600 },
      { stars: 2, seconds: 420 },
      { stars: 3, seconds: 300 },
    ];
    expect(defaultStarTarget(sharedThresholds, 600)).toBe(300);

    const split = splitSharedTarget(300);
    expect(split).toEqual({ upper: 150, lower: 150 });
    const halfBoss = [monster({ count: 1, hpMaxBase: 4_812_345 })];
    // For shared 300s (150s per half), required DPS is 32,082.3, not 16,041.
    expect(Math.round(requiredDps(halfBoss, split.upper) ?? 0)).toBe(32_082);
    // Custom 40/60 split across 300s -> 120s / 180s.
    expect(splitSharedTarget(300, 0.4)).toEqual({ upper: 120, lower: 180 });

    expect(achievedStars(280, sharedThresholds)).toBe(3);
    expect(achievedStars(350, sharedThresholds)).toBe(2);
    expect(achievedStars(599, sharedThresholds)).toBe(1);
    expect(achievedStars(601, sharedThresholds)).toBe(0);
  });

  it("separates core stats, weak resistances, immunities, and hides zero/unity noise from secondary stats", () => {
    const boss = monster({
      name: "囿巢鸟",
      count: 1,
      level: 90,
      route: "second",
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
        SumChaosEfficiency: 1,
        DamageImmuCosmos: 0,
        DamageImmuNormal: 1,
        DamageResistCosmosBase: 0.3,
        DamageResistChaosBase: 0.1,
        DamageResistNatureBase: 0.3,
        DamageResistIncantationBase: 0.3,
        DamageResistPsycheBase: 0.1,
        DamageResistLakshanaBase: 0.3,
        DamageResistPsychicallyBase: 0.3,
        DamageResistNormalBase: 0.3,
      },
    });

    const breakdown = extractMonsterBreakdown(boss);
    expect(breakdown.atkBase).toBe(2726);
    expect(breakdown.defBase).toBe(1080);
    expect(breakdown.unbalMax).toBe(50);
    expect(
      breakdown.resistances
        .filter((entry) => entry.isWeak)
        .map((entry) => entry.attribute),
    ).toEqual(["暗", "魂"]);
    expect(
      breakdown.resistances
        .filter((entry) => entry.isWeak)
        .map((entry) => entry.labelKey),
    ).toEqual(["Chaos", "Psyche"]);
    expect(elementLabelKey("光")).toBe("Cosmos");
    expect(elementLabelKey("咒")).toBe("Incantation");
    expect(elementLabelKey("相")).toBe("Lakshana");
    expect(breakdown.immunities.map((entry) => entry.key)).toEqual([
      "DamageImmuNormal",
    ]);
    expect(breakdown.secondaryActiveStats.map((entry) => entry.key)).toEqual([
      "UnbalReduceReset",
      "TenacityRecoverSpeed",
    ]);
    expect(breakdown.allRawStats.length).toBe(18);
  });

  it("resolves the same trimmed portrait stems as the original page", () => {
    expect(monsterImageStemCandidates("mon_35_Red_BP")).toEqual(
      expect.arrayContaining(["mon_35_Red_BP", "mon_35_Red", "mon_35"]),
    );
    expect(monsterImageStemCandidates("mon_019_BP")).toContain("mon_19");
    expect(monsterImageStemCandidates("mon_030_BP")).toContain("mon_30");
    expect(monsterImageStemCandidates("Boss_016_BP")).toContain("Boss_16");
    expect(monsterImageStemCandidates("mon_025_double_1_BP")).toContain(
      "mon_25",
    );

    expect(monsterImageUrl("mon_019_BP")).toBeTruthy();
    expect(monsterImageUrl("mon_030_BP")).toBeTruthy();
  });

  it("keeps the original four-avatar team header order", () => {
    const members = Array.from({ length: 6 }, (_, index) => ({
      id: 1000 + index,
      dps: 100 - index,
      name: `角色${index}`,
    }));

    expect(
      teamHeaderMembers({ dps: 500, members }).map((row) => row.id),
    ).toEqual([1000, 1001, 1002, 1003]);
  });
});
