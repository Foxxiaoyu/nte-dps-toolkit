import { ChevronRight, ShieldAlert } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { characterAttributeUrl } from "@/lib/character-attribute";
import { t, tf, useFrontendLanguage } from "@/lib/i18n";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";
import { cn } from "@/lib/utils";

import { MonsterPortrait } from "./abyss-line-section";
import {
  extractMonsterBreakdown,
  formatCompactHp,
  formatPercent,
  formatStatValue,
  monsterImageUrl,
  monsterTotalHp,
  routeLabelKey,
  type MonsterStatPair,
} from "./abyss-values-model";

const MONSTER_STAT_LABEL_KEYS: Readonly<Record<string, string>> = {
  AtkAdd: "Additional attack",
  AtkBase: "Base Attack",
  AtkUp: "Attack bonus",
  ChargeGetEfficiencyBase: "Charge efficiency",
  ChargeMax: "Maximum charge",
  CritBase: "Critical rate",
  CritDamageBase: "Critical damage",
  DamageBaseAdd: "General damage bonus",
  DamageImmuChaos: "Chaos immunity",
  DamageImmuCosmos: "Cosmos immunity",
  DamageImmuIncantation: "Incantation immunity",
  DamageImmuLakshana: "Lakshana immunity",
  DamageImmuNature: "Nature immunity",
  DamageImmuNormal: "Normal immunity",
  DamageImmuPsyche: "Psyche immunity",
  DamageImmuPsychically: "Psychic immunity",
  DamageResistChaosBase: "Chaos resistance",
  DamageResistCosmosBase: "Cosmos resistance",
  DamageResistIncantationBase: "Incantation resistance",
  DamageResistLakshanaBase: "Lakshana resistance",
  DamageResistNatureBase: "Nature resistance",
  DamageResistNormalBase: "Normal resistance",
  DamageResistPsycheBase: "Psyche resistance",
  DamageResistPsychicallyBase: "Psychic resistance",
  DamageUpChaosBase: "Chaos damage bonus",
  DamageUpCosmosBase: "Cosmos damage bonus",
  DamageUpGeneralBase: "General damage bonus",
  DamageUpIncantationBase: "Incantation damage bonus",
  DamageUpLakshanaBase: "Lakshana damage bonus",
  DamageUpNatureBase: "Nature damage bonus",
  DamageUpNormalBase: "Normal damage bonus",
  DamageUpPsycheBase: "Psyche damage bonus",
  DamageUpPsychicallyBase: "Psychic damage bonus",
  DefAdd: "Additional defense",
  DefBase: "Base Defense",
  DefIgnore: "Defense ignore",
  DefUp: "Defense bonus",
  HPMaxAdd: "Additional max HP",
  HPMaxBase: "Base Max HP",
  HPMaxUp: "Max HP bonus",
  MagAdd: "Additional resonance",
  MagBase: "Base resonance",
  MagUp: "Resonance bonus",
  SatietyMax: "Maximum satiety",
  ShieldEfficiency: "Shield efficiency",
  StrengthGetEfficiency: "Stamina recovery efficiency",
  StrengthUseEfficiency: "Stamina consumption efficiency",
  SumChaosEfficiency: "Total Chaos efficiency",
  SumCosmosEfficiency: "Total Cosmos efficiency",
  SumIncantationEfficiency: "Total Incantation efficiency",
  SumLakshanaEfficiency: "Total Lakshana efficiency",
  SumNatureEfficiency: "Total Nature efficiency",
  SumPsycheEfficiency: "Total Psyche efficiency",
  TenacityRecoverSpeed: "Tenacity recovery speed",
  TenacityResetTime: "Tenacity reset time",
  TractionMass: "Traction mass",
  UnbalAccrueEfficiencyBase: "Unbalance accumulation efficiency",
  UnbalAntiAccrueEfficiencyBase: "Unbalance accumulation resistance",
  UnbalIntensityAdd: "Additional unbalance intensity",
  UnbalIntensityBase: "Unbalance intensity",
  UnbalIntensityUp: "Unbalance intensity bonus",
  UnbalMax: "Maximum unbalance",
  UnbalReduceNatur: "Natural unbalance reduction",
  UnbalReduceReset: "Unbalance reset reduction",
  UnbaleBonus: "Unbalance bonus",
};

