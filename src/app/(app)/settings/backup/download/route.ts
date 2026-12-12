import { getBackup } from '@/lib/dal/settings';

/** Admins only (getBackup checks). The whole of the books and the app's settings, as one JSON file. */
export async function GET() {
  const { filename, body } = await getBackup();
  return new Response(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
