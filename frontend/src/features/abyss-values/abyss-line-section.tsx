import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import { Sparkles, Upload, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-controls";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { characterAttributeUrl } from "@/lib/character-attribute";
import {
  resolveCharacterAvatar,
  useCharacterAvatarCatalog,
} from "@/lib/character-avatar";
import { t, tf, useFrontendLanguage } from "@/lib/i18n";
import type { AbyssBuffSnapshot } from "@/lib/tauri/generated/AbyssBuffSnapshot";
import type { AbyssMonsterSnapshot } from "@/lib/tauri/generated/AbyssMonsterSnapshot";
import type { AbyssRoute } from "@/lib/tauri/generated/AbyssRoute";
import type { AbyssStarThresholdSnapshot } from "@/lib/tauri/generated/AbyssStarThresholdSnapshot";
import type { AbyssTeamSnapshot } from "@/lib/tauri/generated/AbyssTeamSnapshot";
import type { AbyssTimerMode } from "@/lib/tauri/generated/AbyssTimerMode";
import { cn } from "@/lib/utils";

import {
  defaultStarTarget,
  elementLabelKey,
  formatCompactHp,
  formatSeconds,
  formatStatValue,
  lineTotalHp,
  monsterImageUrl,
  monsterTotalHp,
  predictedSeconds,
  requiredDps,
  summarizeWaves,
  teamHeaderMembers,
} from "./abyss-values-model";

const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

export function AbyssLineSection({
  route,
  sectionKey,
  title,
  monsters,
  visibleMonsters,
  team,
  canImportCurrent,
  selectedPackId,
  recommendedElements,
  timerMode,
  maxSeconds,
  thresholds,
  allocatedSeconds,
  maxAllocatedSeconds,
  onAllocatedSecondsChange,
  buff,
  pending,
  predictionEnabled = true,
  onSelectMonster,
  onClearTeam,
  onImportTeam,
  onImportCurrent,
  onImportError,
}: {
  route: AbyssRoute;
  sectionKey?: string;
  title: string;
  monsters: AbyssMonsterSnapshot[];
  visibleMonsters?: AbyssMonsterSnapshot[];
  team: AbyssTeamSnapshot | null;
  canImportCurrent: boolean;
  selectedPackId: string | null;
  recommendedElements: string[];
  timerMode: AbyssTimerMode;
  maxSeconds: number | null;
  thresholds: AbyssStarThresholdSnapshot[];
  allocatedSeconds?: number;
  maxAllocatedSeconds?: number;
  onAllocatedSecondsChange?: (seconds: number) => void;
  buff: AbyssBuffSnapshot | null;
  pending: boolean;
  predictionEnabled?: boolean;
  onSelectMonster: (packId: string) => void;
  onClearTeam: (route: AbyssRoute) => void;
  onImportTeam: (route: AbyssRoute, json: string) => void;
  onImportCurrent: (route: AbyssRoute) => void;
  onImportError?: (message: string) => void;
}) {
  const language = useFrontendLanguage();
  const isShared = timerMode === "shared" && allocatedSeconds !== undefined;
  const defaultTarget = defaultStarTarget(thresholds, maxSeconds);
  const [independentTarget, setIndependentTarget] = useState(defaultTarget);
  const [targetDraft, setTargetDraft] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const resetKey = sectionKey ?? route;
  const waves = summarizeWaves(monsters);
  const hp = lineTotalHp(monsters);
  const effectiveTargetSeconds = isShared
    ? allocatedSeconds
    : independentTarget;
  const effectiveMaxSeconds = isShared
    ? (maxAllocatedSeconds ?? Math.max(1, (maxSeconds ?? 600) - 1))
    : (maxSeconds ?? 600);
  const needDps = requiredDps(monsters, effectiveTargetSeconds);
  const estimate = predictedSeconds(monsters, team);
  const totalEnemies = monsters.reduce(
    (count, monster) => count + monster.count,
    0,
  );
  const displayMonsters = visibleMonsters ?? monsters;
  const shownMonsters =
    expanded || displayMonsters.length <= 8
      ? displayMonsters
      : displayMonsters.slice(0, 7);

  useEffect(() => {
    setIndependentTarget(defaultTarget);
    setTargetDraft(null);
  }, [defaultTarget, maxSeconds, resetKey]);

  useEffect(() => {
    setExpanded(false);
  }, [resetKey]);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      onImportError?.(t("File is too large"));
      return;
    }
    try {
      onImportTeam(route, await file.text());
    } catch {
      onImportError?.(t("Failed to read file"));
    }
  };

  const estimateMeetsTarget =
    estimate !== null &&
    effectiveTargetSeconds > 0 &&
    estimate <= effectiveTargetSeconds;

  const commitTargetSeconds = (rawValue: number) => {
    const clamped = Math.min(
      effectiveMaxSeconds,
      Math.max(1, Math.round(rawValue) || 1),
    );
    setTargetDraft(null);
    if (isShared) {
      onAllocatedSecondsChange?.(clamped);
    } else {
      setIndependentTarget(clamped);
    }
  };

  const commitTargetDraft = () => {
    if (targetDraft === null) return;
    const trimmed = targetDraft.trim();
    if (!trimmed) {
      setTargetDraft(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setTargetDraft(null);
      return;
    }
    commitTargetSeconds(parsed);
  };

  const handleTargetKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitTargetDraft();
    } else if (event.key === "Escape") {
      event.preventDefault();
      setTargetDraft(null);
    }
  };

  return (
    <section className="rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <Badge
            variant="secondary"
            className="font-mono tabular-nums"
            title={formatStatValue(hp)}
          >
            {tf("Route HP {}", [formatCompactHp(hp, language)])}
          </Badge>
          {!isShared && maxSeconds !== null ? (
            <Badge variant="outline" className="tabular-nums">
              {tf("Limit {}s", [formatStatValue(maxSeconds)])}
            </Badge>
          ) : null}
          <span className="text-muted-foreground tabular-nums">
            {tf("{} enemies / {} kinds", [
              String(totalEnemies),
              String(monsters.length),
            ])}
          </span>
          {recommendedElements.length > 0 ? (
            <span className="inline-flex items-center gap-1">
              <span className="text-muted-foreground">{t("Recommended")}</span>
              {recommendedElements.map((element) => {
                const iconUrl = characterAttributeUrl(element);
                return (
                  <Badge
                    key={element}
                    variant="outline"
                    className="gap-1 px-1.5"
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt=""
                        className="size-3.5 shrink-0 object-contain"
                        draggable={false}
                      />
                    ) : null}
                    <span>{t(elementLabelKey(element))}</span>
                  </Badge>
                );
              })}
            </span>
          ) : null}
        </div>

        {predictionEnabled ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {team ? (
              <div className="flex items-center gap-1.5 rounded-md border bg-background px-2 py-0.5">
                <AbyssTeamAvatars team={team} />
                <span
                  className={cn(
                    "font-medium tabular-nums",
                    estimate === null
                      ? "text-muted-foreground"
                      : estimateMeetsTarget
                        ? "text-success"
                        : "text-warning",
                  )}
                >
                  {estimate === null
                    ? t("Est. —")
                    : tf("Est. {}", [formatSeconds(estimate)])}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  {`/ ${formatStatValue(team.dps)} DPS`}
                </span>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        aria-label={t("Clear")}
                        size="icon-xs"
                        variant="ghost"
                        disabled={pending}
                        onClick={() => onClearTeam(route)}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    }
                  />
                  <TooltipContent>{t("Clear")}</TooltipContent>
                </Tooltip>
              </div>
            ) : canImportCurrent ? (
              <Button
                size="xs"
                variant="outline"
                disabled={pending}
                onClick={() => onImportCurrent(route)}
              >
                {t("Predict with Current Team")}
              </Button>
            ) : (
              <span className="text-muted-foreground">
                {t("Import data to predict clear time")}
              </span>
            )}
            <input
              ref={fileInput}
              className="hidden"
              type="file"
              accept=".json,application/json"
              onChange={(event) => void importFile(event)}
            />
            <Button
              size="xs"
              variant="outline"
              disabled={pending}
              onClick={() => fileInput.current?.click()}
            >
              <Upload className="size-3.5" aria-hidden="true" />
              {t("Import Separately")}
            </Button>
          </div>
        ) : null}
      </div>

      {buff ? (
        <div className="mt-2 flex items-start gap-2 rounded-md border bg-muted/40 px-2.5 py-2 text-xs">
          <Sparkles
            className="mt-0.5 size-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 leading-relaxed">
            <span className="mr-1.5 font-semibold text-foreground">
              {buff.name}
            </span>
            <Badge
              variant="secondary"
              className="mr-1.5 h-4 px-1.5 align-middle"
            >
              {t("Route Buff")}
            </Badge>
            <span className="text-muted-foreground">{buff.description}</span>
          </div>
        </div>
      ) : null}

      {predictionEnabled && monsters.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t pt-2 text-xs">
          {!isShared
            ? thresholds.map((threshold) => {
                const active =
                  Math.abs(effectiveTargetSeconds - threshold.seconds) < 0.05;
                return (
                  <Button
                    className="h-7 px-2 text-xs tabular-nums"
                    key={threshold.stars}
                    size="xs"
                    variant={active ? "secondary" : "outline"}
                    onClick={() => commitTargetSeconds(threshold.seconds)}
                  >
                    ★{threshold.stars} {formatSeconds(threshold.seconds)}
                  </Button>
                );
              })
            : null}
          <div
            className={cn("flex items-center gap-1.5", !isShared && "ml-auto")}
          >
            <span className="text-muted-foreground">
              {t(isShared ? "Allocate" : "Target")}
            </span>
            <Input
              aria-label={t(isShared ? "Allocate" : "Target")}
              className="h-7 w-[68px] px-2 text-right tabular-nums"
              type="number"
              min={1}
              max={effectiveMaxSeconds}
              value={targetDraft ?? String(effectiveTargetSeconds)}
              onChange={(event) => setTargetDraft(event.target.value)}
              onBlur={commitTargetDraft}
              onKeyDown={handleTargetKeyDown}
            />
            <span className="text-muted-foreground">
              s ({formatSeconds(effectiveTargetSeconds)})
            </span>
            {needDps !== null ? (
              <span className="ml-1 font-mono font-semibold text-foreground tabular-nums">
                {tf("Need {} DPS", [formatStatValue(needDps)])}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {waves.length > 1 ? (
        <div className="mt-2 flex h-2 gap-1 overflow-hidden rounded-full">
          {waves.map((wave, index) => (
            <div
              className="min-w-4 rounded-full bg-primary/65"
              key={wave.wave ?? "unwaved"}
              style={{
                flexGrow: wave.hp / Math.max(hp, 1),
                opacity: Math.min(0.55 + index * 0.15, 0.95),
              }}
              title={`${wave.wave === null ? t("Unwaved") : tf("Wave {}", [String(wave.wave)])} / ${wave.monsterCount} / HP ${formatStatValue(wave.hp)}`}
            />
          ))}
        </div>
      ) : null}

      <div className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
        {shownMonsters.map((monster) => (
          <MonsterChip
            key={monster.packId}
            monster={monster}
            language={language}
            selected={monster.packId === selectedPackId}
            onClick={() => onSelectMonster(monster.packId)}
          />
        ))}
        {displayMonsters.length > 8 ? (
          <button
            className="grid min-h-14 place-items-center rounded-md border bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            key="toggle-more"
            type="button"
            aria-expanded={expanded}
            title={
              expanded
                ? t("Collapse")
                : tf("{} more enemies not shown", [
                    String(displayMonsters.length - 7),
                  ])
            }
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? t("Collapse") : `+${displayMonsters.length - 7}`}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function AbyssTeamAvatars({ team }: { team: AbyssTeamSnapshot }) {
  useCharacterAvatarCatalog();
  return (
    <span className="flex items-center gap-1" aria-label={t("Team")}>
      {teamHeaderMembers(team).map((member) => (
        <AbyssTeamAvatar
          key={member.id}
          member={member}
          avatar={resolveCharacterAvatar(member.id)}
        />
      ))}
    </span>
  );
}

function AbyssTeamAvatar({
  member,
  avatar,
}: {
  member: AbyssTeamSnapshot["members"][number];
  avatar: string | null;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const initial = (member.name || String(member.id)).slice(0, 1);
  const showAvatar = avatar !== null && failedSrc !== avatar;
  return (
    <span
      className="relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted text-xs font-medium"
      title={member.name || String(member.id)}
    >
      <span aria-hidden="true">{initial}</span>
      {showAvatar ? (
        <img
          className="absolute inset-0 size-full object-cover"
          src={avatar}
          alt=""
          draggable={false}
          onError={() => setFailedSrc(avatar)}
        />
      ) : null}
    </span>
  );
}

function MonsterChip({
  monster,
  language,
  selected,
  onClick,
}: {
  monster: AbyssMonsterSnapshot;
  language: string;
  selected: boolean;
  onClick: () => void;
}) {
  const image = monsterImageUrl(monster.monsterId);
  const totalHp = monsterTotalHp(monster);
  return (
    <button
      className={cn(
        "flex min-h-14 min-w-0 items-center gap-2.5 rounded-md border bg-background px-2.5 py-2 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected && "border-primary bg-muted/50 ring-1 ring-primary",
      )}
      type="button"
      aria-pressed={selected}
      title={`${monster.name} ×${monster.count} / HP ${formatStatValue(totalHp)}`}
      onClick={onClick}
    >
      <MonsterPortrait monster={monster} url={image} className="size-10" />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground">
            {monster.name}
          </span>
          {monster.isBoss ? (
            <Badge variant="destructive" className="h-4 px-1.5">
              {t("Boss")}
            </Badge>
          ) : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground tabular-nums">
          <span>
            {monster.wave === null ? "-" : `W${monster.wave}`} ×{monster.count}
          </span>
          {monster.level !== null ? <span>Lv.{monster.level}</span> : null}
          <span className="ml-auto font-medium text-foreground">
            {formatCompactHp(totalHp, language)}
          </span>
        </span>
      </span>
    </button>
  );
}

export function MonsterPortrait({
  monster,
  url,
  className,
}: {
  monster: AbyssMonsterSnapshot;
  url: string | null;
  className?: string;
}) {
  return url ? (
    <img
      className={cn(
        "shrink-0 rounded-md border bg-background object-contain",
        className,
      )}
      src={url}
      alt=""
      draggable={false}
    />
  ) : (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-md border bg-muted text-sm font-medium",
        className,
      )}
      aria-hidden="true"
    >
      {monster.name.trim().slice(0, 1) || "?"}
    </span>
  );
}
