import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="card card-pad mx-auto mt-10 max-w-md text-center">
      <div className="h-eyebrow">404</div>
      <h1 className="mt-1 text-lg font-semibold text-white">Page not found</h1>
      <Link href="/" className="btn btn-primary mt-4">Back to Executive Intelligence</Link>
    </div>
  );
}
