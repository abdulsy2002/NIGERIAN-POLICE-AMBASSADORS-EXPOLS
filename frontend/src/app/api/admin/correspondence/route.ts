import { cookies } from 'next/headers';

function getNestApiBase(): string {
  return (process.env.NEST_API_URL || process.env.NEXT_PUBLIC_NEST_API_URL || 'http://localhost:5100')
    .trim()
    .replace(/\/+$/, '');
}

async function resolveAdminToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get('admin_session')?.value || cookieStore.get('user_session')?.value;
}

export async function GET() {
  const token = await resolveAdminToken();
  if (!token) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const r = await fetch(`${getNestApiBase()}/documents`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
}

export async function POST(req: Request) {
  const token = await resolveAdminToken();
  if (!token) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const r = await fetch(`${getNestApiBase()}/documents`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
}
