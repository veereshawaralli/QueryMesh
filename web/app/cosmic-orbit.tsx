import { useEffect, useRef } from "react";

// The horizon textures and trajectories share a 1440 x 900 coordinate system.
// The lower 420 units contain all the moving elements.
const width = 1440,
  height = 420;
const tracks = Array.from({ length: 5 }, (_, i) => ({
  left: -120 + i * 106,
  span: 1680 - i * 216,
  base: 380 + i * 24,
  rise: 245 - i * 28,
  tilt: (i % 2 ? 1 : -1) * (300 - i * 40),
}));

function paintOrbit(
  ctx: CanvasRenderingContext2D,
  phase: number,
  light: boolean,
) {
  ctx.clearRect(0, 0, width, height);
  const sun = 720 + 145 * Math.sin(phase * Math.PI * 2);
  const horizon = 2180 - Math.sqrt(1990 ** 2 - (sun - 720) ** 2);
  ctx.save();
  ctx.translate(sun, horizon);
  ctx.scale(1, 0.24);
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 304);
  halo.addColorStop(0, "#fffef2");
  halo.addColorStop(0.16, "#ffedacbf");
  halo.addColorStop(0.5, "#ff82004a");
  halo.addColorStop(1, "#ff620000");
  ctx.fillStyle = halo;
  ctx.fillRect(-304, -304, 608, 608);
  ctx.scale(0.86, 0.13);
  ctx.fillRect(-304, -304, 608, 608);
  ctx.restore();

  for (const [i, track] of tracks.entries()) {
    const x = (u: number) => track.left + track.span * u;
    const y = (u: number) =>
      track.base - 4 * track.rise * u * (1 - u) + track.tilt * (u - 0.5);
    ctx.beginPath();
    ctx.moveTo(x(0), y(0));
    ctx.quadraticCurveTo(x(0.5), track.base - 2 * track.rise, x(1), y(1));
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = light ? "#b3420066" : "#ffbe8059";
    ctx.stroke();

    const progress = (phase + i * 0.224 + 0.16) % 1;
    const u = i % 2 ? progress : 1 - progress;
    const tail = u + (i % 2 ? -0.095 : 0.095);
    const color = light ? "#dc4800" : "#ffae57";
    ctx.save();
    ctx.globalAlpha = Math.min(1, 12 * u, 12 * (1 - u));
    const streak = ctx.createLinearGradient(x(tail), y(tail), x(u), y(u));
    streak.addColorStop(0, color + "00");
    streak.addColorStop(1, color);
    ctx.strokeStyle = streak;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let step = 0; step <= 12; step++) {
      const v = tail + ((u - tail) * step) / 12;
      ctx.lineTo(x(v), y(v));
    }
    ctx.stroke();
    const glow = ctx.createRadialGradient(x(u), y(u), 0, x(u), y(u), 24);
    glow.addColorStop(0, color);
    glow.addColorStop(0.25, color + "9c");
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(x(u) - 24, y(u) - 24, 48, 48);
    ctx.beginPath();
    ctx.arc(x(u), y(u), 3.4 - i * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();
  }
}

export default function CosmicOrbit({ light }: { light: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0,
      last = 0,
      elapsed = 0;
    const tick = (time: number) => {
      if (time - last >= 1000 / 24) {
        if (last) elapsed = (elapsed + time - last) % 8000;
        last = time;
        paintOrbit(ctx, elapsed / 8000, light);
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      paintOrbit(ctx, elapsed / 8000, light);
      if (!reduce.matches && !document.hidden)
        frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(() => {
      const scale = Math.min(devicePixelRatio, 2);
      el.width = Math.min(2560, Math.round(el.clientWidth * scale));
      el.height = Math.min(900, Math.round(el.clientHeight * scale));
      ctx.setTransform(el.width / width, 0, 0, el.height / height, 0, 0);
      paintOrbit(ctx, elapsed / 8000, light);
    });
    observer.observe(el);
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [light]);
  return (
    <div aria-hidden="true" className="horizon">
      <canvas ref={canvas} className="orbit" />
    </div>
  );
}