function formatMonsterStatKey(key: string): string {
  return key
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
}

function statLabel(key: string): string {
  const labelKey = MONSTER_STAT_LABEL_KEYS[key];
  return labelKey ? t(labelKey) : formatMonsterStatKey(key);
}

function formatPairValue(pair: MonsterStatPair): string {
  if (pair.isPercent && pair.value !== 0) {
    return formatPercent(pair.value);
  }
  return formatStatValue(pair.value);
}

export function AbyssMonsterDetail({
  monster,
}: {
  monster: AbyssMonsterSnapshot;
}) {
  const language = useFrontendLanguage();
  const image = monsterImageUrl(monster.monsterId);
  const breakdown = extractMonsterBreakdown(monster);
  const totalHp = monsterTotalHp(monster);

  return (
    <section className="rounded-lg border bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-3 border-b pb-3">
        <MonsterPortrait monster={monster} url={image} className="size-14" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-xl font-semibold text-foreground">
              {monster.name}
            </h3>
            {monster.isBoss ? (
              <Badge variant="destructive">{t("Boss")}</Badge>
            ) : null}
            {monster.level !== null ? (
              <Badge variant="secondary" className="tabular-nums">
                {tf("Level {}", [String(monster.level)])}
              </Badge>
            ) : null}
            <Badge variant="outline">
              {t(routeLabelKey(monster.route))}
              {monster.wave !== null
                ? ` / ${tf("Wave {}", [String(monster.wave)])}`
                : ""}
            </Badge>
            <Badge variant="outline" className="tabular-nums">
              {tf("Count ×{}", [String(monster.count)])}
            </Badge>
          </div>
          <p
            className="mt-1 truncate font-mono text-xs text-muted-foreground"
            title={`${monster.monsterId} / ${monster.attributeId}`}
          >
            {monster.monsterId} / {monster.attributeId}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <CoreMetricCard
          label={t("Single HP")}
          value={formatStatValue(breakdown.hpMaxBase)}
          sub={
            monster.count > 1
              ? tf("Total HP {}", [formatStatValue(totalHp)])
              : formatCompactHp(breakdown.hpMaxBase, language)
          }
        />
        <CoreMetricCard
          label={t("Base Attack")}
          value={
            breakdown.atkBase !== null
              ? formatStatValue(breakdown.atkBase)
              : "-"
          }
        />
        <CoreMetricCard
          label={t("Base Defense")}
          value={
            breakdown.defBase !== null
              ? formatStatValue(breakdown.defBase)
              : "-"
          }
        />
        <CoreMetricCard
          label={t("Toughness")}
          value={
            breakdown.unbalMax !== null
              ? formatStatValue(breakdown.unbalMax)
              : "-"
          }
          sub={
            breakdown.unbalReduceReset !== null &&
            breakdown.tenacityRecoverSpeed !== null
              ? tf("Reset {}s / Recover {}", [
                  formatStatValue(breakdown.unbalReduceReset),
                  formatStatValue(breakdown.tenacityRecoverSpeed),
                ])
              : undefined
          }
        />
      </div>

      {breakdown.resistances.length > 0 ? (
        <div className="mt-3">
          <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">
            {t("Elemental Resistances")}
          </h4>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
            {breakdown.resistances.map((entry) => {
              const iconUrl = entry.attribute
                ? characterAttributeUrl(entry.attribute)
                : null;
              const label = t(entry.labelKey);
              return (
                <div
                  key={entry.key}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-md border px-2 py-1.5 text-xs",
                    entry.isWeak
                      ? "border-success/40 bg-success/10 text-success"
                      : entry.isHigh
                        ? "border-warning/40 bg-warning/10 text-warning"
                        : "bg-background text-muted-foreground",
                  )}
                  title={`${statLabel(entry.key)}: ${formatPercent(entry.value)}`}
                >
                  <span className="flex items-center gap-1">
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt=""
                        className="size-3.5 shrink-0 object-contain"
                        draggable={false}
                      />
                    ) : null}
                    <span
                      className={cn(
                        "font-medium",
                        entry.isWeak ? "text-success" : "text-foreground",
                      )}
                    >
                      {label}
                    </span>
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatPercent(entry.value)}
                  </span>
                  {entry.isWeak ? (
                    <span className="text-xs font-medium">{t("Weakness")}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {breakdown.immunities.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-medium text-destructive">
            <ShieldAlert className="size-3.5" aria-hidden="true" />
            {t("Immunities")}
          </span>
          {breakdown.immunities.map((entry) => (
            <Badge key={entry.key} variant="destructive">
              {statLabel(entry.key)}
            </Badge>
          ))}
        </div>
      ) : null}

      {breakdown.secondaryActiveStats.length > 0 ? (
        <div className="mt-3">
          <h4 className="mb-1.5 text-xs font-medium text-muted-foreground">
            {t("Other active stats")}
          </h4>
          <StatTable
            label={t("Other active stats")}
            rows={breakdown.secondaryActiveStats}
          />
        </div>
      ) : null}

      <details className="ui-disclosure mt-3 rounded-md border bg-background">
        <summary className="ui-disclosure-summary px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <ChevronRight
            className="ui-disclosure-chevron size-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>
            {tf("All raw stat fields ({})", [
              String(breakdown.allRawStats.length),
            ])}
          </span>
        </summary>
        <div className="border-t p-2">
          <StatTable
            label={t("Per-enemy stat fields")}
            rows={breakdown.allRawStats}
            rawMode
          />
        </div>
      </details>
    </section>
  );
}

function CoreMetricCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-md border bg-background px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-mono text-xl font-semibold text-foreground tabular-nums">
        {value}
      </p>
      {sub ? (
        <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground tabular-nums">
          {sub}
        </p>
      ) : null}
    </div>
  );
}

