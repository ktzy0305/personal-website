import { experience } from '@/lib/portfolio/content';
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json(experience);
}
