// lib/dataLoader.ts
import fs from 'fs';
import path from 'path';
import { Module } from '@/types/module';

const dataDirectory = path.join(process.cwd(), 'data');

export function loadModuleData(): Module[] {
  const filePath = path.join(dataDirectory, "modules.json");
  const fileContents = fs.readFileSync(filePath, 'utf8');
  const data: Module[] = JSON.parse(fileContents);
  return data
}
