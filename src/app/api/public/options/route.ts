import { NextResponse } from 'next/server';
import { getPublicFormOptions } from '@/lib/services/public-tickets';

export async function GET() {
  const options = getPublicFormOptions();
  return NextResponse.json(options, {
    headers: {
      'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
    },
  });
}

