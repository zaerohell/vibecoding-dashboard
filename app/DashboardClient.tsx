"use client";
import { useEffect, useMemo, useState } from "react";
import { CATEGORIES } from "@/lib/categories";

type Category = keyof typeof CATEGORIES;

interface Task {
  id: string; name: string; status: string; priority: number; dueDate: number | null;
}
interface Project {
  id: string; name: string; description: string; color: string; icon: string;
  url: string; links?: { label: string; url: string }[]; category: Category; stack: string[]; version: string; build: string;
  commit: string; status: "production" | "wip"; tasks: Task[];
}

type Bucket = "open" | "in_progress" | "done" | "blocked";

const BUCKET_LABEL: Record<Bucket, string> = {
  open: "Pendiente", in_progress: "En progreso", done: "Completada", blocked: "Bloqueada",
};
const BUCKET_COLOR: Record<Bucket, string> = {
  open: "rgba(255,255,255,0.45)", in_progress: "#0a84ff", done: "#30d158", blocked: "#ff453a",
};

// El servidor ya manda el status normalizado ("open", "in_progress", …), pero
// se aceptan también los nombres crudos de ClickUp por si cambia el origen.
function bucket(status: string): Bucket {
  const s = status.toLowerCase().trim();
  if (["done", "completadas", "completado", "closed", "complete", "completed"].includes(s)) return "done";
  if (s === "in_progress" || s.includes("progres") || s.includes("curso")) return "in_progress";
  if (s === "blocked" || s.includes("bloque")) return "blocked";
  return "open";
}

function stats(tasks: Task[]) {
  const c = { open: 0, in_progress: 0, done: 0, blocked: 0 };
  for (const t of tasks) c[bucket(t.status)]++;
  const total = tasks.length;
  return { ...c, total, active: total - c.done, pct: total ? Math.round((c.done / total) * 100) : 0 };
}

function formatBuild(b: string) {
  if (!/^\d{8}$/.test(b)) return b;
  const d = new Date(Number(b.slice(0, 4)), Number(b.slice(4, 6)) - 1, Number(b.slice(6, 8)));
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
}

function useCounter(target: number, duration = 1200) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (target === 0) { setCount(0); return; }
    let raf = 0;
    const start = performance.now();
    const frame = (now: number) => {
      const p = Math.min((now - start) / duration, 1);
      setCount(Math.round((1 - Math.pow(1 - p, 4)) * target));
      if (p < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return count;
}

const glass: React.CSSProperties = {
  background: "linear-gradient(135deg, rgba(255,255,255,0.11) 0%, rgba(255,255,255,0.04) 60%, rgba(255,255,255,0.07) 100%)",
  backdropFilter: "blur(32px) saturate(170%)",
  WebkitBackdropFilter: "blur(32px) saturate(170%)",
  border: "1px solid rgba(255,255,255,0.16)",
  boxShadow: "0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.22)",
};

// ── Piezas pequeñas ────────────────────────────────────────────────────────
function Ring({ pct, color, size = 40, stroke = 3.5 }: { pct: number; color: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)}
          style={{ transition: "stroke-dashoffset 600ms ease" }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-semibold tabular-nums"
        style={{ fontSize: size * 0.26, color: "rgba(255,255,255,0.8)" }}>
        {pct}%
      </span>
    </div>
  );
}

