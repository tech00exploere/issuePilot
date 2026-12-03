'use client';

import type { RepoLanguageStat } from '@issuepilot/shared';
import { getLanguageColor } from '@/lib/file-tree';

interface LanguageBarProps {
  stats: RepoLanguageStat[];
}

export function LanguageBar({ stats }: LanguageBarProps) {
  if (stats.length === 0) {
    return (
      <p className="text-xs text-slate-500">No language breakdown available for this repository.</p>
    );
  }

  const topStats = stats.slice(0, 6);
  const otherPercentage = stats
    .slice(6)
    .reduce((sum, item) => sum + item.percentage, 0);

  return (
    <div className="space-y-2.5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
        {topStats.map((stat) => (
          <div
            key={stat.language}
            style={{
              width: `${Math.max(stat.percentage, 1)}%`,
              backgroundColor: getLanguageColor(stat.language),
            }}
            title={`${stat.language}: ${stat.percentage}%`}
          />
        ))}
        {otherPercentage > 0 && (
          <div
            style={{
              width: `${otherPercentage}%`,
              backgroundColor: '#475569',
            }}
            title={`Other: ${otherPercentage.toFixed(1)}%`}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {topStats.map((stat) => (
          <div key={stat.language} className="flex items-center gap-1.5 text-slate-300">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: getLanguageColor(stat.language) }}
            />
            <span className="font-medium text-slate-200">{stat.language}</span>
            <span className="text-slate-400">{stat.percentage}%</span>
          </div>
        ))}
        {otherPercentage > 0 && (
          <div className="flex items-center gap-1.5 text-slate-400">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-600" />
            <span>Other</span>
            <span>{otherPercentage.toFixed(1)}%</span>
          </div>
        )}
      </div>
    </div>
  );
}
