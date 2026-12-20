import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function VerifyDocumentPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const nestApi = (process.env.NEST_API_URL || process.env.NEXT_PUBLIC_NEST_API_URL || 'http://localhost:5100')
    .trim()
    .replace(/\/+$/, '');

  let d: Record<string, unknown> | null = null;
  if (code) {
    try {
      const r = await fetch(`${nestApi}/documents/verify/${encodeURIComponent(code)}`, { cache: 'no-store' });
      d = r.ok ? await r.json() : null;
    } catch {
      d = null;
    }
  }

  return (
    <div className="p-10 max-w-lg mx-auto font-mono">
      <h1 className="text-2xl font-bold mb-4">DOCUMENT VERIFICATION</h1>
      {d ? (
        <table className="w-full">
          <tbody>
            {Object.entries(d).map(([k, v]) => (
              <tr key={k}>
                <td className="py-1 pr-4 text-gray-500">{k}</td>
                <td className="py-1">{String(v)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-red-600">Document not found or invalid code.</p>
      )}
      <div className="mt-6">
        <Link href="/" className="text-blue-600 underline">
          Return Home
        </Link>
      </div>
    </div>
  );
}
