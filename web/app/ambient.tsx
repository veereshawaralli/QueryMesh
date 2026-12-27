import { useEffect, useRef } from "react";

// Subtle points drift along a wave. Stop drawing when hidden or motion is reduced.
export default function Ambient() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!,
      ctx = el.getContext("2d");
    if (!ctx) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let w = 0,
      h = 0,
      x = -1000,
      y = -1000,
      frame = 0,
      last = 0;
    function resize() {
      const dp = Math.min(devicePixelRatio, 1.5);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = w * dp;
      el.height = h * dp;
      ctx!.setTransform(dp, 0, 0, dp, 0, 0);
    }
    const obs = new ResizeObserver(resize);
    obs.observe(el);
    resize();
    function move(e: PointerEvent) {
      x = e.clientX;
      y = e.clientY + scrollY;
    }
    function leave() {
      x = y = -1000;
    }
    function draw(ms: number) {
      frame = requestAnimationFrame(draw);
      if (ms - last < 42) return;
      last = ms;
      const t = ms / 1000;
      ctx!.clearRect(0, 0, w, h);
      const n = Math.min(180, Math.ceil(w / 8));
      for (let i = 0; i < n; i++) {
        const u = (i * 0.61803399 + t * 0.009) % 1;
        const a = w * u;
        const b =
          h *
          (0.73 +
            0.116 * Math.sin(u * 5.2 - 0.8 + t * 0.13) +
            0.105 * Math.sin(i * 261.4 + t * 0.25) +
            (w < 650 ? 0.085 : 0));
        const d = Math.hypot(x - a, y - b);
        const hover = Math.max(0, 1 - d / 170);
        ctx!.fillStyle =
          "rgba(208,229,255," +
          (0.14 + 0.11 * Math.sin(i + t) + 0.62 * hover) +
          ")";
        ctx!.beginPath();
        ctx!.arc(a, b - 12 * hover, 0.55 + (i % 4) / 6 + hover, 0, 2 * Math.PI);
        ctx!.fill();
        if (hover > 0.28) {
          ctx!.strokeStyle = "rgba(185,218,255," + 0.19 * hover + ")";
          ctx!.beginPath();
          ctx!.moveTo(a, b - 12 * hover);
          ctx!.lineTo(x, y);
          ctx!.stroke();
        }
      }
    }
    function sync() {
      cancelAnimationFrame(frame);
      ctx!.clearRect(0, 0, w, h);
      if (!reduce.matches && !document.hidden)
        frame = requestAnimationFrame(draw);
    }
    reduce.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pointermove", move);
    document.addEventListener("pointerleave", leave);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      obs.disconnect();
      reduce.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <canvas ref={canvas} className="ambient" aria-hidden="true" />;
}
