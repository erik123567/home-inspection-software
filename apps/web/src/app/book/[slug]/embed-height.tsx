"use client";
import { useEffect } from "react";

/** When the booking page is inside an iframe on the company's site, tell the parent page how tall it is. */
export function EmbedHeight() {
  useEffect(() => {
    if (window.parent === window) return;
    const post = () => window.parent.postMessage({ bookingHeight: document.documentElement.scrollHeight }, "*");
    const ro = new ResizeObserver(post);
    ro.observe(document.body);
    post();
    return () => ro.disconnect();
  }, []);
  return null;
}
