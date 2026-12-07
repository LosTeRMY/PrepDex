// Équipe d'un match en mini-icônes : le ou les leads d'abord, puis le reste de l'équipe ;
// membres non révélés (gen 1-4) en « ? » jusqu'à la taille de l'équipe.

import PokeIcon from "./PokeIcon";

export default function TeamIcons({
  species,
  leads = [],
  missing,
}: {
  species: string[];
  leads?: string[];
  missing: number;
}) {
  const first = leads.filter((sp) => species.includes(sp));
  const rest = species.filter((sp) => !first.includes(sp));
  return (
    <span className="team-icons">
      {first.map((sp) => (
        <PokeIcon species={sp} title={`${sp} (lead)`} key={sp} />
      ))}
      {rest.map((sp) => (
        <PokeIcon species={sp} key={sp} />
      ))}
      {Array.from({ length: missing }, (_, i) => (
        <PokeIcon species="" title="Not revealed" key={`?${i}`} />
      ))}
    </span>
  );
}
