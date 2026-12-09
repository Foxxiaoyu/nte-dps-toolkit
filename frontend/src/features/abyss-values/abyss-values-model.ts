import type { AbyssCurrentTeamAvailabilitySnapshot } from "@/lib/tauri/generated/AbyssCurrentTeamAvailabilitySnapshot";
import type { AbyssFloorSnapshot } from "@/lib/tauri/generated/AbyssFloorSnapshot";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";
import type { AbyssPredictionTeamsSnapshot } from "@/lib/tauri/generated/AbyssPredictionTeamsSnapshot";
import type { AbyssRoute } from "@/lib/tauri/generated/AbyssRoute";
import type { AbyssRouteMetaSnapshot } from "@/lib/tauri/generated/AbyssRouteMetaSnapshot";
import type { AbyssSeasonSnapshot } from "@/lib/tauri/generated/AbyssSeasonSnapshot";
import type { AbyssStarThresholdSnapshot } from "@/lib/tauri/generated/AbyssStarThresholdSnapshot";
import type { AbyssTeamSnapshot } from "@/lib/tauri/generated/AbyssTeamSnapshot";

export interface AbyssFloorKey {
  season: number;
  floor: number;
}

export interface AbyssWaveSummary {
  wave: number | null;
  hp: number;
  monsterCount: number;
}

export interface MonsterResistanceEntry {
  key: string;
  attribute: string | null;
  labelKey: string;
  value: number;
  isWeak: boolean;
  isHigh: boolean;
}

export interface MonsterStatPair {
  key: string;
  value: number;
  isPercent: boolean;
}

export interface MonsterStatBreakdown {
  hpMaxBase: number;
  atkBase: number | null;
  defBase: number | null;
  unbalMax: number | null;
  unbalReduceReset: number | null;
  tenacityRecoverSpeed: number | null;
  resistances: MonsterResistanceEntry[];
  immunities: MonsterStatPair[];
  secondaryActiveStats: MonsterStatPair[];
  allRawStats: MonsterStatPair[];
}

const ELEMENT_LABEL_KEYS: Readonly<Record<string, string>> = {
  光: "Cosmos",
  暗: "Chaos",
  灵: "Nature",
  咒: "Incantation",
  魂: "Psyche",
  相: "Lakshana",
};

export function elementLabelKey(element: string): string {
  return ELEMENT_LABEL_KEYS[element] ?? element;
}

const RESISTANCE_SPECS: ReadonlyArray<{
  key: string;
  attribute: string | null;
  labelKey: string;
}> = [
  { key: "DamageResistCosmosBase", attribute: "光", labelKey: "Cosmos" },
  { key: "DamageResistChaosBase", attribute: "暗", labelKey: "Chaos" },
  { key: "DamageResistNatureBase", attribute: "灵", labelKey: "Nature" },
  {
    key: "DamageResistIncantationBase",
    attribute: "咒",
    labelKey: "Incantation",
  },
  { key: "DamageResistPsycheBase", attribute: "魂", labelKey: "Psyche" },
  { key: "DamageResistLakshanaBase", attribute: "相", labelKey: "Lakshana" },
  {
    key: "DamageResistPsychicallyBase",
    attribute: null,
    labelKey: "Psychic DMG",
  },
  { key: "DamageResistNormalBase", attribute: null, labelKey: "Normal DMG" },
];

const CORE_STAT_KEYS = new Set(["HPMaxBase", "AtkBase", "DefBase", "UnbalMax"]);

const DEFAULT_UNITY_STAT_KEYS = new Set([
  "SumCosmosEfficiency",
  "SumChaosEfficiency",
  "SumNatureEfficiency",
  "SumIncantationEfficiency",
  "SumPsycheEfficiency",
  "SumLakshanaEfficiency",
  "UnbalAccrueEfficiencyBase",
  "UnbalAntiAccrueEfficiencyBase",
]);

const RESISTANCE_KEY_SET = new Set(RESISTANCE_SPECS.map((spec) => spec.key));

export function isPercentStatKey(key: string): boolean {
  return (
    key.startsWith("DamageResist") ||
    key.startsWith("DamageUp") ||
    key.endsWith("Up") ||
    key === "CritBase" ||
    key === "CritDamageBase" ||
    key === "DefIgnore" ||
    key === "DamageBaseAdd"
  );
}

