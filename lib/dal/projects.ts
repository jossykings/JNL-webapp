import { prisma } from "../prisma";

export type PublishedProject = {
  id: string;
  title: string;
  summary: string;
  image: string;
};

export async function getPublishedProjects(): Promise<PublishedProject[]> {
  const projects = await prisma.project.findMany({
    where: { status: "published" },
    orderBy: { createdAt: "desc" },
  });
  return projects.map((project) => ({
    id: project.id,
    title: project.title,
    summary: project.summary,
    image: project.image,
  }));
}