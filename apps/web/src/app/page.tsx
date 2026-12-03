import { Code2, Compass, GitPullRequest, Layers, Sparkles } from 'lucide-react';
import { Suspense } from 'react';
import { AuthPanel } from '@/components/AuthPanel';

const HIGHLIGHTS = [
  {
    icon: Code2,
    title: 'Repository Explorer',
    description:
      'Inspect repository metadata, language breakdown, contributors, and full directory trees without cloning locally.',
  },
  {
    icon: Sparkles,
    title: 'RAG Codebase Q&A (Phase 2)',
    description:
      'Ask natural-language architectural questions backed by Gemini embeddings and pgvector semantic search.',
  },
  {
    icon: Compass,
    title: 'Beginner Issue Discovery (Phase 3)',
    description:
      'Surface approachable issues with AI-generated investigation notes and implementation checklists.',
  },
  {
    icon: GitPullRequest,
    title: 'Contribution & PR Tracking (Phase 4)',
    description:
      'Monitor assigned issues, open pull requests, review feedback, and merged work in one place.',
  },
];

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-[#090d16]">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[480px] bg-gradient-to-b from-indigo-500/10 via-transparent to-transparent" />

      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-300">
              <Layers className="h-3.5 w-3.5" />
              Phase 1 Foundation · GitHub Integration &amp; Codebase Explorer
            </div>

            <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Contribute to unfamiliar open-source codebases with{' '}
              <span className="bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">
                clarity
              </span>
              .
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-400">
              IssuePilot connects to your GitHub repositories, maps out project structure and key
              entry points, and lays the foundation for AI-powered codebase Q&amp;A, issue
              breakdowns, and contribution tracking.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4"
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                      <Icon className="h-4 w-4 text-indigo-400" />
                      {item.title}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <Suspense
              fallback={
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-400">
                  Loading authentication options...
                </div>
              }
            >
              <AuthPanel />
            </Suspense>
          </div>
        </div>
      </div>
    </main>
  );
}
