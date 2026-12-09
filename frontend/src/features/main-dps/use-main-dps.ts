import { useCallback, useEffect, useRef, useState } from "react";

import { mainDpsClient } from "@/lib/tauri/main-dps-client";
import type { MainDpsSnapshot } from "@/lib/tauri/generated/MainDpsSnapshot";
import { type CommandError, toCommandError } from "@/lib/tauri/command-error";

import { isGenerationNewer } from "./main-dps-model";

interface MainDpsActionNotice {
  id: number;
  action: string;
  status: "pending" | "success";
}

export function useMainDps() {
  const [snapshot, setSnapshot] = useState<MainDpsSnapshot | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<MainDpsActionNotice | null>(
    null,
  );
  const generation = useRef<string | null>(null);
  const pendingRef = useRef(false);
  const actionId = useRef(0);

  const apply = useCallback((next: MainDpsSnapshot) => {
    if (!isGenerationNewer(next.generation, generation.current)) return;
    generation.current = next.generation;
    setSnapshot(next);
  }, []);

  useEffect(() => {
    let active = true;
    void mainDpsClient
      .getSnapshot()
      .then((next) => {
        if (active) apply(next);
      })
      .catch((value) => {
        if (active) setError(toCommandError(value));
      });
    const unsubscribe = mainDpsClient.subscribe(
      (next) => {
        if (active) apply(next);
      },
      (err) => {
        if (active) setError(err);
      },
    );
    return () => {
      active = false;
      actionId.current += 1;
      unsubscribe();
    };
  }, [apply]);

  useEffect(() => {
    if (actionNotice?.status !== "success") return;
    const timer = window.setTimeout(() => setActionNotice(null), 2_200);
    return () => window.clearTimeout(timer);
  }, [actionNotice]);

  const beginAction = useCallback((action: string) => {
    const id = ++actionId.current;
    setActionNotice({ id, action, status: "pending" });
    return id;
  }, []);

  const completeAction = useCallback((id: number, action: string) => {
    if (actionId.current !== id) return;
    setActionNotice({ id, action, status: "success" });
  }, []);

  const mutate = useCallback(
    async (name: string, action: () => Promise<MainDpsSnapshot>) => {
      if (pendingRef.current) return;
      pendingRef.current = true;
      const id = beginAction(name);
      setPending(name);
      setError(null);
      try {
        const next = await action();
        if (actionId.current === id) {
          apply(next);
          completeAction(id, name);
        }
      } catch (value) {
        if (actionId.current === id) {
          setActionNotice(null);
          setError(toCommandError(value));
        }
      } finally {
        pendingRef.current = false;
        if (actionId.current === id) setPending(null);
      }
    },
    [apply, beginAction, completeAction],
  );

  const effect = useCallback(
    async (name: string, action: () => Promise<unknown>) => {
      if (pendingRef.current) return;
      pendingRef.current = true;
      const id = beginAction(name);
      setPending(name);
      setError(null);
      try {
        await action();
        completeAction(id, name);
      } catch (value) {
        if (actionId.current === id) {
          setActionNotice(null);
          setError(toCommandError(value));
        }
      } finally {
        pendingRef.current = false;
        if (actionId.current === id) setPending(null);
      }
    },
    [beginAction, completeAction],
  );

  return {
    snapshot,
    error,
    pending,
    actionNotice,
    setActionNotice,
    setError,
    apply,
    mutate,
    effect,
  };
}
