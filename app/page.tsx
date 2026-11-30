import { PROJECTS } from "@/lib/projects";
import { fetchAllProjects, CLICKUP_REVALIDATE } from "@/lib/clickup";
import DashboardClient from "./DashboardClient";

// ISR: la página se sirve desde caché y se regenera como máximo una vez por
// hora (o antes, cuando el webhook de ClickUp llama a revalidatePath("/")).
// Debe coincidir con CLICKUP_REVALIDATE: Next usa el menor de los dos.
export const revalidate = 3600;

export default async function HomePage() {
  const allData  = await fetchAllProjects(PROJECTS.map(p => p.listId));
  const projects = PROJECTS.map(({ listId, repo, ...p }, i) => ({
    ...p,
    tasks: (allData[i]?.tasks ?? []).map(t => ({
      id:       t.id,
      name:     t.name,
      status:   t.status,
      priority: t.priority,
      dueDate:  t.dueDate,
    })),
  }));

  return <DashboardClient projects={projects as any} generatedAt={Date.now()} />;
}
