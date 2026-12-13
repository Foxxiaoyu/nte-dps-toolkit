import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  ArrowLeftRight,
  Clock,
  RefreshCw,
  Search,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";

import { FloatingActionNotice } from "@/components/nte/action-notice";
import { DesktopTitlebar } from "@/components/nte/desktop-titlebar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { t, tf, useFrontendLanguage } from "@/lib/i18n";
import { useSettingsPresentation } from "@/lib/settings-presentation";
import { abyssValuesClient } from "@/lib/tauri/abyss-values-client";
import type { AbyssBuffSnapshot } from "@/lib/tauri/generated/AbyssBuffSnapshot";
import type { AbyssFloorSnapshot } from "@/lib/tauri/generated/AbyssFloorSnapshot";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";
import type { AbyssPredictionTeamsSnapshot } from "@/lib/tauri/generated/AbyssPredictionTeamsSnapshot";
import type { AbyssRoute } from "@/lib/tauri/generated/AbyssRoute";
import type { AbyssValuesSnapshot } from "@/lib/tauri/generated/AbyssValuesSnapshot";
import { type CommandError, toCommandError } from "@/lib/tauri/command-error";
import { cn } from "@/lib/utils";

import { AbyssLineSection } from "./abyss-line-section";
import { AbyssMonsterDetail } from "./abyss-monster-detail";
import { AbyssNavigation } from "./abyss-navigation";
import {
  achievedStars,
  defaultStarTarget,
  filterMonsters,
  findFloor,
  findSeason,
  floorRoutes,
  formatCompactHp,
  formatSeconds,
  formatStatValue,
  initialFloorKey,
  isThreeStageFloor,
  lineTotalHp,
  monstersForRoute,
  predictedSeconds,
  requiredDps,
  routeCurrentTeamAvailable,
  routeLabelKey,
  routeTeam,
  splitSharedTarget,
  type AbyssFloorKey,
} from "./abyss-values-model";

type PageState =
  | { status: "loading" }
  | { status: "error"; error: CommandError }
  | { status: "ready"; snapshot: AbyssValuesSnapshot };

