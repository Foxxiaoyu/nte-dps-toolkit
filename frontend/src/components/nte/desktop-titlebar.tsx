import { getCurrentWindow } from "@tauri-apps/api/window";
import { Maximize2, Minimize2, Minus, Pin, X } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import type { MouseEvent, PointerEvent, ReactNode } from "react";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cleanupAsyncRegistration } from "@/lib/async-cleanup";
import { t } from "@/lib/i18n";
import { desktopWindowClient } from "@/lib/tauri/desktop-window-client";
import { cn } from "@/lib/utils";

export function DesktopTitlebar({
  title,
  status,
  alwaysOnTop,
  onAlwaysOnTopChange,
  onError,
}: {
  title: string;
  status?: ReactNode;
  alwaysOnTop?: boolean;
  onAlwaysOnTopChange?(enabled: boolean): Promise<void> | void;
  onError?(error: unknown): void;
}) {
  const controlledAlwaysOnTop = alwaysOnTop !== undefined;
  const [windowAlwaysOnTop, setWindowAlwaysOnTop] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [pinPending, setPinPending] = useState(false);
  const pinned = alwaysOnTop ?? windowAlwaysOnTop;
  const reportError = (error: unknown) => {
    if (onError) onError(error);
    else console.error("desktop titlebar operation failed", error);
  };
  const reportEffectError = useEffectEvent(reportError);
  const run = (operation: () => Promise<void>) => {
    void operation().catch(reportError);
  };

  useEffect(() => {
    if (controlledAlwaysOnTop) return;
    let active = true;
    void desktopWindowClient
      .isAlwaysOnTop()
      .then((enabled) => {
        if (active) setWindowAlwaysOnTop(enabled);
      })
      .catch(reportEffectError);
    return () => {
      active = false;
    };
  }, [controlledAlwaysOnTop]);

  useEffect(() => {
    let active = true;
    const currentWindow = getCurrentWindow();
    const syncMaximized = () => {
      void currentWindow
        .isMaximized()
        .then((value) => {
          if (active) setMaximized(value);
        })
        .catch(() => undefined);
    };
    syncMaximized();
    const cleanup = cleanupAsyncRegistration(
      currentWindow.onResized(syncMaximized),
    );
    return () => {
      active = false;
      cleanup();
    };
  }, []);

  const toggleAlwaysOnTop = () => {
    if (pinPending) return;
    const enabled = !pinned;
    setPinPending(true);
    const operation = onAlwaysOnTopChange
      ? Promise.resolve(onAlwaysOnTopChange(enabled))
      : desktopWindowClient.setAlwaysOnTop(enabled);
    void operation
      .then(() => {
        if (!controlledAlwaysOnTop) setWindowAlwaysOnTop(enabled);
      })
      .catch(reportError)
      .finally(() => setPinPending(false));
  };
  const toggleMaximized = () => {
    run(async () => {
      await desktopWindowClient.toggleMaximized();
      setMaximized(await getCurrentWindow().isMaximized());
    });
  };
  const startDragging = (event: PointerEvent<HTMLElement>) => {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      event.detail !== 1 ||
      (event.target as HTMLElement).closest("button") !== null
    )
      return;
    run(desktopWindowClient.startDragging);
  };
  const handleDoubleClick = (event: MouseEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest("button") !== null) return;
    toggleMaximized();
  };

  return (
    <header
      className="desktop-titlebar"
      onPointerDown={startDragging}
      onDoubleClick={handleDoubleClick}
    >
      <span className="absolute left-3 flex items-center">{status}</span>
      <strong className="pointer-events-none min-w-0 flex-1 truncate px-40 text-center text-sm font-medium max-[480px]:sr-only">
        {title}
      </strong>
      <div className="absolute right-1 flex h-full items-center">
        <TitleButton
          label={t("Always on top")}
          pressed={pinned}
          disabled={pinPending}
          onClick={toggleAlwaysOnTop}
        >
          <Pin className={cn(pinned && "fill-current")} aria-hidden="true" />
        </TitleButton>
        <TitleButton
          label={t("Minimize")}
          onClick={() => run(desktopWindowClient.minimize)}
        >
          <Minus aria-hidden="true" />
        </TitleButton>
        <TitleButton
          label={t(maximized ? "Restore" : "Maximize")}
          onClick={toggleMaximized}
        >
          {maximized ? (
            <Minimize2 aria-hidden="true" />
          ) : (
            <Maximize2 aria-hidden="true" />
          )}
        </TitleButton>
        <TitleButton
          label={t("Close")}
          danger
          onClick={() => run(desktopWindowClient.close)}
        >
          <X aria-hidden="true" />
        </TitleButton>
      </div>
    </header>
  );
}

function TitleButton({
  label,
  danger = false,
  pressed,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  pressed?: boolean;
  disabled?: boolean;
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            className={cn(
              "grid h-full w-10 place-items-center outline-none transition-[color,background-color,opacity,transform] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:scale-90 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5",
              pressed && "bg-muted text-foreground",
              danger
                ? "hover:bg-destructive hover:text-destructive-foreground"
                : "hover:bg-muted",
            )}
            aria-label={label}
            aria-pressed={pressed}
            disabled={disabled}
            type="button"
            onClick={onClick}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