export function routeLabelKey(route: AbyssRoute | null): string {
  switch (route) {
    case "first":
      return "Ascending Line";
    case "middle":
      return "Middle Line";
    case "second":
      return "Descending Line";
    default:
      return "Full floor config";
  }
}

export function routeTeam(
  teams: AbyssPredictionTeamsSnapshot,
  route: AbyssRoute,
): AbyssTeamSnapshot | null {
  switch (route) {
    case "first":
      return teams.upper;
    case "middle":
      return teams.middle;
    case "second":
      return teams.lower;
  }
}

export function routeCurrentTeamAvailable(
  availability: AbyssCurrentTeamAvailabilitySnapshot,
  route: AbyssRoute,
): boolean {
  switch (route) {
    case "first":
      return availability.upper;
    case "middle":
      return availability.middle;
    case "second":
      return availability.lower;
  }
}

export function initialFloorKey(
  seasons: readonly AbyssSeasonSnapshot[],
): AbyssFloorKey | null {
  const latest = seasons.at(-1);
  const floor = latest?.floors[0];
  return floor
    ? {
        season: floor.season,
        floor: floor.floor,
      }
    : null;
}

export function findSeason(
  seasons: readonly AbyssSeasonSnapshot[],
  seasonNumber: number | null,
): AbyssSeasonSnapshot | null {
  if (seasonNumber === null) return null;
  return seasons.find((season) => season.season === seasonNumber) ?? null;
}

export function findFloor(
  seasons: readonly AbyssSeasonSnapshot[],
  key: AbyssFloorKey | null,
): AbyssFloorSnapshot | null {
  if (!key) return null;
  return (
    seasons
      .find((season) => season.season === key.season)
      ?.floors.find((floor) => floor.floor === key.floor) ?? null
  );
}

export function filterMonsters(
  monsters: readonly AbyssMonsterSnapshot[],
  query: string,
): AbyssMonsterSnapshot[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return [...monsters];
  return monsters.filter((monster) =>
    [
      monster.name,
      monster.packId,
      monster.attributeId,
      monster.monsterId,
      monster.monsterPoolId ?? "",
    ].some((value) => value.toLocaleLowerCase().includes(normalized)),
  );
}

export function monstersForRoute(
  monsters: readonly AbyssMonsterSnapshot[],
  route: AbyssRoute,
): AbyssMonsterSnapshot[] {
  return monsters.filter((monster) => monster.route === route);
}

export function floorRoutes(
  floor: AbyssFloorSnapshot,
): AbyssRouteMetaSnapshot[] {
  if (floor.routes.length > 0) return floor.routes;
  const routeOrder: AbyssRoute[] = ["first", "middle", "second"];
  const present = new Set(
    floor.monsters
      .map((monster) => monster.route)
      .filter((route): route is AbyssRoute => route !== null),
  );
  return routeOrder
    .filter((route) => present.has(route))
    .map((route) => ({
      route,
      name: null,
      maxSeconds: floor.maxSeconds,
      starThresholds: floor.starThresholds,
      recommendedElements:
        route === "first"
          ? floor.recommendedElements.firstHalf
          : route === "middle"
            ? floor.recommendedElements.middle
            : floor.recommendedElements.secondHalf,
      buff: null,
    }));
}

export function isThreeStageFloor(floor: AbyssFloorSnapshot): boolean {
  const routes = floorRoutes(floor);
  return (
    floor.timerMode === "independent" ||
    routes.length >= 3 ||
    routes.some((item) => item.route === "middle")
  );
}

export function defaultStarTarget(
  thresholds: readonly AbyssStarThresholdSnapshot[],
  maxSeconds: number | null,
): number {
  const best = thresholds.reduce(
    (highest, threshold) =>
      threshold.stars > highest.stars ? threshold : highest,
    { stars: 0, seconds: Math.min(maxSeconds ?? 300, 300) },
  );
  return best.seconds > 0 ? best.seconds : 300;
}

export function achievedStars(
  clearSeconds: number | null,
  thresholds: readonly AbyssStarThresholdSnapshot[],
): number {
  if (
    clearSeconds === null ||
    !Number.isFinite(clearSeconds) ||
    clearSeconds <= 0
  ) {
    return 0;
  }
  let best = 0;
  for (const threshold of thresholds) {
    if (clearSeconds <= threshold.seconds && threshold.stars > best) {
      best = threshold.stars;
    }
  }
  return best;
}