export function AbyssValuesPage() {
  useFrontendLanguage();
  const presentation = useSettingsPresentation();
  const [state, setState] = useState<PageState>({ status: "loading" });
  const [selectedFloorKey, setSelectedFloorKey] =
    useState<AbyssFloorKey | null>(null);
  const [expandedSeason, setExpandedSeason] = useState<number | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pending, setPending] = useState(false);
  const [mutationError, setMutationError] = useState<CommandError | null>(null);
  const loadGeneration = useRef(0);
  const pendingRef = useRef(false);

  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setState({ status: "loading" });
    setMutationError(null);
    try {
      const snapshot = await abyssValuesClient.getSnapshot();
      if (generation !== loadGeneration.current) return;
      const initial = initialFloorKey(snapshot.seasons);
      setSelectedFloorKey((current) =>
        findFloor(snapshot.seasons, current) ? current : initial,
      );
      setExpandedSeason((current) => current ?? initial?.season ?? null);
      setSelectedPackId(null);
      setState({ status: "ready", snapshot });
    } catch (error) {
      if (generation !== loadGeneration.current) return;
      setState({ status: "error", error: toCommandError(error) });
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      loadGeneration.current += 1;
    };
  }, [load]);

  const updateTeams = useCallback(
    async (operation: () => Promise<AbyssPredictionTeamsSnapshot>) => {
      if (pendingRef.current) return;
      pendingRef.current = true;
      setPending(true);
      setMutationError(null);
      try {
        const teams = await operation();
        setState((current) =>
          current.status === "ready"
            ? {
                status: "ready",
                snapshot: { ...current.snapshot, teams },
              }
            : current,
        );
      } catch (error) {
        setMutationError(toCommandError(error));
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [],
  );

  const reportImportError = useCallback((message: string) => {
    setMutationError({
      code: "abyss_team_import_failed",
      messageKey: message,
      messageArguments: [],
    });
  }, []);

  return (
    <div
      className={cn(
        "desktop-window-shell",
        !presentation.darkMode && "console-light",
      )}
    >
      <DesktopTitlebar title={t("Abyss monster values")} />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
        {mutationError ? (
          <FloatingActionNotice
            status="error"
            message={t("Operation failed")}
            detail={tf(
              mutationError.messageKey,
              mutationError.messageArguments,
            )}
            onDismiss={() => setMutationError(null)}
          />
        ) : null}
        {state.status === "loading" ? (
          <AbyssValuesLoading />
        ) : state.status === "error" ? (
          <AbyssValuesError error={state.error} onRetry={load} />
        ) : (
          <AbyssValuesReady
            snapshot={state.snapshot}
            selectedFloorKey={selectedFloorKey}
            expandedSeason={expandedSeason}
            selectedPackId={selectedPackId}
            query={query}
            pending={pending}
            onReload={load}
            onQueryChange={setQuery}
            onExpandSeason={setExpandedSeason}
            onSelectFloor={(key) => {
              setSelectedFloorKey(key);
              setExpandedSeason(key.season);
              setSelectedPackId(null);
              setQuery("");
            }}
            onSelectMonster={setSelectedPackId}
            onSwapTeams={(first, second) =>
              updateTeams(() => abyssValuesClient.swapTeams(first, second))
            }
            onClearTeam={(route) =>
              updateTeams(() => abyssValuesClient.clearTeam(route))
            }
            onImportTeam={(route, json) =>
              updateTeams(() => abyssValuesClient.importTeam(route, json))
            }
            onImportCurrent={(route) =>
              updateTeams(() => abyssValuesClient.importCurrentTeam(route))
            }
            onImportError={reportImportError}
          />
        )}
      </main>
    </div>
  );
}

function AbyssValuesReady({
  snapshot,
  selectedFloorKey,
  expandedSeason,
  selectedPackId,
  query,
  pending,
  onReload,
  onQueryChange,
  onExpandSeason,
  onSelectFloor,
  onSelectMonster,
  onSwapTeams,
  onClearTeam,
  onImportTeam,
  onImportCurrent,
  onImportError,
}: {
  snapshot: AbyssValuesSnapshot;
  selectedFloorKey: AbyssFloorKey | null;
  expandedSeason: number | null;
  selectedPackId: string | null;
  query: string;
  pending: boolean;
  onReload: () => Promise<void>;
  onQueryChange: (query: string) => void;
  onExpandSeason: (season: number | null) => void;
  onSelectFloor: (key: AbyssFloorKey) => void;
  onSelectMonster: (packId: string) => void;
  onSwapTeams: (first: AbyssRoute, second: AbyssRoute) => void;
  onClearTeam: (route: AbyssRoute) => void;
  onImportTeam: (route: AbyssRoute, json: string) => void;
  onImportCurrent: (route: AbyssRoute) => void;
  onImportError: (message: string) => void;
}) {
  const selectedFloor = findFloor(snapshot.seasons, selectedFloorKey);
  const selectedSeason = findSeason(
    snapshot.seasons,
    selectedFloor?.season ?? null,
  );
  const filteredMonsters = useMemo(
    () => filterMonsters(selectedFloor?.monsters ?? [], query),
    [query, selectedFloor],
  );
  const selectedMonster =
    filteredMonsters.find((monster) => monster.packId === selectedPackId) ??
    filteredMonsters[0] ??
    null;

  return (
    <>
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b px-3.5">
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {tf("{} seasons / {} floors / {} abyss enemies", [
              String(snapshot.seasonCount),
              String(snapshot.floorCount),
              String(snapshot.monsterCount),
            ])}
          </p>
          <p
            className={cn(
              "truncate text-xs text-muted-foreground",
              snapshot.dataStale && "text-warning",
            )}
            title={snapshot.dataVersion}
          >
            {snapshot.dataUpdatedAt.slice(0, 10)} /{" "}
            {t(
              snapshot.dataStale
                ? "Using verified local abyss data"
                : "Abyss data is up to date",
            )}
          </p>
        </div>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() => void onReload()}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          {t("Reload")}
        </Button>
      </header>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <AbyssNavigation
          snapshot={snapshot}
          selectedFloorKey={selectedFloorKey}
          expandedSeason={expandedSeason}
          onExpandSeason={onExpandSeason}
          onSelectFloor={onSelectFloor}
        />
        <section className="min-w-0 flex-1 overflow-y-auto p-3">
          {selectedFloor ? (
            <AbyssFloorContent
              floor={selectedFloor}
              seasonBuff={selectedSeason?.buff ?? null}
              monsters={filteredMonsters}
              selectedMonster={selectedMonster}
              query={query}
              teams={snapshot.teams}
              currentTeamAvailable={snapshot.currentTeamAvailable}
              pending={pending}
              onQueryChange={onQueryChange}
              onSelectMonster={onSelectMonster}
              onSwapTeams={onSwapTeams}
              onClearTeam={onClearTeam}
              onImportTeam={onImportTeam}
              onImportCurrent={onImportCurrent}
              onImportError={onImportError}
            />
          ) : (
            <div className="grid h-full place-items-center text-sm text-muted-foreground">
              {t("Select an abyss site")}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function AbyssFloorContent({
  floor,
  seasonBuff,
  monsters,
  selectedMonster,
  query,
  teams,
  currentTeamAvailable,
  pending,
  onQueryChange,
  onSelectMonster,
  onSwapTeams,
  onClearTeam,
  onImportTeam,
  onImportCurrent,
  onImportError,
}: {
  floor: AbyssFloorSnapshot;
  seasonBuff: AbyssBuffSnapshot | null;
  monsters: AbyssMonsterSnapshot[];
  selectedMonster: AbyssMonsterSnapshot | null;
  query: string;
  teams: AbyssPredictionTeamsSnapshot;
  currentTeamAvailable: AbyssValuesSnapshot["currentTeamAvailable"];
  pending: boolean;
  onQueryChange: (query: string) => void;
  onSelectMonster: (packId: string) => void;
  onSwapTeams: (first: AbyssRoute, second: AbyssRoute) => void;
  onClearTeam: (route: AbyssRoute) => void;
  onImportTeam: (route: AbyssRoute, json: string) => void;
  onImportCurrent: (route: AbyssRoute) => void;
  onImportError: (message: string) => void;
}) {
  const language = useFrontendLanguage();
  const detailRef = useRef<HTMLDivElement>(null);
  const routes = floorRoutes(floor);
  const threeStage = isThreeStageFloor(floor);
  const isSharedTwoRoute =
    floor.timerMode === "shared" &&
    routes.length === 2 &&
    routes[0]?.route === "first" &&
    routes[1]?.route === "second";
  const hasRouteBuffOverrides = routes.some((item) => item.buff !== null);
  const unfilteredUnassigned = useMemo(
    () => floor.monsters.filter((monster) => monster.route === null),
    [floor.monsters],
  );
  const filteredUnassigned = useMemo(
    () => monsters.filter((monster) => monster.route === null),
    [monsters],
  );
  const floorHp = lineTotalHp(floor.monsters);
  const hasUpperLowerTeams = teams.upper !== null || teams.lower !== null;
  const hasUpperMiddleTeams = teams.upper !== null || teams.middle !== null;
  const hasMiddleLowerTeams = teams.middle !== null || teams.lower !== null;

  const defaultSharedTotal = defaultStarTarget(
    floor.starThresholds,
    floor.maxSeconds,
  );
  const [sharedTotalSeconds, setSharedTotalSeconds] =
    useState(defaultSharedTotal);
  const [sharedTotalDraft, setSharedTotalDraft] = useState<string | null>(null);
  const [upperAllocatedSeconds, setUpperAllocatedSeconds] = useState(
    () => splitSharedTarget(defaultSharedTotal).upper,
  );

  useEffect(() => {
    setSharedTotalSeconds(defaultSharedTotal);
    setSharedTotalDraft(null);
    setUpperAllocatedSeconds(splitSharedTarget(defaultSharedTotal).upper);
  }, [floor.season, floor.floor, defaultSharedTotal]);

  const sharedMaxSeconds = Math.max(2, Math.round(floor.maxSeconds ?? 600));
  const safeSharedTotal = Math.min(
    sharedMaxSeconds,
    Math.max(2, Math.round(sharedTotalSeconds)),
  );
  const safeUpperAllocated = Math.min(
    safeSharedTotal - 1,
    Math.max(1, Math.round(upperAllocatedSeconds)),
  );
  const safeLowerAllocated = safeSharedTotal - safeUpperAllocated;

  const updateSharedTotal = (nextTotal: number) => {
    const clamped = Math.min(
      sharedMaxSeconds,
      Math.max(2, Math.round(nextTotal) || 2),
    );
    const ratio = safeUpperAllocated / Math.max(1, safeSharedTotal);
    setSharedTotalDraft(null);
    setSharedTotalSeconds(clamped);
    setUpperAllocatedSeconds(splitSharedTarget(clamped, ratio).upper);
  };

  const commitSharedTotalDraft = () => {
    if (sharedTotalDraft === null) return;
    const trimmed = sharedTotalDraft.trim();
    if (!trimmed) {
      setSharedTotalDraft(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setSharedTotalDraft(null);
      return;
    }
    updateSharedTotal(parsed);
  };

  const handleSharedTotalKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitSharedTotalDraft();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setSharedTotalDraft(null);
    }
  };

  const handleSelectMonster = (packId: string) => {
    onSelectMonster(packId);
    const detail = detailRef.current;
    if (!detail || typeof detail.scrollIntoView !== "function") return;
    const rect = detail.getBoundingClientRect();
    const outOfView = rect.top >= window.innerHeight || rect.bottom <= 0;
    if (!outOfView) return;
    const reduced =
      document.documentElement.classList.contains("reduce-motion") ||
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false);
    detail.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "nearest",
    });
  };

  const upperFloorMonsters = monstersForRoute(floor.monsters, "first");
  const lowerFloorMonsters = monstersForRoute(floor.monsters, "second");
  const upperEst = predictedSeconds(upperFloorMonsters, teams.upper);
  const lowerEst = predictedSeconds(lowerFloorMonsters, teams.lower);
  const combinedSharedEst =
    upperEst !== null && lowerEst !== null ? upperEst + lowerEst : null;
  const combinedSharedStars = achievedStars(
    combinedSharedEst,
    floor.starThresholds,
  );
  const avgSharedNeedDps = requiredDps(floor.monsters, safeSharedTotal);

  const singleSideRemaining = (() => {
    if (!isSharedTwoRoute || combinedSharedEst !== null) return null;
    if (upperEst !== null) {
      const remaining = safeSharedTotal - upperEst;
      return {
        label: t("Descending Line"),
        remaining,
        needDps:
          remaining > 0 ? requiredDps(lowerFloorMonsters, remaining) : null,
      };
    }
    if (lowerEst !== null) {
      const remaining = safeSharedTotal - lowerEst;
      return {
        label: t("Ascending Line"),
        remaining,
        needDps:
          remaining > 0 ? requiredDps(upperFloorMonsters, remaining) : null,
      };
    }
    return null;
  })();

  const independentOverallStars = (() => {
    if (!threeStage || routes.length === 0) return null;
    const perRouteStars: number[] = [];
    for (const routeMeta of routes) {
      const est = predictedSeconds(
        monstersForRoute(floor.monsters, routeMeta.route),
        routeTeam(teams, routeMeta.route),
      );
      if (est === null) return null;
      const thresholds =
        routeMeta.starThresholds.length > 0
          ? routeMeta.starThresholds
          : floor.starThresholds;
      perRouteStars.push(achievedStars(est, thresholds));
    }
    return Math.min(...perRouteStars);
  })();

  return (
    <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-lg font-semibold">
            {floor.seasonName || tf("Season {}", [String(floor.season)])} /{" "}
            {floor.name || tf("Floor {}", [String(floor.floor)])}
          </h2>
          {threeStage ? (
            <>
              <Badge>{t("Three-Stage")}</Badge>
              <Badge variant="secondary">{t("Independent Timers")}</Badge>
              {independentOverallStars !== null ? (
                <Badge
                  variant={
                    independentOverallStars > 0 ? "secondary" : "destructive"
                  }
                  className={cn(
                    independentOverallStars >= 3 && "text-success",
                    independentOverallStars > 0 &&
                      independentOverallStars < 3 &&
                      "text-warning",
                  )}
                >
                  {independentOverallStars > 0
                    ? tf("Est. ★{}", [String(independentOverallStars)])
                    : t("Timed Out")}
                </Badge>
              ) : null}
            </>
          ) : null}
          <Badge
            variant="outline"
            className="font-mono tabular-nums"
            title={formatStatValue(floorHp)}
          >
            {tf("Floor Total HP {}", [formatCompactHp(floorHp, language)])}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {threeStage ? (
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !hasUpperMiddleTeams}
                onClick={() => onSwapTeams("first", "middle")}
              >
                <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                {t("Swap Upper & Middle")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={pending || !hasMiddleLowerTeams}
                onClick={() => onSwapTeams("middle", "second")}
              >
                <ArrowLeftRight className="size-3.5" aria-hidden="true" />
                {t("Swap Middle & Lower")}
              </Button>
            </>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            disabled={pending || !hasUpperLowerTeams}
            onClick={() => onSwapTeams("first", "second")}
          >
            <ArrowLeftRight className="size-3.5" aria-hidden="true" />
            {t(threeStage ? "Swap Upper & Lower" : "Swap Teams")}
          </Button>
          <div className="relative w-[196px] max-[900px]:w-[160px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className={cn("h-8 pl-8", query ? "pr-7" : "pr-2")}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={t("Search monster / ID")}
              aria-label={t("Search monster / ID")}
            />
            {query ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      aria-label={t("Clear")}
                      className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => onQueryChange("")}
                    />
                  }
                >
                  <X className="size-3.5" aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent>{t("Clear")}</TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>
      </div>

      {seasonBuff && !hasRouteBuffOverrides ? (
        <div className="flex items-start gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
          <Sparkles
            className="mt-0.5 size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 leading-relaxed">
            <span className="mr-1.5 font-semibold text-foreground">
              {seasonBuff.name}
            </span>
            <Badge
              variant="secondary"
              className="mr-1.5 h-4 px-1.5 align-middle"
            >
              {t("Season Buff")}
            </Badge>
            <span className="text-muted-foreground">
              {seasonBuff.description}
            </span>
          </div>
        </div>
      ) : null}

      {isSharedTwoRoute ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="gap-1">
              <Clock className="size-3" aria-hidden="true" />
              {t("Shared Timer")}
            </Badge>
            {floor.maxSeconds !== null ? (
              <Badge variant="outline" className="tabular-nums">
                {tf("Limit {}s", [formatStatValue(floor.maxSeconds)])}
              </Badge>
            ) : null}
            {floor.starThresholds.map((threshold) => {
              const active =
                Math.abs(safeSharedTotal - threshold.seconds) < 0.05;
              return (
                <Button
                  className="h-7 px-2 text-xs tabular-nums"
                  key={threshold.stars}
                  size="xs"
                  variant={active ? "secondary" : "outline"}
                  onClick={() => updateSharedTotal(threshold.seconds)}
                >
                  ★{threshold.stars} {formatSeconds(threshold.seconds)}
                </Button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">{t("Total Target")}</span>
              <Input
                aria-label={t("Total Target")}
                className="h-7 w-[68px] px-2 text-right tabular-nums"
                type="number"
                min={2}
                max={sharedMaxSeconds}
                value={sharedTotalDraft ?? String(safeSharedTotal)}
                onChange={(event) => setSharedTotalDraft(event.target.value)}
                onBlur={commitSharedTotalDraft}
                onKeyDown={handleSharedTotalKeyDown}
              />
              <span className="text-muted-foreground">s</span>
            </div>
            {avgSharedNeedDps !== null ? (
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {tf("Avg. Need {} DPS", [formatStatValue(avgSharedNeedDps)])}
              </span>
            ) : null}
            {combinedSharedEst !== null ? (
              <span className="inline-flex items-center gap-1.5 rounded-md border bg-background px-2 py-0.5 tabular-nums">
                <span
                  className={cn(
                    "font-semibold",
                    combinedSharedEst <= safeSharedTotal
                      ? "text-success"
                      : combinedSharedStars > 0
                        ? "text-warning"
                        : "text-destructive",
                  )}
                >
                  {tf("Combined Est. {}", [formatSeconds(combinedSharedEst)])}
                </span>
                <Badge
                  variant={
                    combinedSharedStars > 0 ? "secondary" : "destructive"
                  }
                  className="h-4 px-1.5"
                >
                  {combinedSharedStars > 0
                    ? `★${combinedSharedStars}`
                    : t("Timed Out")}
                </Badge>
              </span>
            ) : singleSideRemaining ? (
              <span
                className={cn(
                  "font-mono tabular-nums",
                  singleSideRemaining.remaining > 0
                    ? "text-muted-foreground"
                    : "font-medium text-warning",
                )}
              >
                {singleSideRemaining.remaining > 0 &&
                singleSideRemaining.needDps !== null
                  ? tf("{} remaining {} / Need {} DPS", [
                      singleSideRemaining.label,
                      formatSeconds(singleSideRemaining.remaining),
                      formatStatValue(singleSideRemaining.needDps),
                    ])
                  : t("Exceeds target time")}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {monsters.length === 0 ? (
        <div className="grid h-28 place-items-center rounded-lg border text-sm text-muted-foreground">
          {t("No matching monster")}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {routes.map((routeMeta) => {
            const unfilteredRouteMonsters = monstersForRoute(
              floor.monsters,
              routeMeta.route,
            );
            const visibleRouteMonsters = monstersForRoute(
              monsters,
              routeMeta.route,
            );
            if (query.trim() && visibleRouteMonsters.length === 0) return null;
            const sharedAllocated = isSharedTwoRoute
              ? routeMeta.route === "first"
                ? safeUpperAllocated
                : safeLowerAllocated
              : undefined;
            return (
              <AbyssLineSection
                key={routeMeta.route}
                route={routeMeta.route}
                sectionKey={`${floor.season}:${floor.floor}:${routeMeta.route}`}
                title={routeMeta.name || t(routeLabelKey(routeMeta.route))}
                monsters={unfilteredRouteMonsters}
                visibleMonsters={visibleRouteMonsters}
                team={routeTeam(teams, routeMeta.route)}
                canImportCurrent={routeCurrentTeamAvailable(
                  currentTeamAvailable,
                  routeMeta.route,
                )}
                selectedPackId={selectedMonster?.packId ?? null}
                recommendedElements={routeMeta.recommendedElements}
                timerMode={isSharedTwoRoute ? "shared" : "independent"}
                maxSeconds={routeMeta.maxSeconds ?? floor.maxSeconds}
                thresholds={
                  routeMeta.starThresholds.length > 0
                    ? routeMeta.starThresholds
                    : floor.starThresholds
                }
                allocatedSeconds={sharedAllocated}
                maxAllocatedSeconds={
                  isSharedTwoRoute ? safeSharedTotal - 1 : undefined
                }
                onAllocatedSecondsChange={
                  isSharedTwoRoute
                    ? (seconds) =>
                        setUpperAllocatedSeconds(
                          routeMeta.route === "first"
                            ? seconds
                            : safeSharedTotal - seconds,
                        )
                    : undefined
                }
                buff={routeMeta.buff}
                pending={pending}
                onSelectMonster={handleSelectMonster}
                onClearTeam={onClearTeam}
                onImportTeam={onImportTeam}
                onImportCurrent={onImportCurrent}
                onImportError={onImportError}
              />
            );
          })}
          {filteredUnassigned.length > 0 ? (
            <AbyssLineSection
              route="first"
              sectionKey={`${floor.season}:${floor.floor}:unassigned`}
              title={t("Full floor config")}
              monsters={unfilteredUnassigned}
              visibleMonsters={filteredUnassigned}
              team={null}
              canImportCurrent={false}
              selectedPackId={selectedMonster?.packId ?? null}
              recommendedElements={[]}
              timerMode="independent"
              maxSeconds={floor.maxSeconds}
              thresholds={[]}
              buff={null}
              pending={pending}
              predictionEnabled={false}
              onSelectMonster={handleSelectMonster}
              onClearTeam={onClearTeam}
              onImportTeam={onImportTeam}
              onImportCurrent={onImportCurrent}
              onImportError={onImportError}
            />
          ) : null}
        </div>
      )}

      <div ref={detailRef}>
        {selectedMonster ? (
          <AbyssMonsterDetail monster={selectedMonster} />
        ) : (
          <div className="grid h-36 place-items-center rounded-lg border text-sm text-muted-foreground">
            {t("Click a monster card to see all stat fields")}
          </div>
        )}
      </div>
    </div>
  );
}

function AbyssValuesLoading() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b px-3.5">
        <Skeleton className="h-4 w-64" />
        <Skeleton className="h-8 w-20" />
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-[240px] shrink-0 border-r p-3">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton className="mb-2 h-8 w-full" key={index} />
          ))}
        </div>
        <div className="flex-1 space-y-3 p-3">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    </div>
  );
}

function AbyssValuesError({
  error,
  onRetry,
}: {
  error: CommandError;
  onRetry: () => Promise<void>;
}) {
  return (
    <div className="grid h-full place-items-center p-6">
      <Alert className="max-w-lg" variant="destructive">
        <TriangleAlert aria-hidden="true" />
        <AlertTitle>{t("Abyss monster stats table not loaded")}</AlertTitle>
        <AlertDescription>
          {tf(error.messageKey, error.messageArguments)}
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            onClick={() => void onRetry()}
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            {t("Reload")}
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
