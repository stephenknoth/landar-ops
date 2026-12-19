import { useEffect, useState } from "react";
import { notifications } from "@mantine/notifications";
import type { DeviceDraft } from "./types";

export function useDeviceDrafts(userId: number, load = true) {
  const prefix = "landar:draft:" + userId + ":";
  const [drafts, setDrafts] = useState<DeviceDraft[]>([]);
  useEffect(() => {
    if (!load) return;
    const refresh = () => {
      const saved: DeviceDraft[] = [];
      let keys: string[];
      try {
        keys = Object.keys(localStorage);
      } catch {
        return;
      }
      for (const key of keys) {
        if (!key.startsWith(prefix)) continue;
        try {
          const draft = JSON.parse(
            localStorage.getItem(key) ?? "null",
          ) as DeviceDraft | null;
          if (
            draft &&
            prefix + draft.id === key &&
            (draft.data.kind === "expense" || draft.data.kind === "time")
          )
            saved.push(draft);
        } catch {
          // A damaged entry must not hide other drafts.
        }
      }
      setDrafts(saved);
    };
    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("landar-drafts", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("landar-drafts", refresh);
    };
  }, [load, prefix]);
  const store = (draft: Omit<DeviceDraft, "id"> & { id?: string }) => {
    try {
      const id = draft.id ?? crypto.randomUUID?.() ?? String(Date.now());
      localStorage.setItem(prefix + id, JSON.stringify({ ...draft, id }));
    } catch {
      notifications.show({
        color: "red",
        message:
          "Could not store the draft. Check available space or remove the receipt.",
      });
      return false;
    }
    window.dispatchEvent(new Event("landar-drafts"));
    notifications.show({
      message: "Draft saved on this device. Review and submit when online.",
    });
    return true;
  };
  const discard = (id: string) => {
    localStorage.removeItem(prefix + id);
    window.dispatchEvent(new Event("landar-drafts"));
  };
  return { drafts, store, discard };
}
