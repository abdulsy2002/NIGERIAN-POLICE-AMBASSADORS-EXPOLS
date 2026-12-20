import Link from 'next/link';

export default function VerifyIndexPage() {
  return (
    <div className="p-10 max-w-lg mx-auto font-mono">
      <h1 className="text-2xl font-bold mb-4">DOCUMENT VERIFICATION</h1>
      <p className="text-gray-600 mb-4">
        Scan the QR code on an issued EX-POLS document or open its verification link with a valid code.
      </p>
      <Link href="/" className="text-blue-600 underline">
        Return Home
      </Link>
    </div>
  );
}
