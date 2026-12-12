import React from 'react';
import { Database, ShieldAlert } from 'lucide-react';

export const UnavailableData: React.FC<{ title: string; detail?: string }> = ({ title, detail }) => (
  <div className="mx-auto max-w-3xl space-y-5 py-10">
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-300"><Database size={26}/></div>
    <div><h2 className="text-2xl font-black text-white">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-400">{detail || 'This section has no verified production API connected yet. Demo records, simulated metrics and pretend actions have been removed.'}</p></div>
    <div className="flex items-start gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-200"><ShieldAlert size={18} className="mt-0.5 shrink-0"/>No fake data is shown here. This section will display records only after its protected backend endpoint is implemented and verified.</div>
  </div>
);
