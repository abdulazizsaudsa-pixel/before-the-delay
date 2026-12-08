import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="card card-pad mx-auto mt-10 max-w-md text-center">
      <div className="text-[12px] text-slate-500">404</div>
      <h1 className="mt-1 text-lg font-semibold text-slate-900">Page not found · الصفحة غير موجودة</h1>
      <Link href="/" className="btn btn-primary mt-4">Executive Overview</Link>
    </div>
  );
}
