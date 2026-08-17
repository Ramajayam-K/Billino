export default function Loading() {
  return <div className="min-h-[calc(100vh-3.5rem)] bg-slate-50 p-5 dark:bg-[#071521]"><div className="mx-auto max-w-[1450px] animate-pulse space-y-4"><div className="h-7 w-40 rounded bg-slate-200 dark:bg-slate-800"/><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({length:4}).map((_,i)=><div key={i} className="h-24 rounded-xl bg-slate-200 dark:bg-slate-800"/>)}</div><div className="h-[420px] rounded-xl bg-slate-200 dark:bg-slate-800"/></div></div>;
}
