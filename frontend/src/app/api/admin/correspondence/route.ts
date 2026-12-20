export async function GET(req: Request) {
    const r = await fetch(`${process.env.NEST_API_URL}/documents`, { headers: { cookie: req.headers.get('cookie') || '' }, credentials: 'include' });
    return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
}
export async function POST(req: Request) {
    const body = await req.json();
    const r = await fetch(`${process.env.NEST_API_URL}/documents`, {
        method: 'POST', headers: { 'content-type': 'application/json', cookie: req.headers.get('cookie') || '' },
        body: JSON.stringify(body), credentials: 'include',
    });
    return new Response(await r.text(), { status: r.status, headers: { 'content-type': 'application/json' } });
}