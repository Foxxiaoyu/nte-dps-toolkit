import { useCharacterAvatar } from "@/hooks/use-character-avatar";
import { t, tf } from "@/lib/i18n";
import type { MainDpsDetailSnapshot } from "@/lib/tauri/generated/MainDpsDetailSnapshot";
import { cn } from "@/lib/utils";

import { formatDuration, formatMainMetric } from "./main-dps-model";
import { MetricOwner } from "./main-dps-metrics";

export function DetailSummary({
  snapshot,
}: {
  snapshot: MainDpsDetailSnapshot;
}) {
  const avatar = useCharacterAvatar(snapshot.characterId);
  const maxHitOwner =
    snapshot.metrics.maxHitCharacterId !== null &&
    snapshot.metrics.maxHitCharacterName !== null
      ? {
          characterId: snapshot.metrics.maxHitCharacterId,
          name: snapshot.metrics.maxHitCharacterName,
        }
      : null;
  const secondaryMetrics = [
    ["DPS", formatMainMetric(snapshot.metrics.dps), false],
    ["Output Count", String(snapshot.metrics.outputCount), false],
    ["Max Hit Damage", formatMainMetric(snapshot.metrics.maxHitDamage), false],
    [
      "Total Damage Taken",
      formatMainMetric(snapshot.metrics.totalDamageTaken),
      true,
    ],
    ["Combat Time", formatDuration(snapshot.metrics.durationSeconds), false],
  ] as const;

  return (
    <section className="grid min-w-0 grid-cols-[minmax(16rem,0.9fr)_minmax(0,2.1fr)] gap-2 max-[900px]:grid-cols-1">
      <div className="flex min-w-0 flex-col justify-between rounded-xl border bg-card p-3">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="block text-xs font-medium text-muted-foreground">
              {t("Total Output")}
            </span>
            <strong className="mt-0.5 block truncate font-mono text-2xl font-medium tabular-nums">
              {formatMainMetric(snapshot.metrics.totalOutput)}
            </strong>
          </span>
          {snapshot.kind === "character" && (
            <span className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 text-right">
                <strong className="block truncate text-sm">
                  {snapshot.characterName}
                </strong>
                <span className="block truncate text-xs text-muted-foreground">
                  {tf("Character ID {}", [String(snapshot.characterId)])}
                </span>
              </span>
              <span
                className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-xl font-semibold"
                style={{
                  backgroundColor: snapshot.characterColor ?? undefined,
                }}
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt=""
                    className="size-full object-cover"
                    draggable={false}
                  />
                ) : (
                  snapshot.characterName?.slice(0, 1)
                )}
              </span>
            </span>
          )}
        </div>
        <p className="mt-2 border-t pt-2 text-xs text-muted-foreground">
          {tf(
            "Confirmed output {} ({} hits) / candidate output {} ({} hits, {}% of total output)",
            [
              formatMainMetric(snapshot.direction.confirmedOutput),
              String(snapshot.direction.confirmedHits),
              formatMainMetric(snapshot.direction.candidateOutput),
              String(snapshot.direction.candidateHits),
              snapshot.direction.candidateSharePercent.toFixed(1),
            ],
          )}
        </p>
      </div>

      <div className="grid min-w-0 grid-cols-5 divide-x rounded-xl border bg-card max-[760px]:grid-cols-2">
        {secondaryMetrics.map(([label, value, danger]) => (
          <div
            key={label}
            className="flex min-w-0 flex-col justify-center px-3 py-2 text-center"
          >
            <strong
              className={cn(
                "block truncate font-mono text-xl font-medium tabular-nums",
                danger && "text-destructive",
              )}
            >
              {value}
            </strong>
            <span className="flex min-w-0 items-center justify-center gap-1 text-xs text-muted-foreground">
              <span className="shrink-0">{t(label)}</span>
              {label === "Max Hit Damage" && maxHitOwner !== null && (
                <MetricOwner
                  characterId={maxHitOwner.characterId}
                  name={maxHitOwner.name}
                />
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
