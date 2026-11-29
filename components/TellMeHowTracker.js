"use client";

// Logs which rccolamachine pages a visitor opens, in this browser only (localStorage).
// Tell Me How reads it for the levels that send players around the site. Nothing leaves the device.
import { useEffect } from "react";
import { usePathname } from "next/navigation";

const KEY = "tellmehow.visits";

export default function TellMeHowTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    try {
      const list = JSON.parse(localStorage.getItem(KEY) || "[]");
      list.push({ p: pathname, t: Date.now() });
      localStorage.setItem(KEY, JSON.stringify(list.slice(-100)));
    } catch {
      // storage unavailable (private mode): the site levels just won't light up
    }
  }, [pathname]);
  return null;
}
