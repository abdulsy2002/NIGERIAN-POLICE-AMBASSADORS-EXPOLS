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

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const token = await resolveAdminToken();
  if (!token) {
    return new Response('Unauthorized', { status: 401 });
  }

  const { id } = await params;
  const response = await fetch(`${getNestApiBase()}/documents/${encodeURIComponent(id)}/pdf`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });

  if (!response.ok) {
    return new Response(await response.text(), { status: response.status });
  }

  const pdfBytes = await response.arrayBuffer();
  return new Response(pdfBytes, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${encodeURIComponent(id)}.pdf"`,
    },
  });
}
