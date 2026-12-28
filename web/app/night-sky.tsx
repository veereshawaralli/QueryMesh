import { useEffect, useRef } from "react";

// Paint once per size. Keep the title and the controls clear of bright stars.
export default function NightSky() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const observer = new ResizeObserver(() => {
      const w = el.clientWidth,
        h = el.clientHeight;
      const scale = Math.min(devicePixelRatio, 1.5);
      el.width = w * scale;
      el.height = h * scale;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      let seed = 1947;
      const rand = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const count = Math.min(630, Math.round((w * h) / 2100));
      for (let i = 0; i < count; i++) {
        const u = rand(),
          v = rand(),
          x = w * u,
          y = h * v;
        const distance = Math.hypot(
          (u - 0.5) * (w > 760 ? 2.9 : 2.1),
          (v - 0.43) * 2.7,
        );
        const fade = Math.min(1, Math.max(0, (distance - 0.8) * 2.3));
        if (!fade || v < 0.095 || v > 0.76) continue;
        const bright = rand();
        const tint = u < 0.52 ? "255,218,182" : "255,194,137";
        if (bright > 0.958) {
          const r = 5 + rand() * 12;
          const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
          glow.addColorStop(0, "rgba(" + tint + ",.58)");
          glow.addColorStop(0.22, "rgba(" + tint + ",.15)");
          glow.addColorStop(1, "rgba(" + tint + ",0)");
          ctx.globalAlpha = fade;
          ctx.fillStyle = glow;
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
          if (bright > 0.985) {
            ctx.fillStyle = "rgba(" + tint + ",.55)";
            ctx.fillRect(x - r * 0.45, y - 0.3, r * 0.9, 0.6);
            ctx.fillRect(x - 0.3, y - r * 0.55, 0.6, r * 1.1);
          }
        }
        ctx.globalAlpha = fade * (0.22 + bright * 0.73);
        ctx.fillStyle = bright > 0.8 ? "#fffbf7" : "rgb(" + tint + ")";
        ctx.beginPath();
        ctx.arc(x, y, 0.42 + bright ** 4 * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="nightSky" />;
}
