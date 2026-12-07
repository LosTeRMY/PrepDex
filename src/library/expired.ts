// Replays disparus de Showdown (« Not Found », réponse 404) : notés à l'ajout pour ne plus être comptés
// comme manquants (From tournaments, What's new) ni retéléchargés. Une erreur réseau ou un délai dépassé
// n'est pas noté : le replay existe peut-être encore, il sera retenté au prochain ajout.
// Liste d'identifiants de replay (« smogtours-gen4ou-123 ») dans chrome.storage.local.

export const EXPIRED_KEY = "expiredReplays";

export async function expiredReplays(): Promise<Set<string>> {
  const got = await chrome.storage.local.get(EXPIRED_KEY);
  return new Set((got[EXPIRED_KEY] as string[] | undefined) ?? []);
}

export async function addExpired(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const set = await expiredReplays();
  for (const id of ids) set.add(id);
  await chrome.storage.local.set({ [EXPIRED_KEY]: [...set] });
}
