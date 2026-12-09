import { useCallback, useEffect, useRef, useState } from "react";

import { useSnapshotStream } from "@/hooks/use-snapshot-stream";
import { diagnosticsClient } from "@/lib/tauri/diagnostics-client";
import type { DiagnosticsSnapshot } from "@/lib/tauri/generated/DiagnosticsSnapshot";
import { type CommandError, toCommandError } from "@/lib/tauri/command-error";

import { diagnosticsSnapshotIsAtLeast } from "./diagnostics-model";

export type DiagnosticsAction =
  "run" | "import-pcapng" | "import-json" | "export-json" | "export-pcapng";

export type DiagnosticsPerformResult =
  "performed" | "cancelled" | "confirmation_required";

export function useDiagnostics() {
  const [actionError, setActionError] = useState<CommandError | null>(null);
  const [pendingAction, setPendingAction] = useState<DiagnosticsAction | null>(
    null,
  );
  const generation = useRef(0);

  useEffect(() => {
    const current = generation;
    return () => {
      current.current += 1;
    };
  }, []);

  const acceptIfAtLeast = (
    current: DiagnosticsSnapshot | null,
    incoming: DiagnosticsSnapshot,
  ) => (diagnosticsSnapshotIsAtLeast(incoming, current) ? incoming : null);

  const { state, streamError, applySnapshot, clearStreamError, retry } =
    useSnapshotStream<DiagnosticsSnapshot>({
      keepReadyOnReload: true,
      getSnapshot: () => diagnosticsClient.getSnapshot(),
      subscribe: (onSnapshot, onError) =>
        diagnosticsClient.subscribe(onSnapshot, onError),
      acceptInitial: acceptIfAtLeast,
      reduceEvent: acceptIfAtLeast,
    });

  const perform = useCallback(
    async (
      action: DiagnosticsAction,
      replaceCurrent = false,
    ): Promise<DiagnosticsPerformResult> => {
      const ticket = ++generation.current;
      setPendingAction(action);
      setActionError(null);
      try {
        if (action === "run") {
          const snapshot = await diagnosticsClient.run();
          if (ticket === generation.current) applySnapshot(snapshot);
          return "performed";
        }
        const result =
          action === "import-pcapng"
            ? await diagnosticsClient.importPcapng(replaceCurrent)
            : action === "import-json"
              ? await diagnosticsClient.importJson(replaceCurrent)
              : action === "export-json"
                ? await diagnosticsClient.exportJson()
                : await diagnosticsClient.exportPcapng();
        if (ticket === generation.current) applySnapshot(result.snapshot);
        return result.performed ? "performed" : "cancelled";
      } catch (error) {
        const parsed = toCommandError(error);
        if (
          parsed.code === "confirmation_required" &&
          !replaceCurrent &&
          (action === "import-pcapng" || action === "import-json")
        ) {
          return "confirmation_required";
        }
        if (ticket === generation.current) setActionError(parsed);
        return "cancelled";
      } finally {
        if (ticket === generation.current) setPendingAction(null);
      }
    },
    [applySnapshot],
  );

  return {
    state,
    streamError,
    actionError,
    pendingAction,
    perform,
    clearNotice: () => {
      clearStreamError();
      setActionError(null);
    },
    retry,
  };
}
