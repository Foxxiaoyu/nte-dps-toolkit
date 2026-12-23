import { AnimatedNumber } from "@/components/nte/animated-number";
import { useCharacterAvatar } from "@/hooks/use-character-avatar";
import { t } from "@/lib/i18n";
import type { MainDpsSummarySnapshot } from "@/lib/tauri/generated/MainDpsSummarySnapshot";
import type { MainDpsSnapshot } from "@/lib/tauri/generated/MainDpsSnapshot";
import { cn } from "@/lib/utils";

import { formatDuration, formatMainMetric } from "./main-dps-model";

export function MainDpsMetrics({
  metrics,
  summary,
}: {
  metrics: MainDpsSnapshot["display"]["metrics"];
  summary: MainDpsSummarySnapshot;
}) {
  return (
    <section className="main-dps-metrics grid grid-cols-[repeat(auto-fit,minmax(7rem,1fr))] gap-1.5">
      {metrics.includes("team_dps") && (
        <Metric
          value={summary.teamDps}
          format={formatMainMetric}
          label={t("Team DPS")}
        />
      )}
      {metrics.includes("total_damage") && (
        <Metric
          value={summary.totalDamage}
          format={formatMainMetric}
          label={t("Total Damage")}
        />
      )}
      {metrics.includes("total_damage_taken") && (
        <Metric
          value={summary.totalDamageTaken}
          format={formatMainMetric}
          label={t("Total Damage Taken")}
          danger
        />
      )}
      {metrics.includes("max_hit_damage") && (
        <Metric
          value={summary.maxHitDamage}
          format={formatMainMetric}
          label={t("Max Hit Damage")}
          owner={
            summary.maxHitCharacterId !== null &&
            summary.maxHitCharacterName !== null
              ? {
                  characterId: summary.maxHitCharacterId,
                  name: summary.maxHitCharacterName,
                }
              : null
          }
        />
      )}
      {metrics.includes("duration") && (
        <Metric
          value={summary.durationSeconds}
          format={formatDuration}
          label={t("Time")}
        />
      )}
    </section>
  );
}

function Metric({
  value,
  format,
  label,
  danger = false,
  owner = null,
}: {
  value: number;
  format(value: number): string;
  label: string;
  danger?: boolean;
  owner?: { characterId: number; name: string } | null;
}) {
  return (
    <div className="main-dps-metric min-w-0 overflow-hidden rounded-lg border bg-card px-2 py-1.5 text-center">
      <div className={cn("text-xl tabular-nums", danger && "text-destructive")}>
        <AnimatedNumber value={value} format={format} />
      </div>
      <div className="flex min-w-0 items-center justify-center gap-1 text-xs text-muted-foreground">
        <span className="shrink-0">{label}</span>
        {owner !== null && (
          <MetricOwner characterId={owner.characterId} name={owner.name} />
        )}
      </div>
    </div>
  );
}

export function MetricOwner({
  characterId,
  name,
}: {
  characterId: number;
  name: string;
}) {
  const avatar = useCharacterAvatar(characterId);
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-foreground/80">
      <span className="relative grid size-4 shrink-0 place-items-center overflow-hidden rounded-sm bg-muted text-xs leading-none">
        {name.slice(0, 1)}
        {avatar !== null && (
          <img
            src={avatar}
            alt=""
            className="absolute inset-0 size-full object-cover"
          />
        )}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}
