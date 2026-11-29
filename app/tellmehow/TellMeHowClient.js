"use client";

import { useEffect, useRef } from "react";
import { TMH_VERSION } from "./version";

const FILES = ["core.js", "mechanics.js", "levels.js", "ui.js"];

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-tmh="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded) resolve();
      else existing.addEventListener("load", () => resolve(), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.dataset.tmh = src;
    s.onload = () => {
      s.dataset.loaded = "1";
      resolve();
    };
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(s);
  });
}

export default function TellMeHowClient() {
  const ref = useRef(null);

  useEffect(() => {
    let destroy = null;
    let cancelled = false;
    (async () => {
      try {
        for (const f of FILES) await loadScript(`/tellmehow/${f}?v=${TMH_VERSION}`);
        if (!cancelled && ref.current && window.TellMeHow) {
          destroy = window.TellMeHow.mount(ref.current);
        }
      } catch {
        if (ref.current) ref.current.textContent = "The game failed to load. Try refreshing.";
      }
    })();
    return () => {
      cancelled = true;
      if (destroy) destroy();
    };
  }, []);

  return <div ref={ref} className="tmhMount" />;
}