function StatusPill({ status }: { status: "production" | "wip" }) {
  const live = status === "production";
  const color = live ? "#30d158" : "#ffd60a";
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold"
      style={{ color, background: `${color}1f`, border: `1px solid ${color}40` }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {live ? "Live" : "WIP"}
    </span>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  const n = useCounter(value);
  return (
    <div className="flex-1 min-w-[96px] px-4 py-3">
      <p className="text-2xl font-bold tabular-nums leading-none" style={{ color: color ?? "#fff" }}>{n}</p>
      <p className="text-xs mt-1.5 whitespace-nowrap" style={{ color: "rgba(255,255,255,0.45)" }}>{label}</p>
    </div>
  );
}

// ── Mosaico de proyecto ────────────────────────────────────────────────────
function ProjectTile({ project, selected, onSelect }: {
  project: Project; selected: boolean; onSelect: () => void;
}) {
  const s = stats(project.tasks);
  const summary = s.in_progress > 0
    ? <span style={{ color: "#0a84ff" }}>{s.in_progress} en progreso</span>
    : <span>{s.active > 0 ? `${s.active} ${s.active === 1 ? "activa" : "activas"}` : s.total > 0 ? "Al corriente" : "Sin tareas"}</span>;
  const dot = <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: project.status === "production" ? "#30d158" : "#ffd60a" }} />;
  return (
    <div className="relative">
    <button type="button" onClick={onSelect} aria-pressed={selected}
      className="group w-full text-left rounded-2xl p-3 sm:p-3.5 lg:p-2 transition-colors duration-200 outline-none focus-visible:ring-2 focus-visible:ring-white/40"
      style={{
        background: selected ? `linear-gradient(135deg, ${project.color}2e, ${project.color}0d)` : "rgba(255,255,255,0.035)",
        border: `1px solid ${selected ? project.color + "80" : "rgba(255,255,255,0.08)"}`,
      }}>
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 lg:w-8 lg:h-8 rounded-xl flex items-center justify-center text-lg lg:text-base flex-shrink-0"
          style={{ background: `${project.color}22`, border: `1px solid ${project.color}40` }}>
          {project.icon}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{project.name}</p>
          <p className="hidden sm:block lg:hidden text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{project.description}</p>
          <p className="flex sm:hidden lg:flex items-center gap-1.5 text-[11px] mt-0.5" style={{ color: "rgba(255,255,255,0.45)" }}>
            {dot}{summary}
            <span className="hidden lg:inline ml-auto font-mono" style={{ color: "rgba(255,255,255,0.35)" }}>{project.version}</span>
          </p>
        </div>
        <Ring pct={s.pct} color={project.color} size={34} stroke={3} />
      </div>
      <div className="hidden sm:flex lg:hidden items-center gap-2 mt-3 text-[11px]" style={{ color: "rgba(255,255,255,0.45)" }}>
        {dot}{summary}
        <span className="ml-auto font-mono" style={{ color: "rgba(255,255,255,0.35)" }}>{project.version}</span>
      </div>
    </button>
    <a href={project.url} target="_blank" rel="noopener noreferrer"
      aria-label={`Abrir ${project.name}`} title={`Abrir ${project.name}`}
      className="absolute top-1.5 right-1.5 w-5 h-5 rounded-md flex items-center justify-center text-[11px] text-white/45 hover:text-white hover:bg-white/15 outline-none focus-visible:ring-2 focus-visible:ring-white/40">
      ↗
    </a>
    </div>
  );
}

// ── Detalle del proyecto ───────────────────────────────────────────────────
function TaskItem({ task }: { task: Task }) {
  const b = bucket(task.status);
  const done = b === "done";
  const overdue = !done && task.dueDate !== null && task.dueDate < Date.now();
  return (
    <li className="flex items-start gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.04]">
      <span className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0" style={{ background: BUCKET_COLOR[b] }} />
      <div className="min-w-0 flex-1">
        <p className={`text-sm leading-snug ${done ? "line-through text-white/35" : "text-white/90"}`}>{task.name}</p>
        <p className="text-[11px] mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>
          <span style={{ color: BUCKET_COLOR[b] }}>{BUCKET_LABEL[b]}</span>
          {task.dueDate && !done && (
            <span style={{ color: overdue ? "#ff453a" : undefined }}>
              {" · "}{new Date(task.dueDate).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}
            </span>
          )}
        </p>
      </div>
    </li>
  );
}

