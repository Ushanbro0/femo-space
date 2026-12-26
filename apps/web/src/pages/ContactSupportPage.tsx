import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MessageSquare } from 'lucide-react';
import { ContactSupportForm } from '../components/ContactSupportForm';

export const ContactSupportPage: React.FC = () => (
  <main className="min-h-screen bg-slate-950 px-3 py-6 text-white sm:px-6 sm:py-10">
    <div className="mx-auto w-full max-w-3xl">
      <Link to="/" className="mb-6 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10">
        <ArrowLeft size={16} /> Back
      </Link>
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
        <header className="border-b border-white/10 bg-gradient-to-r from-blue-600/20 to-indigo-600/10 p-5 sm:p-7">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300"><MessageSquare size={24} /></div>
          <h1 className="text-2xl font-bold sm:text-3xl">Message Support</h1>
          <p className="mt-2 text-sm leading-6 text-slate-300">Send your request directly to the FemoSpace Team. We aim to review support requests within 5 working days.</p>
        </header>
        <div className="p-4 sm:p-7">
          <ContactSupportForm standalone />
        </div>
      </section>
    </div>
  </main>
);
};
