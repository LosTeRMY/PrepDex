// Filtres « All tiers » et « All events » (ce dernier affiché seulement si la vue contient des événements).
// Partagés par la liste des matchs et la page joueur ; sur la page joueur, un seul tier à la fois.

export interface TierEventProps {
  tiers: string[];
  tier: string;
  onTier: (t: string) => void;
  events: string[];
  event: string;
  onEvent: (e: string) => void;
  // Page joueur : nombre de matchs par tier ; le menu ne montre alors que ses tiers, avec leur nombre
  tierCounts?: Record<string, number> | null;
}

export default function TierEventFilters(p: TierEventProps) {
  const counts = p.tierCounts;
  const tiers = counts
    ? p.tiers.filter((t) => counts[t] || t === p.tier)
    : p.tiers;
  const total = counts ? Object.values(counts).reduce((a, b) => a + b, 0) : 0;
  const label = (t: string) => (counts ? `${t} (${counts[t] ?? 0})` : t);
  return (
    <>
      <label className="filter">
        <span>Tier</span>
        <select value={p.tier} onChange={(e) => p.onTier(e.target.value)}>
          {/* Page joueur : pas de « All tiers » (sauf si aucun tier n'est connu) */}
          {(!counts || !p.tier) && (
            <option value="">All tiers{counts ? ` (${total})` : ""}</option>
          )}
          {tiers.map((t) => (
            <option value={t} key={t}>
              {label(t)}
            </option>
          ))}
        </select>
      </label>
      {p.events.length > 0 && (
        <label className="filter">
          <span>Event</span>
          <select value={p.event} onChange={(e) => p.onEvent(e.target.value)}>
            <option value="">All events</option>
            {p.events.map((ev) => (
              <option value={ev} key={ev}>
                {ev}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
