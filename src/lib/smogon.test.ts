import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchThreadReplays,
  formatOfReplayId,
  parseThreadPage,
  threadUrlFromInput,
} from "./smogon";

const URL_ =
  "https://www.smogon.com/forums/threads/dpp-ou-last-chance-finals.3792004/";

describe("threadUrlFromInput", () => {
  it("garde le topic, sans page ni message", () => {
    expect(threadUrlFromInput(`${URL_}page-3#post-123`)).toBe(URL_);
    expect(
      threadUrlFromInput(
        "smogon.com/forums/threads/dpp-ou-last-chance-finals.3792004",
      ),
    ).toBe(URL_);
  });
  it("refuse ce qui n'est pas un topic Smogon", () => {
    expect(
      threadUrlFromInput("https://www.smogon.com/forums/forums/dpp/"),
    ).toBeNull();
    expect(
      threadUrlFromInput("https://replay.pokemonshowdown.com/gen4ou-1"),
    ).toBeNull();
  });
});

describe("parseThreadPage", () => {
  const html = `
    <h1 class="p-title-value"><span class="label">Tournaments</span> DPP OU Last Chance Finals! (Won by Dridri457) &amp; co</h1>
    <nav><a href="/forums/threads/dpp-ou-last-chance-finals.3792004/page-2">2</a>
    <a href="/forums/threads/dpp-ou-last-chance-finals.3792004/page-4">4</a>
    <a href="/forums/threads/other.1/page-9">9</a></nav>
    <a href="https://replay.pokemonshowdown.com/smogtours-gen4ou-997301">https://replay.pokemonshowdown.com/smogtours-gen4ou-997301</a>
    replay.pokemonshowdown.com/smogtours-gen4uu-12?p2
    <a href="https://pokepast.es/abc">team</a>
    https://replay.pokemonshowdown.com/gen4ou-2000000001-abcpw`;

  it("lit le titre, la dernière page et les replays", () => {
    expect(parseThreadPage(html, URL_)).toEqual({
      title: "DPP OU Last Chance Finals! (Won by Dridri457) & co",
      lastPage: 4,
      replayIds: [
        "smogtours-gen4ou-997301",
        "smogtours-gen4uu-12",
        "gen4ou-2000000001-abcpw",
      ],
    });
  });
  it("une seule page sans barre de pages", () => {
    expect(parseThreadPage("<p>rien</p>", URL_)).toEqual({
      title: "",
      lastPage: 1,
      replayIds: [],
    });
  });
});

it("formatOfReplayId", () => {
  expect(formatOfReplayId("smogtours-gen4ou-997301")).toBe("gen4ou");
  expect(formatOfReplayId("gen4ou-2000000001-abcpw")).toBe("gen4ou");
});

it("reconnaît le format sur tous les serveurs, ignore les liens d'exemple", () => {
  expect(formatOfReplayId("dragonheaven-gen4ou-123")).toBe("gen4ou");
  expect(formatOfReplayId("smogtours-gen4ou-xxxxxx")).toBe("");
  expect(
    parseThreadPage(
      "replay.pokemonshowdown.com/smogtours-gen4ou-xxxxxx replay.pokemonshowdown.com/smogtours-gen4ou-5",
      URL_,
    ).replayIds,
  ).toEqual(["smogtours-gen4ou-5"]);
});

describe("fetchThreadReplays", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("pairing en page 1, replay posté par le joueur en page 2", async () => {
    const post = (author: string, body: string) =>
      `<article class="message js-post"><a class="username">${author}</a><div class="bbWrapper">${body}</div>`;
    vi.stubGlobal("fetch", async (url: string) => ({
      ok: true,
      url: URL_,
      text: async () =>
        url.includes("page-2")
          ? post(
              "Janik",
              '<a href="https://replay.pokemonshowdown.com/smogtours-gen4ou-7">win</a>',
            )
          : '<a href="/forums/threads/dpp-ou-last-chance-finals.3792004/page-2">2</a>' +
            post("Host", "Emeral vs Janik"),
    }));
    expect((await fetchThreadReplays(URL_)).pairings).toEqual([
      {
        replayId: "smogtours-gen4ou-7",
        a: "Emeral",
        b: "Janik",
        fromAuthor: true,
      },
    ]);
  });
  it("lien sans nom redirigé : lit toutes les pages sous l'adresse finale", async () => {
    const page = (n: number) =>
      `<a href="/forums/threads/dpp-ou-last-chance-finals.3792004/page-2">2</a>
       https://replay.pokemonshowdown.com/smogtours-gen4ou-${n}`;
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      url: url.includes("page-") ? url : URL_,
      text: async () => page(url.includes("page-2") ? 2 : 1),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await fetchThreadReplays(
      "https://www.smogon.com/forums/threads/3792004/",
    );
    expect(r.pages).toBe(2);
    expect(r.replayIds).toEqual(["smogtours-gen4ou-1", "smogtours-gen4ou-2"]);
    expect(r.pairings).toEqual([]);
    expect(fetchMock).toHaveBeenLastCalledWith(
      `${URL_}page-2`,
      expect.anything(),
    );
  });
});
