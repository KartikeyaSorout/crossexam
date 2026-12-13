import { useEffect, useRef, useState } from "react";

interface MeshNode {
  id: string;
  label: string;
  xPct: number;
  yPct: number;
  depth: number;
}

const FLOATING_NODES: MeshNode[] = [
  { id: "n1", label: "Concept Graph", xPct: 58, yPct: 24, depth: 1.2 },
  { id: "n2", label: "Fault Injection", xPct: 36, yPct: 48, depth: 0.9 },
  { id: "n3", label: "Bluff Detection", xPct: 16, yPct: 68, depth: 1.35 },
  { id: "n4", label: "Live Sandbox", xPct: 72, yPct: 67, depth: 1.05 },
  { id: "n5", label: "Repair Plan", xPct: 42, yPct: 81, depth: 1.45 },
];

export function NeuralMeshHero() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ nx: 0, ny: 0, active: false });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let time = 0;
    let smoothNx = 0;
    let smoothNy = 0;

    // Generate deterministic 3D lattice points on a tilted neural wave/torus
    const cols = 16;
    const rows = 12;
    const basePoints: Array<{ u: number; v: number }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        basePoints.push({ u: c / (cols - 1), v: r / (rows - 1) });
      }
    }

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = parent.clientWidth * dpr;
      canvas.height = parent.clientHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const project = (u: number, v: number, t: number, w: number, h: number) => {
      // Sweeping 3D curved surface like an organic wireframe wave/sphere
      const angle = (u - 0.5) * 2.6 + smoothNx * 0.45;
      const phi = (v - 0.5) * 2.1 + smoothNy * 0.35;
      const wave = Math.sin(u * 5.2 + t * 0.9) * Math.cos(v * 4.1 - t * 0.7) * 26;
      const radius = Math.min(w, h) * 0.48;

      const x3 = Math.sin(angle) * Math.cos(phi * 0.7) * radius + wave * 0.6;
      const y3 = Math.sin(phi) * radius * 0.72 - (u - 0.5) * 70 + wave * 0.5;
      const z3 = Math.cos(angle) * Math.cos(phi * 0.7) * radius;

      const fov = 440;
      const scale = fov / (fov + z3 + 180);
      return {
        x: w * 0.54 + x3 * scale,
        y: h * 0.5 + y3 * scale,
        scale,
        alpha: Math.max(0.12, Math.min(0.85, (scale - 0.45) * 1.4)),
      };
    };

    const draw = () => {
      time += 0.014;
      smoothNx += (pointerRef.current.nx - smoothNx) * 0.08;
      smoothNy += (pointerRef.current.ny - smoothNy) * 0.08;

      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      ctx.clearRect(0, 0, w, h);

      // Ambient teal aura behind mesh
      const grad = ctx.createRadialGradient(
        w * (0.55 + smoothNx * 0.08),
        h * (0.48 + smoothNy * 0.08),
        10,
        w * 0.55,
        h * 0.48,
        Math.max(w, h) * 0.52
      );
      grad.addColorStop(0, "rgba(20, 184, 166, 0.24)");
      grad.addColorStop(0.55, "rgba(6, 182, 212, 0.07)");
      grad.addColorStop(1, "rgba(2, 6, 13, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const projected = basePoints.map((pt) => project(pt.u, pt.v, time, w, h));

      // Wireframe lattice lines
      ctx.lineWidth = 0.85;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const p1 = projected[idx];
          if (c + 1 < cols) {
            const p2 = projected[idx + 1];
            ctx.strokeStyle = `rgba(45, 212, 191, ${Math.min(p1.alpha, p2.alpha) * 0.45})`;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
          if (r + 1 < rows) {
            const p3 = projected[(r + 1) * cols + c];
            ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(p1.alpha, p3.alpha) * 0.42})`;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.stroke();
          }
        }
      }

      // Glowing vertices
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        ctx.fillStyle = `rgba(94, 234, 212, ${p.alpha * 0.9})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.4 * p.scale + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerRef.current = { nx, ny, active: true };
    setTilt({ rx: -ny * 4, ry: nx * 5 });
  };

  const handlePointerLeave = () => {
    pointerRef.current = { nx: 0, ny: 0, active: false };
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative h-[300px] sm:h-[340px] lg:h-[370px] w-full select-none overflow-hidden"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Orthogonal circuit connector SVG matching the BLAZE node diagram */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full transition-transform duration-300 ease-out"
        style={{
          transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        }}
      >
        <path
          d="M 58 29 L 58 40 L 42 40 L 42 48"
          fill="none"
          stroke="rgba(45, 212, 191, 0.45)"
          strokeWidth="0.35"
        />
        <path
          d="M 42 53 L 42 61 L 24 61 L 24 68"
          fill="none"
          stroke="rgba(56, 189, 248, 0.45)"
          strokeWidth="0.35"
        />
        <path
          d="M 52 50 L 76 50 L 76 66"
          fill="none"
          stroke="rgba(45, 212, 191, 0.45)"
          strokeWidth="0.35"
        />
        <path
          d="M 46 54 L 46 81"
          fill="none"
          stroke="rgba(45, 212, 191, 0.35)"
          strokeWidth="0.35"
          className="animate-dash-flow"
        />
        <ellipse
          cx="62"
          cy="14"
          rx="5"
          ry="2"
          fill="none"
          stroke="rgba(56, 189, 248, 0.35)"
          strokeWidth="0.3"
        />
        <ellipse
          cx="82"
          cy="52"
          rx="4.5"
          ry="1.8"
          fill="none"
          stroke="rgba(45, 212, 191, 0.3)"
          strokeWidth="0.3"
        />
      </svg>

      {/* Floating glass capability badges with smooth pointer parallax */}
      <div
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: `perspective(900px) rotateX(${tilt.rx * 0.7}deg) rotateY(${tilt.ry * 0.7}deg)`,
        }}
      >
        {FLOATING_NODES.map((node) => {
          const isHovered = hoveredNode === node.id;
          return (
            <div
              key={node.id}
              onMouseEnter={() => setHoveredNode(node.id)}
              onMouseLeave={() => setHoveredNode(null)}
              style={{
                left: `${node.xPct}%`,
                top: `${node.yPct}%`,
                transform: `translate(${tilt.ry * node.depth * 1.4}px, ${-tilt.rx * node.depth * 1.4}px)`,
              }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium backdrop-blur-md transition-all duration-300 ease-out cursor-default ${
                isHovered
                  ? "border-teal-300/70 bg-teal-500/20 text-white shadow-[0_0_24px_rgba(45,212,191,0.35)] scale-105"
                  : "border-teal-400/25 bg-[#061524]/75 text-slate-200/90 shadow-lg shadow-black/40"
              }`}
            >
              {node.label}
            </div>
          );
        })}
      </div>
    </div>
  );
}
