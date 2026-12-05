// Avatar Showdown d'un joueur (lib/avatar.ts) : banque locale, ou Showdown pour un avatar personnalisé.
// Image introuvable (avatar personnalisé supprimé, hors ligne…) : avatar par défaut.

import { DEFAULT_AVATAR, avatarSrc } from "../lib/avatar";

export default function PlayerAvatar({ avatar }: { avatar: string | null }) {
  return (
    <img
      className="avatar"
      src={avatarSrc(avatar)}
      alt=""
      onError={(e) => {
        const img = e.currentTarget;
        if (!img.src.endsWith(DEFAULT_AVATAR)) img.src = DEFAULT_AVATAR;
      }}
    />
  );
}