export function splitSharedTarget(
  totalSeconds: number,
  upperRatio = 0.5,
): { upper: number; lower: number } {
  const safeTotal = Math.max(2, Math.round(totalSeconds));
  const clampedRatio = Math.min(0.99, Math.max(0.01, upperRatio));
  const upper = Math.min(
    safeTotal - 1,
    Math.max(1, Math.round(safeTotal * clampedRatio)),
  );
  return { upper, lower: safeTotal - upper };
}

export function monsterTotalHp(monster: AbyssMonsterSnapshot): number {
  return monster.hpMaxBase * monster.count;
}

export function lineTotalHp(monsters: readonly AbyssMonsterSnapshot[]): number {
  return monsters.reduce(
    (total, monster) => total + monsterTotalHp(monster),
    0,
  );
}

export function requiredDps(
  monsters: readonly AbyssMonsterSnapshot[],
  seconds: number,
): number | null {
  const hp = lineTotalHp(monsters);
  return Number.isFinite(seconds) && seconds > 0 && hp > 0
    ? hp / seconds
    : null;
}

export function predictedSeconds(
  monsters: readonly AbyssMonsterSnapshot[],
  team: AbyssTeamSnapshot | null,
): number | null {
  const hp = lineTotalHp(monsters);
  return team && team.dps > 0 && hp > 0 ? hp / team.dps : null;
}

export function teamHeaderMembers(
  team: AbyssTeamSnapshot,
): AbyssTeamSnapshot["members"] {
  return team.members.slice(0, 4);
}

export function summarizeWaves(
  monsters: readonly AbyssMonsterSnapshot[],
): AbyssWaveSummary[] {
  const waves = new Map<number | null, AbyssWaveSummary>();
  for (const monster of monsters) {
    const summary = waves.get(monster.wave) ?? {
      wave: monster.wave,
      hp: 0,
      monsterCount: 0,
    };
    summary.hp += monsterTotalHp(monster);
    summary.monsterCount += monster.count;
    waves.set(monster.wave, summary);
  }
  return [...waves.values()].sort(
    (left, right) =>
      (left.wave ?? Number.MAX_SAFE_INTEGER) -
      (right.wave ?? Number.MAX_SAFE_INTEGER),
  );
}

export function extractMonsterBreakdown(
  monster: AbyssMonsterSnapshot,
): MonsterStatBreakdown {
  const props = monster.rawProps;
  const rawResistValues = RESISTANCE_SPECS.map(
    (spec) => props[spec.key],
  ).filter(
    (value): value is number =>
      typeof value === "number" && Number.isFinite(value),
  );
  const maxResist =
    rawResistValues.length > 0 ? Math.max(...rawResistValues) : 0;
  const minResist =
    rawResistValues.length > 0 ? Math.min(...rawResistValues) : 0;
  const hasResistanceSpread = maxResist - minResist > 0.01;

  const resistances: MonsterResistanceEntry[] = [];
  for (const spec of RESISTANCE_SPECS) {
    const value = props[spec.key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    resistances.push({
      key: spec.key,
      attribute: spec.attribute,
      labelKey: spec.labelKey,
      value,
      isWeak: hasResistanceSpread && value <= minResist + 0.001,
      isHigh: value >= 0.5,
    });
  }

  const immunities: MonsterStatPair[] = [];
  const secondaryActiveStats: MonsterStatPair[] = [];
  const allRawStats: MonsterStatPair[] = [];

  for (const [key, value] of Object.entries(props)) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const isPercent = isPercentStatKey(key);
    allRawStats.push({ key, value, isPercent });

    if (key.startsWith("DamageImmu")) {
      if (value > 0) {
        immunities.push({ key, value, isPercent: false });
      }
      continue;
    }
    if (CORE_STAT_KEYS.has(key) || RESISTANCE_KEY_SET.has(key)) {
      continue;
    }
    if (value === 0) continue;
    if (DEFAULT_UNITY_STAT_KEYS.has(key) && Math.abs(value - 1) < 1e-6) {
      continue;
    }
    secondaryActiveStats.push({ key, value, isPercent });
  }

  return {
    hpMaxBase: monster.hpMaxBase,
    atkBase: typeof props.AtkBase === "number" ? props.AtkBase : null,
    defBase: typeof props.DefBase === "number" ? props.DefBase : null,
    unbalMax: typeof props.UnbalMax === "number" ? props.UnbalMax : null,
    unbalReduceReset:
      typeof props.UnbalReduceReset === "number" && props.UnbalReduceReset > 0
        ? props.UnbalReduceReset
        : null,
    tenacityRecoverSpeed:
      typeof props.TenacityRecoverSpeed === "number" &&
      props.TenacityRecoverSpeed > 0
        ? props.TenacityRecoverSpeed
        : null,
    resistances,
    immunities,
    secondaryActiveStats,
    allRawStats,
  };
}