function ProjectDetail({ project, onClose }: { project: Project; onClose?: () => void }) {
  const s = stats(project.tasks);
  const [tab, setTab] = useState<"active" | "done">("active");
  useEffect(() => { setTab(s.active > 0 || s.done === 0 ? "active" : "done"); }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = project.tasks.filter(t => (bucket(t.status) === "done") === (tab === "done"));
  const order: Record<Bucket, number> = { blocked: 0, in_progress: 1, open: 2, done: 3 };
  list.sort((a, b) => order[bucket(a.status)] - order[bucket(b.status)]);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="h-1 rounded-t-3xl flex-shrink-0"
        style={{ background: `linear-gradient(90deg, ${project.color}, ${project.color}55)` }} />

      <div className="p-5 pb-4 flex-shrink-0">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
            style={{ background: `${project.color}26`, border: `1px solid ${project.color}50` }}>
            {project.icon}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-white leading-tight">
                <a href={project.url} target="_blank" rel="noopener noreferrer"
                  title={`Abrir ${project.name} · ${project.url}`}
                  className="hover:underline underline-offset-4 decoration-white/40 focus-visible:underline">
                  {project.name}<span aria-hidden className="ml-1 text-sm text-white/40">↗</span>
                </a>
              </h2>
              <StatusPill status={project.status} />
            </div>
            <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.5)" }}>{project.description}</p>
            {project.links && project.links.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {project.links.map(l => (
                  <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer"
                    title={l.url}
                    className="text-xs rounded-full px-2.5 py-1 text-white/80 hover:text-white hover:bg-white/10"
                    style={{ border: "1px solid rgba(255,255,255,0.2)" }}>
                    {l.label} ↗
                  </a>
                ))}
              </div>
            )}
          </div>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Cerrar"
              className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10">
              ✕
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 mt-5">
          <Ring pct={s.pct} color={project.color} size={64} stroke={5} />
          <div className="grid grid-cols-3 gap-2 flex-1">
            {([["in_progress", s.in_progress], ["open", s.open + s.blocked], ["done", s.done]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl px-2.5 py-2" style={{ background: "rgba(255,255,255,0.05)" }}>
                <p className="text-lg font-bold tabular-nums leading-none" style={{ color: BUCKET_COLOR[k] }}>{v}</p>
                <p className="text-[10px] mt-1 uppercase tracking-wide" style={{ color: "rgba(255,255,255,0.4)" }}>
                  {k === "open" ? "Pendientes" : k === "done" ? "Hechas" : "En curso"}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-1.5 flex-wrap mt-4">
          {project.stack.map(t => (
            <span key={t} className="text-[11px] px-2 py-0.5 rounded-lg"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)" }}>
              {t}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2 mt-3 text-[11px] font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>
          <span className="px-2 py-0.5 rounded-md font-bold"
            style={{ color: project.color, background: `${project.color}1a`, border: `1px solid ${project.color}35` }}>
            {project.version}
          </span>
          <span>#{project.commit}</span>
          <span>·</span>
          <span>{formatBuild(project.build)}</span>
        </div>
      </div>

      <div className="px-5 flex-shrink-0">
        <div className="flex p-1 rounded-xl text-xs font-medium" style={{ background: "rgba(0,0,0,0.25)" }}>
          {(["active", "done"] as const).map(k => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className="flex-1 py-1.5 rounded-lg transition-colors"
              style={{
                background: tab === k ? "rgba(255,255,255,0.12)" : "transparent",
                color: tab === k ? "#fff" : "rgba(255,255,255,0.45)",
              }}>
              {k === "active" ? `Activas · ${s.active}` : `Completadas · ${s.done}`}
            </button>
          ))}
        </div>
      </div>

      <ul className="flex-1 min-h-0 overflow-y-auto px-2 py-2 mt-1 dash-scroll">
        {list.length === 0 ? (
          <li className="py-10 text-center text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>
            {tab === "active" ? (s.done > 0 ? "🎉 Todo al corriente" : "Sin tareas registradas") : "Aún no hay tareas completadas"}
          </li>
        ) : list.map(t => <TaskItem key={t.id} task={t} />)}
      </ul>
    </div>
  );
}

// ── Fondo ──────────────────────────────────────────────────────────────────
function Background() {
  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" style={{ background: "#050510" }}>
      <div className="absolute inset-0"
        style={{ background: "radial-gradient(ellipse 80% 80% at 15% 10%, #1a0533 0%, transparent 60%), radial-gradient(ellipse 60% 60% at 85% 90%, #001a2e 0%, transparent 60%)" }} />
      <div className="absolute w-[640px] h-[640px] -top-48 -left-40 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(120,40,200,0.28) 0%, transparent 70%)" }} />
      <div className="absolute w-[560px] h-[560px] -bottom-48 -right-40 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(0,100,255,0.2) 0%, transparent 70%)" }} />
      <div className="absolute w-[320px] h-[320px] top-1/4 right-1/4 rounded-full"
        style={{ background: "radial-gradient(circle, rgba(229,105,15,0.14) 0%, transparent 70%)" }} />
    </div>
  );
}

