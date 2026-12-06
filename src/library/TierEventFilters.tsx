// Filtres « All tiers » et « All events » (ce dernier affiché seulement si la vue contient des événements).
// Partagés par la liste des matchs et l'écran Scouting : mêmes valeurs dans les deux.

export interface TierEventProps {
  tiers: string[];
  tier: string;
  onTier: (t: string) => void;
  events: string[];
  event: string;
  onEvent: (e: string) => void;
}

export default function TierEventFilters(p: TierEventProps) {
  return (
    <>
      <label className="filter">
        <span>Tier</span>
        <select value={p.tier} onChange={(e) => p.onTier(e.target.value)}>
          <option value="">All tiers</option>
          {p.tiers.map((t) => (
            <option value={t} key={t}>
              {t}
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
