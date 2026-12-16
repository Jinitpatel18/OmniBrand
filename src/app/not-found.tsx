import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center px-4 space-y-4">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-white">404 — Page Not Found</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md">
        The requested workspace route could not be found.
      </p>
      <Link
        href="/"
        className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
      >
        Return to Dashboard
      </Link>
    </div>
  );
}
