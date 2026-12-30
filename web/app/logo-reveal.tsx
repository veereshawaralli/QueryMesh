import { useEffect, useState } from "react";

// The SVG's centre node is at (126, 106). Keep that point pinned to the
// viewport centre as the original mark becomes a window onto the page.
const mark = {
  href: "/querymesh.svg",
  x: -126,
  y: -106,
  width: 256,
  height: 224,
};

export default function LogoReveal() {
  const [done, finish] = useState(false);
  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches || location.search || location.hash) {
      finish(true);
      return;
    }
    const dismiss = () => finish(true);
    const controller = new AbortController();
    const options = { once: true, passive: true, signal: controller.signal };
    for (const name of ["pointerdown", "keydown", "scroll", "pagehide"])
      window.addEventListener(name, dismiss, options);
    motion.addEventListener("change", dismiss, options);
    const timer = setTimeout(dismiss, 1650);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);
  if (done) return null;
  return (
    <svg
      className="logoReveal"
      viewBox="-500 -500 1000 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) finish(true);
      }}
    >
      <defs>
        <radialGradient id="introGlow">
          <stop stopColor="#ff7c21" stopOpacity=".22" />
          <stop offset=".42" stopColor="#ff6810" stopOpacity=".055" />
          <stop offset="1" stopColor="#ff6300" stopOpacity="0" />
        </radialGradient>
        <mask
          id="logoWindow"
          maskUnits="userSpaceOnUse"
          x="-500"
          y="-500"
          width="1000"
          height="1000"
        >
          <rect x="-500" y="-500" width="1000" height="1000" fill="white" />
          <g className="logoZoom">
            <image {...mark} style={{ filter: "brightness(0)" }} />
            <circle className="logoAperture" r="11" fill="black" />
          </g>
        </mask>
      </defs>
      <g mask="url(#logoWindow)">
        <rect x="-500" y="-500" width="1000" height="1000" fill="var(--bg)" />
        <circle r="248" fill="url(#introGlow)" />
      </g>
      <g className="logoZoom">
        <image {...mark} className="logoMetal" />
      </g>
    </svg>
  );
}