// ── Main ───────────────────────────────────────────────────────────────────
export default function DashboardClient({ projects, generatedAt }: { projects: Project[]; generatedAt: number }) {
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [category, setCategory]     = useState<Category | "all">("all");
  const [query, setQuery]           = useState("");
  const [selectedId, setSelectedId] = useState(projects[0]?.id);
  const [sheetOpen, setSheetOpen]   = useState(false);

  // Se formatea en el cliente para usar la zona horaria del visitante sin
  // provocar un hydration mismatch.
  useEffect(() => {
    setLastUpdate(new Date(generatedAt).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }));
    const fromHash = window.location.hash.slice(1);
    if (projects.some(p => p.id === fromHash)) setSelectedId(fromHash);
  }, [generatedAt, projects]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheetOpen(false); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [sheetOpen]);

  const totals = useMemo(() => {
    const all = stats(projects.flatMap(p => p.tasks));
    return { ...all, live: projects.filter(p => p.status === "production").length };
  }, [projects]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: projects.length };
    for (const p of projects) c[p.category] = (c[p.category] ?? 0) + 1;
    return c;
  }, [projects]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter(p =>
      (category === "all" || p.category === category) &&
      (!q || [p.name, p.description, ...p.stack].some(v => v.toLowerCase().includes(q))));
  }, [projects, category, query]);

  const selected = projects.find(p => p.id === selectedId) ?? projects[0];

  function select(id: string) {
    setSelectedId(id);
    window.history.replaceState(null, "", `#${id}`);
    if (window.matchMedia("(max-width: 1023px)").matches) setSheetOpen(true);
  }

  const tabs: [Category | "all", string][] = [["all", "Todos"], ...(Object.entries(CATEGORIES) as [Category, string][])];

  return (
    <div className="min-h-screen relative" style={{ fontFamily: "'SF Pro Text', system-ui, -apple-system, sans-serif" }}>
      <Background />

      <main className="relative z-10 max-w-[1800px] mx-auto px-4 sm:px-6 py-6 lg:py-3">
        {/* Encabezado + métricas */}
        <div className="flex flex-col xl:flex-row xl:items-end gap-3 mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 text-xs font-medium mb-2" style={{ color: "rgba(255,255,255,0.4)" }}>
              <span className="w-1.5 h-1.5 rounded-full bg-[#E5690F]" />
              VibeCoding · zaerohell
              {lastUpdate && <span className="hidden sm:inline">· datos al {lastUpdate}</span>}
              <button type="button" className="ml-auto px-3 py-1 rounded-lg text-xs hover:bg-white/10"
                style={{ border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.55)" }}
                onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; }}>
                Salir
              </button>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-none">
              Build in{" "}
              <span style={{ background: "linear-gradient(135deg, #E5690F, #ff9f0a)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
                Public
              </span>
            </h1>
            <p className="text-sm mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>
              Dashboard de desarrollo · Playa del Carmen, México
            </p>
          </div>

          <div className="flex flex-wrap rounded-2xl divide-x divide-white/10" style={glass}>
            <Stat label="Proyectos" value={projects.length} />
            <Stat label="En producción" value={totals.live} />
            <Stat label="Tareas"      value={totals.total} />
            <Stat label="En progreso" value={totals.in_progress} color="#0a84ff" />
            <Stat label="Pendientes"  value={totals.open + totals.blocked} color="#ff9f0a" />
            <Stat label="Completadas" value={totals.done} color="#30d158" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
          {/* Lista */}
          <section className="min-w-0 rounded-3xl p-3 sm:p-4 lg:p-3" style={glass}>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-3 lg:mb-2">
              <div className="flex gap-1 p-1 rounded-xl overflow-x-auto dash-scroll" style={{ background: "rgba(0,0,0,0.25)" }}>
                {tabs.map(([k, label]) => (
                  <button key={k} type="button" onClick={() => setCategory(k)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors"
                    style={{
                      background: category === k ? "rgba(255,255,255,0.14)" : "transparent",
                      color: category === k ? "#fff" : "rgba(255,255,255,0.5)",
                    }}>
                    {label} <span className="opacity-50 tabular-nums">{counts[k] ?? 0}</span>
                  </button>
                ))}
              </div>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)}
                placeholder="Buscar proyecto o tecnología…" aria-label="Buscar proyecto"
                className="sm:ml-auto sm:w-60 px-3 py-2 rounded-xl text-sm text-white placeholder:text-white/30 outline-none focus:ring-2 focus:ring-white/20"
                style={{ background: "rgba(0,0,0,0.25)", border: "1px solid rgba(255,255,255,0.08)" }} />
            </div>

            {visible.length === 0 ? (
              <p className="py-16 text-center text-sm" style={{ color: "rgba(255,255,255,0.35)" }}>
                Ningún proyecto coincide con la búsqueda.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2">
                {visible.map(p => (
                  <ProjectTile key={p.id} project={p} selected={p.id === selected?.id} onSelect={() => select(p.id)} />
                ))}
              </div>
            )}
          </section>

          {/* Detalle (escritorio) */}
          {selected && (
            <aside className="hidden lg:flex flex-col sticky top-6 rounded-3xl overflow-hidden max-h-[min(760px,calc(100vh-3rem))]" style={glass}>
              <ProjectDetail project={selected} />
            </aside>
          )}
        </div>

        <p className="mt-2 text-[11px]" style={{ color: "rgba(255,255,255,0.25)" }}>
          Datos de ClickUp · se actualizan al cambiar una tarea o cada hora
        </p>
      </main>

      {/* Detalle (móvil): hoja inferior */}
      {sheetOpen && selected && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label={selected.name}>
          <div className="absolute inset-0 bg-black/60" onClick={() => setSheetOpen(false)} />
          <div className="relative w-full h-[85vh] flex flex-col rounded-t-3xl overflow-hidden dash-sheet"
            style={{ ...glass, background: "rgba(14,12,30,0.92)" }}>
            <ProjectDetail project={selected} onClose={() => setSheetOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
