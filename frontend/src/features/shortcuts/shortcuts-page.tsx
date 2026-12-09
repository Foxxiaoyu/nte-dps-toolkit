import {
  PageHeader,
  PageTitle,
  PageDescription,
  PageScrollArea,
  PreferencesGrid,
} from "@/components/nte/page-layout";
import {
  Keyboard,
  MousePointer2,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useSettings } from "@/features/settings/use-settings";
import { t } from "@/lib/i18n";
import { formatCommandError } from "@/lib/tauri/command-error";
import type { CaptureSettingsInput } from "@/lib/tauri/generated/CaptureSettingsInput";
import type { GlobalHotkeyAction } from "@/lib/tauri/generated/GlobalHotkeyAction";
import type { HotkeyBindingSnapshot } from "@/lib/tauri/generated/HotkeyBindingSnapshot";
import type { SettingsSnapshot } from "@/lib/tauri/generated/SettingsSnapshot";

import {
  bindingFromKeyboardEvent,
  formatHotkeyBinding,
} from "./shortcut-binding";

const HOTKEY_ACTIONS: ReadonlyArray<{
  id: GlobalHotkeyAction;
  labelKey: string;
}> = [
  { id: "toggle_capture", labelKey: "Start / Stop Capture" },
  { id: "reset_session", labelKey: "Reset Session" },
  { id: "toggle_hud", labelKey: "Toggle Combat HUD" },
  { id: "new_round", labelKey: "New Round" },
];

const DEFAULT_GLOBAL_HOTKEYS: Record<
  GlobalHotkeyAction,
  HotkeyBindingSnapshot | null
> = {
  toggle_capture: { ctrl: true, alt: false, shift: false, key: "F9" },
  reset_session: { ctrl: true, alt: false, shift: false, key: "F10" },
  toggle_hud: { ctrl: true, alt: false, shift: false, key: "F11" },
  new_round: null,
};

const DEFAULT_PASSTHROUGH_HOTKEY: HotkeyBindingSnapshot = {
  ctrl: false,
  alt: false,
  shift: false,
  key: "Home",
};

const MODIFIER_KEYS = new Set(["Control", "Shift", "Alt", "Meta"]);

function bindingsEqual(
  left: HotkeyBindingSnapshot | null,
  right: HotkeyBindingSnapshot | null,
): boolean {
  if (left === null || right === null) return left === right;
  return (
    left.ctrl === right.ctrl &&
    left.alt === right.alt &&
    left.shift === right.shift &&
    left.key === right.key
  );
}

function isAtDefaultHotkeys(snapshot: SettingsSnapshot): boolean {
  if (!snapshot.hotkeys.enabled) return false;
  if (
    !bindingsEqual(
      snapshot.capture.passthroughHotkey,
      DEFAULT_PASSTHROUGH_HOTKEY,
    )
  ) {
    return false;
  }
  const current = new Map(
    snapshot.hotkeys.bindings.map((item) => [item.action, item.binding]),
  );
  return HOTKEY_ACTIONS.every(({ id }) =>
    bindingsEqual(current.get(id) ?? null, DEFAULT_GLOBAL_HOTKEYS[id]),
  );
}

