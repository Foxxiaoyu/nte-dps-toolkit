import { ChevronDown, ChevronRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { t, tf } from "@/lib/i18n";
import type { AbyssValuesSnapshot } from "@/lib/tauri/generated/AbyssValuesSnapshot";
import { cn } from "@/lib/utils";

import { isThreeStageFloor, type AbyssFloorKey } from "./abyss-values-model";

export function AbyssNavigation({
  snapshot,
  selectedFloorKey,
  expandedSeason,
  onExpandSeason,
  onSelectFloor,
}: {
  snapshot: AbyssValuesSnapshot;
  selectedFloorKey: AbyssFloorKey | null;
  expandedSeason: number | null;
  onExpandSeason: (season: number | null) => void;
  onSelectFloor: (key: AbyssFloorKey) => void;
}) {
  const orderedSeasons = [...snapshot.seasons].reverse();
  const latestSeasonNumber = orderedSeasons[0]?.season ?? null;

  return (
    <aside className="flex w-[240px] shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground max-[840px]:w-[208px]">
      <h1 className="shrink-0 px-3 pt-3 pb-2 text-xs font-medium text-muted-foreground">
        {t("Sites")}
      </h1>
      <nav
        className="min-h-0 flex-1 overflow-y-auto px-2 pb-3"
        aria-label={t("Sites")}
      >
        {orderedSeasons.map((season) => {
          const expanded = season.season === expandedSeason;
          const isLatest = season.season === latestSeasonNumber;
          return (
            <div className="mb-1.5" key={season.season}>
              <button
                className={cn(
                  "flex h-8 w-full items-center gap-1.5 rounded-md border px-2 text-left text-sm transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  expanded
                    ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90"
                    : "border-transparent bg-card",
                )}
                type="button"
                aria-expanded={expanded}
                onClick={() => onExpandSeason(expanded ? null : season.season)}
              >
                {expanded ? (
                  <ChevronDown
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                ) : (
                  <ChevronRight
                    className="size-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="min-w-0 flex-1 truncate font-medium">
                  {season.name || tf("Season {}", [String(season.season)])}
                </span>
                {isLatest ? (
                  <Badge
                    className="h-4 px-1.5"
                    variant={expanded ? "secondary" : "outline"}
                  >
                    {t("Latest")}
                  </Badge>
                ) : null}
                <span className="shrink-0 text-xs tabular-nums opacity-75">
                  {tf("{} floors", [String(season.floors.length)])}
                </span>
              </button>
              {expanded ? (
                <div className="mt-1 ml-2.5 space-y-0.5 border-l pl-1.5">
                  {season.floors.map((floor) => {
                    const selected =
                      selectedFloorKey?.season === floor.season &&
                      selectedFloorKey.floor === floor.floor;
                    const threeStage = isThreeStageFloor(floor);
                    return (
                      <button
                        className={cn(
                          "flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-left text-xs transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          selected &&
                            "bg-primary text-primary-foreground hover:bg-primary/90",
                        )}
                        key={floor.floor}
                        type="button"
                        aria-current={selected ? "page" : undefined}
                        onClick={() =>
                          onSelectFloor({
                            season: floor.season,
                            floor: floor.floor,
                          })
                        }
                      >
                        <span className="min-w-0 flex-1 truncate text-sm">
                          {floor.name || tf("Floor {}", [String(floor.floor)])}
                        </span>
                        {threeStage ? (
                          <Badge
                            className="h-4 px-1.5"
                            variant={selected ? "secondary" : "outline"}
                          >
                            {t("Three-Stage")}
                          </Badge>
                        ) : (
                          <span className="shrink-0 tabular-nums opacity-75">
                            {tf("{} monsters / {} waves", [
                              String(floor.monsterCount),
                              String(floor.waveCount),
                            ])}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
