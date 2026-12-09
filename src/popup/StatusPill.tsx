// Pastille de statut = interrupteur pause / reprise (composant Figma « Statut »).
// Rond à droite = surveillance active, à gauche = pause. Style : .status dans ui.css.
// En pause par défaut à l'installation : l'utilisateur choisit ses tiers puis passe en online.

interface Props {
  enabled: boolean; // surveillance active ?
  connected: boolean; // WebSocket connecté ?
  onToggle: () => void;
}

export default function StatusPill({ enabled, connected, onToggle }: Props) {
  const text = enabled && connected ? "online" : "offline";
  const cls = !enabled
    ? "status off paused"
    : connected
      ? "status ok"
      : "status off";

  return (
    <button
      className={cls}
      type="button"
      role="switch"
      aria-checked={enabled}
      title={enabled ? "Pause monitoring" : "Start monitoring"}
      onClick={onToggle}>
      <span className="status-label">
        <span>{text}</span>
        {/* Mot invisible qui réserve la largeur de « offline » (le plus long) : la pastille ne change pas de taille */}
        <span className="sizer" aria-hidden="true">
          offline
        </span>
      </span>
      <span className="knob"></span>
    </button>
  );
}