export function formatStatValue(value: number): string {
  if (Math.abs(value) >= 1000 || Number.isInteger(value)) {
    return new Intl.NumberFormat(undefined, {
      maximumFractionDigits: 0,
    }).format(value);
  }
  return value.toFixed(2);
}

export function formatPercent(ratio: number): string {
  const pct = ratio * 100;
  const rounded = Math.round(pct * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

export function formatCompactHp(hp: number, language: string): string {
  if (!Number.isFinite(hp) || hp <= 0) return "0";
  if (language === "zh-CN" || language === "ja") {
    if (hp >= 100_000_000) {
      return `${(hp / 100_000_000).toFixed(2)}${language === "ja" ? "億" : "亿"}`;
    }
    if (hp >= 10_000) {
      return `${(hp / 10_000).toFixed(1)}${language === "ja" ? "万" : "万"}`;
    }
  } else if (hp >= 1_000_000) {
    return `${(hp / 1_000_000).toFixed(2)}M`;
  } else if (hp >= 1_000) {
    return `${(hp / 1_000).toFixed(1)}K`;
  }
  return formatStatValue(hp);
}

export function formatSeconds(seconds: number): string {
  if (seconds >= 60) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds - minutes * 60;
    return `${minutes}m${remainder.toFixed(1).padStart(4, "0")}s`;
  }
  return `${seconds.toFixed(1)}s`;
}

const monsterImages = import.meta.glob<string>("@res/images/monsters/*.png", {
  eager: true,
  query: "?url",
  import: "default",
});

const monsterImagesByStem = new Map(
  Object.entries(monsterImages).map(([path, url]) => [
    path
      .slice(path.lastIndexOf("/") + 1)
      .replace(/\.png$/i, "")
      .toLocaleLowerCase(),
    url,
  ]),
);

export function monsterImageUrl(monsterId: string): string | null {
  for (const stem of monsterImageStemCandidates(monsterId)) {
    const url = monsterImagesByStem.get(stem.toLocaleLowerCase());
    if (url) return url;
  }
  return null;
}

export function monsterImageStemCandidates(monsterId: string): string[] {
  const base = monsterId.replace(/\.[^.]+$/, "");
  const rawCandidates = [base];
  let current = base;
  for (;;) {
    const next = current.replace(/(?:_abyss|_bp|_bf|_b)$/i, "");
    if (next === current) break;
    rawCandidates.push(next);
    current = next;
  }
  const withoutColor = current.replace(/_(?:blue|red)$/i, "");
  if (withoutColor !== current) rawCandidates.push(withoutColor);
  const summon = current.split(/_summon/i)[0];
  if (summon && summon !== current) rawCandidates.push(summon);
  const double = current.split(/_double_/i)[0];
  if (double && double !== current) rawCandidates.push(double);
  const withoutNumeric = current.replace(/_\d+$/, "");
  if (withoutNumeric !== current && withoutNumeric.includes("_")) {
    rawCandidates.push(withoutNumeric);
  }

  // Resource filenames normalize numeric path segments (`019` -> `19`,
  // `030` -> `30`) while the authoritative monster ids preserve their UE
  // zero padding. Keep raw candidates first for exact assets, then mirror the
  // canonicalization used by the shared portrait resource loader.
  const candidates = rawCandidates.flatMap((candidate) => [
    candidate,
    canonicalMonsterImageStem(candidate),
  ]);
  return [...new Set(candidates)];
}

function canonicalMonsterImageStem(stem: string): string {
  return stem
    .split("_")
    .filter(Boolean)
    .map((part) => (/^\d+$/.test(part) ? String(Number(part)) : part))
    .join("_");
}
