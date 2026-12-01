"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// Client half of the Petworld page: the embedded viewer, its 2D/3D choice, and the
// iPhone path. The postMessage protocol and the full-page URL come from the petworld
// repo's docs/EMBED.md.
const BACK_URL = "https://rccolamachine.com/petworld";
const REDIRECTED_KEY = "pw.fullPageRedirected";

function viewerOrigin(watchUrl) {
  try {
    return new URL(watchUrl).origin;
  } catch {
    return "";
  }
}

function fullPageUrl(watchUrl) {
  try {
    const url = new URL(watchUrl);
    url.searchParams.set("full", "1");
    url.searchParams.set("back", BACK_URL);
    return url.toString();
  } catch {
    return watchUrl;
  }
}

// iPhone Safari has no Fullscreen API on elements (iPad and desktops do), so the embed is
// stuck in the page there; the viewer's own full-page mode is the better way to watch.
function canFullscreen() {
  const el = document.documentElement;
  return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
}

const noSubscribe = () => () => {};
const clientLayout = () => (canFullscreen() ? "embed" : "full");
const serverLayout = () => "checking";

export default function PetworldEmbed({ watchUrl }) {
  const frame = useRef(null);
  const origin = viewerOrigin(watchUrl);
  const fullUrl = fullPageUrl(watchUrl);
  // "checking" on the server, then "embed" (iframe) or "full" (link to the full-page viewer)
  const layout = useSyncExternalStore(noSubscribe, clientLayout, serverLayout);
  const [view, setView] = useState("auto");
  const [mode, setMode] = useState("");

  useEffect(() => {
    if (layout !== "full") return;
    // Go straight to the full page once per tab; coming back via its "back" link lands
    // here again, so after that the page shows a link instead of bouncing the visitor away.
    try {
      if (sessionStorage.getItem(REDIRECTED_KEY) === "1") return;
      sessionStorage.setItem(REDIRECTED_KEY, "1");
    } catch {
      return; // no storage: never risk a redirect loop
    }
    window.location.replace(fullUrl);
  }, [layout, fullUrl]);

  useEffect(() => {
    if (layout !== "embed") return undefined;
    const onMessage = (event) => {
      if (event.source !== frame.current?.contentWindow || event.data?.type !== "pw:view") return;
      setView(event.data.view);
      setMode(event.data.mode || "");
    };
    window.addEventListener("message", onMessage);
    // the viewer also announces its view when it boots; ask in case it already has
    frame.current?.contentWindow?.postMessage({ type: "pw:getView" }, origin);
    return () => window.removeEventListener("message", onMessage);
  }, [layout, origin]);

  const choose = (next) => {
    setView(next);
    frame.current?.contentWindow?.postMessage({ type: "pw:setView", view: next }, origin);
  };

  if (layout === "full") {
    return (
      <div className="petFeedNotice petFullPage">
        <p>The world needs the whole screen on a phone.</p>
        <a className="btn" href={fullUrl}>
          Open full screen
        </a>
      </div>
    );
  }

  return (
    <>
      <div className="petViewBar">
        <label className="petViewLabel" htmlFor="petView">
          view
        </label>
        <select
          id="petView"
          className="ui-input ui-select petViewSelect"
          value={view}
          onChange={(event) => choose(event.target.value)}
          disabled={layout !== "embed"}
        >
          <option value="auto">{view === "auto" && mode ? `auto (${mode.toUpperCase()})` : "auto"}</option>
          <option value="3d">3D</option>
          <option value="2d">2D</option>
        </select>
        <a className="petViewFull" href={fullUrl}>
          full page
        </a>
      </div>
      <div className="petFrameWrap">
        {layout === "embed" ? (
          <iframe
            ref={frame}
            className="petFrame"
            src={watchUrl}
            title="Petworld live view"
            allow="autoplay; fullscreen"
            allowFullScreen
            loading="lazy"
            onLoad={() => frame.current?.contentWindow?.postMessage({ type: "pw:getView" }, origin)}
          />
        ) : null}
      </div>
    </>
  );
}
