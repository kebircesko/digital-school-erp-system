import { useEffect } from "react";
import { api } from "../services/api";

const INTERVAL = 5000;
// Kur dikush tjetër ndryshon diçka, listat e hapura rifreskohen vetë.
export function useRemoteChanges(userId) {
  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    let version, checking;
    const check = async () => {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const next = (
          await api("/dashboard/changes", { signal: controller.signal })
        ).version;
        if (controller.signal.aborted || next === undefined) return;
        if (version !== undefined && next !== version) {
          window.dispatchEvent(new Event("student-updated"));
          window.dispatchEvent(new Event("billing-updated"));
        }
        version = next;
      } catch {
        // Lidhja provohet përsëri në radhën tjetër.
      } finally {
        checking = false;
      }
    };
    check();
    const timer = setInterval(check, INTERVAL);
    document.addEventListener("visibilitychange", check);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [userId]);
}