function StatTable({
  label,
  rows,
  rawMode = false,
}: {
  label: string;
  rows: MonsterStatPair[];
  rawMode?: boolean;
}) {
  return (
    <div
      className="ui-table-region max-h-80 rounded-md border"
      tabIndex={0}
      role="region"
      aria-label={label}
    >
      <table className="ui-stat-table text-xs">
        <thead>
          <tr>
            <th
              scope="col"
              className="border-b px-3 py-1.5 text-left font-medium text-muted-foreground"
            >
              {t("Stat")}
            </th>
            <th
              scope="col"
              className="border-b px-3 py-1.5 text-right font-medium text-muted-foreground"
            >
              {t("Value")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const displayName = statLabel(row.key);
            return (
              <tr
                key={row.key}
                className="border-b last:border-b-0 odd:bg-card even:bg-muted/35"
              >
                <td
                  className="px-3 py-1.5 text-foreground"
                  data-label={t("Stat")}
                  title={row.key}
                >
                  <span>{displayName}</span>
                  {rawMode && displayName !== row.key ? (
                    <span className="ml-2 font-mono text-muted-foreground">
                      {row.key}
                    </span>
                  ) : null}
                </td>
                <td
                  className={cn(
                    "px-3 py-1.5 text-right font-mono tabular-nums",
                    row.value === 0
                      ? "text-muted-foreground/60"
                      : "text-foreground",
                  )}
                  data-label={t("Value")}
                >
                  {rawMode ? formatStatValue(row.value) : formatPairValue(row)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