export function ShortcutsPage() {
  const settings = useSettings();
  const readySnapshot =
    settings.state.status === "ready" ? settings.state.snapshot : null;
  const atDefaults =
    readySnapshot !== null ? isAtDefaultHotkeys(readySnapshot) : true;

  const resetDefaults = async () => {
    if (readySnapshot === null) return;
    for (const { id } of HOTKEY_ACTIONS) {
      await settings.setHotkeyBinding(id, null);
    }
    await settings.setCapture({
      ...captureInput(readySnapshot),
      passthroughHotkey: DEFAULT_PASSTHROUGH_HOTKEY,
    });
    await settings.setHotkeysEnabled(true);
    for (const { id } of HOTKEY_ACTIONS) {
      const binding = DEFAULT_GLOBAL_HOTKEYS[id];
      if (binding !== null) {
        await settings.setHotkeyBinding(id, binding);
      }
    }
  };

  return (
    <section className="console-preferences flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <PageHeader className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <PageTitle>{t("Shortcuts")}</PageTitle>
          <PageDescription>
            {t("Keyboard controls and window interactions")}
          </PageDescription>
        </div>
        {readySnapshot !== null ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={settings.pendingAction !== null || atDefaults}
            onClick={() => void resetDefaults()}
          >
            <RotateCcw aria-hidden="true" />
            {t("Reset defaults")}
          </Button>
        ) : null}
      </PageHeader>
      <PageScrollArea>
        {settings.mutationError ? (
          <Alert className="mb-3" variant="destructive">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>{t("Setting was not saved")}</AlertTitle>
            <AlertDescription>
              {formatCommandError(settings.mutationError)}
            </AlertDescription>
            <AlertAction>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={t("Dismiss")}
                      size="icon-xs"
                      variant="ghost"
                      onClick={settings.clearMutationError}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  }
                />
                <TooltipContent>{t("Dismiss")}</TooltipContent>
              </Tooltip>
            </AlertAction>
          </Alert>
        ) : null}
        {settings.state.status === "loading" ? (
          <ShortcutsLoading />
        ) : settings.state.status === "error" ? (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>{t("Settings could not be loaded")}</AlertTitle>
            <AlertDescription>
              {formatCommandError(settings.state.error)}
            </AlertDescription>
            <AlertAction>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void settings.refresh()}
              >
                {t("Retry")}
              </Button>
            </AlertAction>
          </Alert>
        ) : (
          <PreferencesGrid>
            <GlobalHotkeysCard
              snapshot={settings.state.snapshot}
              pending={settings.pendingAction !== null}
              onSetEnabled={settings.setHotkeysEnabled}
              onSetBinding={settings.setHotkeyBinding}
            />
            <PassthroughHotkeyCard
              snapshot={settings.state.snapshot}
              pending={settings.pendingAction !== null}
              onSetCapture={settings.setCapture}
            />
          </PreferencesGrid>
        )}
      </PageScrollArea>
    </section>
  );
}

