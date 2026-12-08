import React, { useState } from 'react';
import { Search } from 'lucide-react';

const GENRE_TILES = [
  { name: 'Pop', color: 'bg-[#dc148c]' },
  { name: 'Hip-Hop', color: 'bg-[#ba5d07]' },
  { name: 'Electronic', color: 'bg-[#006450]' },
  { name: 'Charts', color: 'bg-[#8400e7]' },
  { name: 'Rock', color: 'bg-[#e91429]' },
  { name: 'Lo-Fi & Chill', color: 'bg-[#1e3264]' },
  { name: 'R&B', color: 'bg-[#b02897]' },
  { name: 'Indie', color: 'bg-[#e8115b]' },
];

const SOURCE_TABS = ['All', 'Songs', 'Offline Vault', 'Audius', 'Charts', 'YouTube'] as const;

export const SearchView: React.FC = () => {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<(typeof SOURCE_TABS)[number]>('All');

  return (
    <div className="space-y-6">
      {/* Mobile search input (desktop uses TopBar global search pill too) */}
      <div className="lg:hidden relative">
        <Search className="w-5 h-5 text-black absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you want to listen to?"
          className="w-full pl-11 pr-4 py-3 rounded bg-white text-black text-sm font-medium placeholder:text-neutral-600 outline-none"
        />
      </div>

      {/* Spotify Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {SOURCE_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
              activeTab === tab
                ? 'bg-white text-black'
                : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {query.trim() ? (
        <div className="p-8 rounded-lg bg-[var(--bg-card)] text-center">
          <div className="text-base font-bold text-white">
            Results for &ldquo;{query}&rdquo; in {activeTab}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Live IndexedDB, Audius, iTunes Charts, and YouTube search results connect in Phases 3 &amp; 5.
          </p>
        </div>
      ) : (
        <section className="space-y-4">
          <h1 className="text-xl font-bold text-white">Browse all</h1>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {GENRE_TILES.map((tile) => (
              <button
                key={tile.name}
                type="button"
                onClick={() => setQuery(tile.name)}
                className={`relative h-32 p-4 rounded-lg ${tile.color} text-left overflow-hidden hover:brightness-110 transition-all`}
              >
                <span className="text-lg font-extrabold text-white">{tile.name}</span>
                <span className="absolute -right-3 -bottom-3 w-20 h-20 rounded-md bg-black/25 rotate-[25deg] shadow-xl" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
