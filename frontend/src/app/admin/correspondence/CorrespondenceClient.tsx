'use client';
import { useEffect, useState } from 'react';

const api = (p: string, init?: RequestInit) => fetch(`/api${p}`, { credentials: 'include', ...init }).then(r => r.json());

export default function CorrespondenceClient({ adminRole }: { adminRole: string }) {
    const [docs, setDocs] = useState<any[]>([]);
    const [offices, setOffices] = useState<any[]>([]);
    const [form, setForm] = useState({ type: 'LETTER', issuingOfficeId: '', recipient: '', subject: '', content: '', fromName: '' });

    const load = async () => {
        const [d, o] = await Promise.all([api('/admin/correspondence'), api('/admin/board-management/offices')]);
        setDocs(Array.isArray(d) ? d : []); setOffices(Array.isArray(o) ? o : []);
    };
    useEffect(() => { load(); }, []);

    const create = async (e: React.FormEvent) => {
        e.preventDefault();
        const res = await api('/admin/correspondence', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(form) });
        if (res?.id) { alert('Document created: ' + res.referenceNumber); load(); } else alert('Failed: ' + JSON.stringify(res));
    };
    const act = async (id: string, action: string) => { await api(`/admin/correspondence/${id}/${action}`, { method: 'POST' }); load(); };

    return (
        <div className="p-8 max-w-5xl mx-auto">
            <h1 className="text-3xl font-bold mb-6">Official Correspondence</h1>
            <form onSubmit={create} className="bg-white p-6 rounded shadow mb-8 grid gap-3">
                <div className="flex gap-4">
                    <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} className="border p-2 rounded">
                        <option value="LETTER">Official Letter</option><option value="MEMO">Office Memorandum</option>
                    </select>
                    <select required value={form.issuingOfficeId} onChange={e => setForm({ ...form, issuingOfficeId: e.target.value })} className="border p-2 rounded flex-1">
                        <option value="">Issuing Office</option>
                        {offices.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                </div>
                <input placeholder="Recipient" value={form.recipient} onChange={e => setForm({ ...form, recipient: e.target.value })} className="border p-2 rounded" />
                <input required placeholder="Subject" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} className="border p-2 rounded" />
                <textarea required placeholder="Body of the document..." value={form.content} onChange={e => setForm({ ...form, content: e.target.value })} className="border p-2 rounded h-40" />
                <input required placeholder="Signatory name" value={form.fromName} onChange={e => setForm({ ...form, fromName: e.target.value })} className="border p-2 rounded" />
                <button className="bg-blue-600 text-white p-2 rounded">Create Document</button>
            </form>

            <div className="bg-white p-6 rounded shadow">
                <h2 className="text-xl font-semibold mb-4">Issued Documents</h2>
                <table className="w-full text-left text-sm">
                    <thead><tr className="border-b"><th className="p-2">Ref</th><th>Type</th><th>Office</th><th>Status</th><th>Actions</th></tr></thead>
                    <tbody>{docs.map(d => (
                        <tr key={d.id} className="border-b">
                            <td className="p-2">{d.referenceNumber}</td><td>{d.type}</td><td>{d.issuingOffice?.name}</td>
                            <td><span className={`px-2 py-1 rounded text-xs ${d.status === 'ISSUED' ? 'bg-green-100' : d.status === 'DRAFT' ? 'bg-gray-100' : 'bg-yellow-100'}`}>{d.status}</span></td>
                            <td className="space-x-2">
                                <button onClick={() => act(d.id, 'issue')} className="text-green-700">Issue</button>
                                <a href={`/api/documents/${d.id}/pdf`} target="_blank" className="text-blue-700">PDF</a>
                                <button onClick={() => act(d.id, 'revoke')} className="text-red-700">Revoke</button>
                            </td>
                        </tr>))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}