function GlobalHotkeysCard({
  snapshot,
  pending,
  onSetEnabled,
  onSetBinding,
}: {
  snapshot: SettingsSnapshot;
  pending: boolean;
  onSetEnabled: (enabled: boolean) => Promise<void>;
  onSetBinding: (
    action: GlobalHotkeyAction,
    binding: HotkeyBindingSnapshot | null,
  ) => Promise<void>;
}) {
  const [recording, setRecording] = useState<GlobalHotkeyAction | null>(null);
  const [rejectedHint, setRejectedHint] = useState(false);
  const bindings = new Map(
    snapshot.hotkeys.bindings.map((item) => [item.action, item.binding]),
  );
  useEffect(() => {
    if (pending) {
      setRecording(null);
      setRejectedHint(false);
    }
  }, [pending]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Keyboard className="size-4" aria-hidden="true" />
          {t("Global shortcuts")}
        </CardTitle>
        <CardDescription>
          {t("Manage application-wide shortcuts from one place.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="@container/hotkeys divide-y">
        <label className="flex items-center justify-between gap-4 pb-3">
          <span className="text-sm font-medium">
            {t("Enable global hotkeys")}
          </span>
          <Switch
            checked={snapshot.hotkeys.enabled}
            disabled={pending}
            aria-label={t("Enable global hotkeys")}
            onCheckedChange={(enabled) => void onSetEnabled(enabled)}
          />
        </label>
        {HOTKEY_ACTIONS.map((action) => {
          const binding = bindings.get(action.id) ?? null;
          return (
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 @min-[34rem]/hotkeys:grid-cols-[minmax(0,1fr)_14rem_auto]"
              key={action.id}
            >
              <span className="col-span-2 text-sm @min-[34rem]/hotkeys:col-span-1">
                {t(action.labelKey)}
              </span>
              <Button
                className="min-h-8 min-w-0 justify-start font-mono whitespace-normal"
                type="button"
                variant="outline"
                disabled={pending || !snapshot.hotkeys.enabled}
                onClick={() => {
                  setRejectedHint(false);
                  setRecording(action.id);
                }}
                onBlur={() => {
                  setRejectedHint(false);
                  setRecording((current) =>
                    current === action.id ? null : current,
                  );
                }}
                onKeyDown={(event) => {
                  if (recording !== action.id) return;
                  if (event.key === "Tab") {
                    setRecording(null);
                    setRejectedHint(false);
                    return;
                  }
                  event.preventDefault();
                  event.stopPropagation();
                  if (event.key === "Escape") {
                    setRecording(null);
                    setRejectedHint(false);
                    return;
                  }
                  if (MODIFIER_KEYS.has(event.key)) return;
                  const next = bindingFromKeyboardEvent(event);
                  if (next) {
                    setRecording(null);
                    setRejectedHint(false);
                    void onSetBinding(action.id, next);
                  } else {
                    setRejectedHint(true);
                  }
                }}
              >
                {recording === action.id
                  ? t("Press shortcut...")
                  : (formatHotkeyBinding(binding) ?? t("Disabled"))}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={
                  pending || !snapshot.hotkeys.enabled || binding === null
                }
                onClick={() => void onSetBinding(action.id, null)}
              >
                {t("Disable")}
              </Button>
            </div>
          );
        })}
      </CardContent>
      <CardFooter className="flex-col items-start gap-1 text-xs leading-relaxed text-muted-foreground">
        {rejectedHint ? (
          <p role="status" className="text-warning">
            {t(
              "Unsupported key combination. Press a letter, number, function or navigation key (Esc cancels).",
            )}
          </p>
        ) : null}
        <span>
          {t("Click, then press a supported key combination; Esc cancels")}
        </span>
      </CardFooter>
    </Card>
  );
}

function PassthroughHotkeyCard({
  snapshot,
  pending,
  onSetCapture,
}: {
  snapshot: SettingsSnapshot;
  pending: boolean;
  onSetCapture: (settings: CaptureSettingsInput) => Promise<void>;
}) {
  const [recording, setRecording] = useState(false);
  const [rejectedHint, setRejectedHint] = useState(false);
  useEffect(() => {
    if (pending) {
      setRecording(false);
      setRejectedHint(false);
    }
  }, [pending]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MousePointer2 className="size-4" aria-hidden="true" />
          {t("Passthrough Hotkey")}
        </CardTitle>
        <CardDescription>
          {t("Toggle mouse passthrough while the combat HUD is active")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-medium">
            {t("Toggle Mouse Passthrough")}
          </span>
          <Button
            className="min-h-8 w-56 max-w-full justify-start font-mono whitespace-normal"
            type="button"
            variant="outline"
            aria-label={t("Passthrough Hotkey")}
            disabled={pending}
            onClick={() => {
              setRejectedHint(false);
              setRecording(true);
            }}
            onBlur={() => {
              setRecording(false);
              setRejectedHint(false);
            }}
            onKeyDown={(event) => {
              if (!recording) return;
              if (event.key === "Tab") {
                setRecording(false);
                setRejectedHint(false);
                return;
              }
              event.preventDefault();
              event.stopPropagation();
              if (event.key === "Escape") {
                setRecording(false);
                setRejectedHint(false);
                return;
              }
              if (MODIFIER_KEYS.has(event.key)) return;
              const binding = bindingFromKeyboardEvent(event);
              if (!binding) {
                setRejectedHint(true);
                return;
              }
              setRecording(false);
              setRejectedHint(false);
              void onSetCapture({
                ...captureInput(snapshot),
                passthroughHotkey: binding,
              });
            }}
          >
            {recording
              ? t("Press shortcut...")
              : formatHotkeyBinding(snapshot.capture.passthroughHotkey)}
          </Button>
        </div>
      </CardContent>
      <CardFooter className="flex-col items-start gap-1 text-xs leading-relaxed text-muted-foreground">
        {rejectedHint ? (
          <p role="status" className="text-warning">
            {t(
              "Unsupported key combination. Press a letter, number, function or navigation key (Esc cancels).",
            )}
          </p>
        ) : null}
        <span>
          {t("Click, then press a supported key combination; Esc cancels")}
        </span>
      </CardFooter>
    </Card>
  );
}

function captureInput(snapshot: SettingsSnapshot): CaptureSettingsInput {
  const {
    devices: _devices,
    autoRoundIdleSecondsMin: _minimum,
    autoRoundIdleSecondsMax: _maximum,
    dpsTimeRuntime: _runtime,
    ...settings
  } = snapshot.capture;
  return settings;
}

function ShortcutsLoading() {
  return (
    <Card className="w-full max-w-[59rem]" aria-label={t("Loading Settings")}>
      <CardHeader>
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-4 w-64 max-w-full" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-48 w-full" />
      </CardContent>
    </Card>
  );
}
