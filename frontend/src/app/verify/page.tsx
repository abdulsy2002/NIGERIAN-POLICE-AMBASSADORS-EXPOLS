export default async function Verify({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const d = await fetch(`${process.env.NEST_API_URL}/documents/verify/${code}`).then(r => r.ok ? r.json() : null);
  return (
    <div className="p-10 max-w-lg mx-auto font-mono">
      <h1 className="text-2xl font-bold mb-4">DOCUMENT VERIFICATION</h1>
      {d ? (
        <table className="w-full">
          {Object.entries(d).map(([k, v]) => <tr key={k}><td className="py-1 pr-4 text-gray-500">{k}</td><td className="py-1">{String(v)}</td></tr>)}
        </table>
      ) : <p className="text-red-600">Document not found or invalid code.</p>}
    </div>
  );
}