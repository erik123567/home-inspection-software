"use client";
import { useEffect } from "react";
import { markRead } from "./actions";

/** Marks the messages on screen as read once the page has been shown. */
export function MarkRead({ ids }: { ids: string[] }) {
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const t = setTimeout(() => { void markRead(key.split(",")); }, 1500);
    return () => clearTimeout(t);
  }, [key]);
  return null;
}
