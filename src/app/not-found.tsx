import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="mx-auto my-24 max-w-md rounded-2xl border bg-surface p-8 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-2 text-sm text-muted-foreground">That page does not exist or you may not have access to it.</p>
      <Link href="/dashboard" className="mt-5 inline-block rounded-lg bg-primary-deep px-4 py-2 text-sm font-medium text-white">Go to dashboard</Link>
    </main>
  );
}
