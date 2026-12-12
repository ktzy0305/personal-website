/**
 * Single source of truth for portfolio content.
 *
 * Both the rendered pages and the WebMCP tools read from these JSON files, so
 * editing data/*.json updates both. Static imports keep this usable on the
 * server and in the browser.
 *
 * Pages and routes import the named exports (`profile`, `experience`,
 * `projects`). The query and llms.txt layers default to `portfolioContent`
 * but accept a `content` override so tests can inject fixtures.
 */
import experienceJson from "../../../data/experience.json";
import projectsJson from "../../../data/projects.json";
import profileJson from "../../../data/profile.json";
import type { Profile } from "@/types/profile";
import type { Project } from "@/types/project";
import type { WorkExperience } from "@/types/workexperience";

export type PortfolioContent = {
  profile: Profile;
  experience: WorkExperience[];
  projects: Project[];
};

export const profile = profileJson as Profile;
export const experience = experienceJson as WorkExperience[];
export const projects = projectsJson as Project[];

export const portfolioContent: PortfolioContent = { profile, experience, projects };
