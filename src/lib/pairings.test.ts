import { describe, expect, it } from "vitest";
import { pairingsOf, parsePairing, parsePosts } from "./pairings";

const link = (n: number, label = `https://replay.pokemonshowdown.com/smogtours-gen4ou-${n}`) =>
  `<a href="https://replay.pokemonshowdown.com/smogtours-gen4ou-${n}?p2" class="link">${label}</a>`;
const post = (author: string, body: string) =>
  `<article class="message js-post" data-author="x"><a class="username "><span class="username--style1">${author}</span></a>
   <div class="bbWrapper">${body}</div><div class="js-selectToQuoteEnd"></div></article>`;
const read = (...posts: string[]) => pairingsOf(parsePosts(posts.join("")));
const short = (...posts: string[]) =>
  read(...posts).map((p) => `${p.replayId.split("-")[2]} ${p.a}/${p.b}`);

describe("parsePairing", () => {
  it.each([
    ["DPP OU: Emeral vs. Janik", "Emeral", "Janik"],
    ["DPP OU Bo3: Emeral vs Dababy2", "Emeral", "Dababy2"],
    ["DazzlingCream  vs  Emeral", "DazzlingCream", "Emeral"],
    ["[LL] Emeral vs. [PE] Spl4sh", "Emeral", "Spl4sh"],
    ["Emeral [LL] vs. Spl4sh [PE]", "Emeral", "Spl4sh"],
    ["DPP Tizio Potente Ao vs Emeral", "Tizio Potente Ao", "Emeral"],
    ["Dridri457 1 vs 2 Emeral", "Dridri457", "Emeral"],
    ["Emeral vs Janik 2-1", "Emeral", "Janik"],
    ["Emeral v Janik", "Emeral", "Janik"],
    ["Emeral vs Janik Replay", "Emeral", "Janik"],
    ["Emeral vs Janik won", "Emeral", "Janik"],
  ])("%s", (text, a, b) => expect(parsePairing(text)).toEqual({ a, b }));

  it.each([
    "won in 2 vs Janik",
    "lost vs Janik",
    "ggs",
    "a very long sentence about something vs Janik",
    "Emeral vs",
  ])("pas un pairing : %s", (text) => expect(parsePairing(text)).toBeNull());
});

describe("pairings d'un thread", () => {
  it("le pairing est le texte du lien", () => {
    expect(short(post("Host", `${link(1, "Emeral vs. Janik")}<br>${link(2, "BKC vs. SFG")}`))).toEqual([
      "1 Emeral/Janik",
      "2 BKC/SFG",
    ]);
  });
  it("le lien vient avant ou après le pairing sur la même ligne", () => {
    expect(
      short(post("Host", `DPP: Emeral vs Janik: ${link(1, "G1")} ${link(2, "G2")} | ${link(3, "G3")}`)),
    ).toEqual(["1 Emeral/Janik", "2 Emeral/Janik", "3 Emeral/Janik"]);
  });
  it("les liens sont sous le pairing, jusqu'à la ligne de texte suivante", () => {
    expect(
      short(post("Host", `Emeral vs Janik<br>${link(1)}<br>${link(2)}<br>Week 2<br>${link(3)}`)),
    ).toEqual(["1 Emeral/Janik", "2 Emeral/Janik"]);
  });
  it("replay posté par un joueur : le pairing de l'auteur, s'il n'en a qu'un", () => {
    const op = post("Host", "Emeral vs Janik<br>BKC vs SFG<br>BKC vs Zokuru");
    expect(read(op, post("Janik", `won in 2 ggs<br>${link(1)}`))).toEqual([
      { replayId: "smogtours-gen4ou-1", a: "Emeral", b: "Janik", fromAuthor: true },
    ]);
    expect(read(op, post("BKC", link(1)))).toEqual([]);
    expect(read(op, post("Spectator", link(1)))).toEqual([]);
  });
  it("ignore les citations", () => {
    const op = post("Host", "Emeral vs Janik");
    expect(read(op, post("Janik", `<blockquote>${link(1)}</blockquote>nice`))).toEqual([]);
  });
});
