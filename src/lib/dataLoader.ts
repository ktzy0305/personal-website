// lib/dataLoader.ts
import fs from 'fs';
import path from 'path';
import { Project } from '@/types/project';
import { WorkExperience } from '@/types/workexperience';
import { Module } from '@/types/module';
import { portfolioContent } from '@/lib/portfolio/content';

const dataDirectory = path.join(process.cwd(), 'data');

export function loadExperienceData(): WorkExperience[] {
  return portfolioContent.experience;
}

export function loadProjectsData(): Project[] {
  return portfolioContent.projects;
}

export function loadModuleData(): Module[] {
  const filePath = path.join(dataDirectory, "modules.json");
  const fileContents = fs.readFileSync(filePath, 'utf8');
  const data: Module[] = JSON.parse(fileContents);
  return data
}
