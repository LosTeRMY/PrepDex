import { describe, expect, it } from "vitest";
import {
  groupThreads,
  formatsOf,
  isCandidate,
  sourcesOf,
  parseForumPage,
  tournamentName,
  type ForumThread,
} from "./smogon-forums";

// Ligne de liste de sujets au format XenForo 2
const row = (o: {
  id: number;
  title: string;
  label?: string;
  start: number;
  last: number;
  replies: string;
  sticky?: boolean;
  unread?: boolean;
}) => `
<div class="structItem structItem--thread is-prefix420 js-inlineModContainer js-threadListItem-${o.id}" data-author="x">
  <div class="structItem-cell structItem-cell--main">
    ${o.sticky ? '<ul class="structItem-statuses"><li><i class="structItem-status structItem-status--sticky"></i></li></ul>' : ""}
    <div class="structItem-title">
      ${o.label ? `<a href="/forums/forums/old-gen-metagames-circuits.475/?prefix_id=420" class="labelLink" rel="nofollow"><span class="label label--blue" dir="auto">${o.label}</span></a>` : ""}
      <a href="/forums/threads/some-title.${o.id}/${o.unread ? "unread" : ""}" class="" data-tp-primary="on">${o.title}</a>
    </div>
    <div class="structItem-minor">
      <ul class="structItem-parts">
        <li><a class="username">someone</a></li>
        <li class="structItem-startDate"><a href="/forums/threads/some-title.${o.id}/"><time class="u-dt" data-timestamp="${o.start}">date</time></a></li>
      </ul>
      <span class="structItem-pageJump"><a href="/forums/threads/some-title.${o.id}/page-7">7</a></span>
    </div>
  </div>
  <div class="structItem-cell structItem-cell--meta">
    <dl class="pairs pairs--justified"><dt>Replies</dt><dd>${o.replies}</dd></dl>
    <dl class="pairs pairs--justified structItem-minor"><dt>Views</dt><dd>9K</dd></dl>
  </div>
  <div class="structItem-cell structItem-cell--latest">
    <a href="/forums/threads/some-title.${o.id}/latest"><time class="structItem-latestDate u-dt" data-time="${o.last}">date</time></a>
  </div>
</div>`;

describe("parseForumPage", () => {
  const html = `<nav><a href="/forums/forums/old-gen-metagames-circuits.475/page-9?prefix_id=420">9</a></nav>
    ${row({ id: 3782355, title: "DPP OU Winter Seasonal #8 - Round 16 (won by Emeral)", label: "DPP", start: 1747000000, last: 1748000000, replies: "1.2K", sticky: true })}
    ${row({ id: 3781977, title: "Tom &amp; Jerry&#039;s Cup", start: 1746000000, last: 1746500000, replies: "12", unread: true })}`;
  const page = parseForumPage(html);

  it("lit chaque topic", () => {
    expect(page.threads).toEqual([
      {
        id: 3782355,
        url: "https://www.smogon.com/forums/threads/some-title.3782355/",
        title: "DPP OU Winter Seasonal #8 - Round 16 (won by Emeral)",
        label: "DPP",
        startedAt: 1747000000000,
        lastPostAt: 1748000000000,
        replies: 1200,
        sticky: true,
      },
      {
        id: 3781977,
        url: "https://www.smogon.com/forums/threads/some-title.3781977/",
        title: "Tom & Jerry's Cup",
        label: "",
        startedAt: 1746000000000,
        lastPostAt: 1746500000000,
        replies: 12,
        sticky: false,
      },
    ]);
  });
  it("nombre de pages du forum (pas celles d'un topic)", () => {
    expect(page.lastPage).toBe(9);
  });
});

describe("tournamentName", () => {
  it.each([
    ["PTSL II - Semifinais", "PTSL II"],
    ["Alma Gêmea VII - Primeira Rodada", "Alma Gêmea VII"],
    ["Alma Gêmea VII - Quartas de Final", "Alma Gêmea VII"],
    ["Shodeni Farmers League III - Semifinales", "Shodeni Farmers League III"],
    ["Copa Latina II - Segunda Ronda", "Copa Latina II"],
    [
      "DPP OU Winter Seasonal #8 - Round 16 (GRANDS FINALS!!!!!!!!!!) (won by Emeral)",
      "DPP OU Winter Seasonal #8",
    ],
    [
      "DPP OU Global Championship 2026: Finals [Won by le LLiolae]",
      "DPP OU Global Championship 2026",
    ],
    ["DPP OU Last Chance Finals! (Won by Dridri457)", "DPP OU Last Chance"],
    [
      "DPP OU Last Chance - Round 1 (No Longer Accepting Subs)",
      "DPP OU Last Chance",
    ],
    ["DPPPL VI - Week 6", "DPPPL VI"],
    ["DPPPL VI - Replays and Usage Statistics", "DPPPL VI"],
    ["Smogon Premier League XVII - Finals [Won by Team Raiders]", "SPL XVII"],
    ["SPL XVII - Replays and Usage Stats", "SPL XVII"],
    ["RCoP 2026 - Replay Thread", "RCoP 2026"],
    ["The Retro Cup of Pokémon 2025 - Replays", "RCoP 2025"],
    ["RoAPL XII - Finals - Won by Chompions League", "RoAPL XII"],
    ["The World Cup of Pokémon 2026 - Semifinals", "World Cup of Pokémon 2026"],
    ["RoAPL XI: Week Seven", "RoAPL XI"],
    ["French Classic VII - Quarts de Finale", "French Classic VII"],
    ["French Classic VII - Demi-Finales", "French Classic VII"],
    ["French Classic VII - Finale", "French Classic VII"],
    ["RCoP 2023 - Quarter", "RCoP 2023"],
    ["DPP PL II - Semi", "DPP PL II"],
    ["Retro Cup of Pókemon 2022 - Replay Thread", "RCoP 2022"],
    [
      "Chinese Premier League 一 Finals【Won by Dawn of Lightning】",
      "Chinese Premier League I",
    ],
    ["Chinese Premier League II - Replays", "Chinese Premier League II"],
    ["RCoP 2024 - Qualifying Rounds", "RCoP 2024"],
    ["DPP Rising Stars II - Won by NoName6293", "DPP Rising Stars II"],
    ["France vs The World - Pairings & Tiebreak", "France vs The World"],
    [
      "DPP OU Winter Seasonal #7 - Grand Finals (256 Man) (Won by Pideous)",
      "DPP OU Winter Seasonal #7",
    ],
    ["DPP Battle of The Week [SEASON 1 OVER]", "DPP Battle of The Week"],
  ])("%s", (title, name) => expect(tournamentName(title)).toBe(name));
});

describe("isCandidate", () => {
  it.each([
    ["DPP OU Winter Seasonal #8 - Round 11 (LOSERS BRACKET)", false, true],
    ["DPP OU Global Championship 2026: Signups", false, false],
    ["DPP UU Open III - Round 4", false, false],
    ["DPPPL VI - Week 7", false, true],
    ["SPL XVII DPP Discussion Thread", false, false],
    ["Smogon Premier League XVIII - Hype Thread", true, false],
    ["SPL XVII - Replays and Usage Stats", true, true],
    ["Smogon Classic X - Usage Statistics", true, false],
    ["ADV OU Cup - Round 1", true, false],
    ["RCoP 2026 - Replay Thread", true, true],
    ["BDPL IX - Rosters and Week 1", true, true],
    ["BDPL IX - Rosters", true, false],
  ])("%s", (title, multiGen, ok) =>
    expect(isCandidate(title, multiGen, "gen4ou")).toBe(ok),
  );
  it.each([
    ["ADV OU Cup - Round 1", true, "gen3ou", true],
    ["RBY OU Cup - Round 1", true, "gen1ou", true],
    ["RBY OU Cup - Round 1", true, "gen2ou", false],
    ["GSC OU Open - Round 1", true, "gen2ou", true],
    ["SV OU Seasonal - Round 3", true, "gen9ou", true],
    ["SV OU Seasonal - Round 3", true, "gen8ou", false],
    ["Gen 5 OU Tournament - Round 2", true, "gen5ou", true],
    ["Gen 5 OU Tournament - Round 2", true, "gen6ou", false],
    ["OUPL X - Week 7", true, "gen7ou", true],
    ["SPL XVII - Replays and Usage Stats", true, "gen9ou", true],
    // Tiers SV autres que l'OU
    ["UUPL XIV - Week 3", true, "gen9uu", true],
    ["UUPL XIV - Week 3", true, "gen9ou", false],
    ["GSC Ubers Cup - Round 2", true, "gen9ubers", false],
    ["Ubers Last Chance 2026 - Round 1", true, "gen9ubers", true],
    ["SV OU Seasonal - Round 3", true, "gen9ubers", false],
    ["SCL VI - UU Discussion", true, "gen9uu", false],
    ["SCL VI - Replays", true, "gen9lc", true],
    ["LCWC V - Week 2", true, "gen9lc", true],
    ["Little Cup Ladder Tournament 2026 Play-offs", true, "gen9lc", true],
    ["NeverUsed Ladder Tour XI - Playoffs Round 1", true, "gen9nu", true],
    ["RUGL I - Replays and Usage Statistics", true, "gen9ru", true],
    ["PUPL XII - Replays and Usage Stats", true, "gen9pu", true],
    ["PUPL XII - Replays and Usage Stats", true, "gen9nu", false],
    ["Low Tiers WC 2025 - Week 1", true, "gen9pu", true],
    [
      "Lower Tiers World Cup - Finals [ Won by US South ]",
      true,
      "gen9nu",
      true,
    ],
    ["Lower Tiers World Cup - Semifinals", true, "gen9lc", true],
    ["Lower Tiers World Cup - Semifinals", true, "gen9ou", false],
    ["Lower Tiers World Cup - Semifinals", true, "gen9uu", false],
  ])("%s (%s, %s)", (title, multiGen, tier, ok) =>
    expect(isCandidate(title, multiGen, tier)).toBe(ok),
  );
});

describe("sourcesOf", () => {
  const names = (tier: string) => sourcesOf(tier).map((s) => s.name);
  it("sources propres, communes, et récentes pour ORAS à SV", () => {
    expect(names("gen4ou")).toContain("Old Gen Circuits (DPP)");
    expect(names("gen4ou")).toContain("Smogon Premier League");
    expect(names("gen4ou")).not.toContain("OverUsed");
    expect(names("gen6ou")).toContain("ORAS Archive 2");
    expect(names("gen6ou")).toContain("OverUsed");
    expect(names("gen9ou")).not.toContain("Old Gen Circuits (DPP)");
    expect(names("gen9ou")).toContain("Spanish forum");
  });
  it("tiers SV : leurs sources et les circuits officiels, pas celles de l'OU", () => {
    expect(names("gen9uu")).toContain("Smogon Metagames Circuits (UU)");
    expect(names("gen9uu")).toContain("UU forum");
    expect(names("gen9uu")).toContain("Smogon Champions League");
    expect(names("gen9uu")).toContain("World Cup of Pokémon");
    expect(names("gen9uu")).not.toContain("OverUsed");
    expect(names("gen9uu")).not.toContain("Smogon Metagames Circuits (OU)");
    expect(names("gen9pu")).toContain("PU Tournament Archive");
    expect(new Set(names("gen9lc")).size).toBe(names("gen9lc").length);
  });
});

describe("groupThreads", () => {
  const t = (id: number, title: string, day: number, multiGen = false) =>
    ({
      id,
      url: `u${id}`,
      title,
      label: "",
      startedAt: Date.UTC(2026, 0, 1) + day * 86400000,
      lastPostAt: 0,
      replies: 0,
      sticky: false,
      multiGen,
    }) satisfies ForumThread & { multiGen: boolean };

  it("réunit les rounds, sépare les éditions, préfère le topic Replays", () => {
    const groups = groupThreads([
      t(1, "DPP OU Last Chance - Round 1", -400),
      t(2, "DPP OU Last Chance Finals! (Won by X)", -380),
      t(3, "DPP OU Last Chance - Round 1", 300),
      t(4, "SPL XVII - Week 1", 10, true),
      t(5, "SPL XVII - Replays and Usage Stats", 5, true),
    ]);
    expect(groups.map((g) => [g.name, g.threads.map((x) => x.id)])).toEqual([
      ["DPP OU Last Chance 2026", [3]],
      ["SPL XVII", [5]],
      ["DPP OU Last Chance 2024", [1, 2]],
    ]);
    // Topic de semaine mis de côté, pour le cas où le topic Replays serait incomplet
    expect(groups[1].others.map((x) => x.id)).toEqual([4]);
    expect(groups[0].others).toEqual([]);
  });
  it("un round « Replays Required » n'est pas le topic Replays du tournoi", () => {
    const groups = groupThreads([
      t(1, "UU Masters VIII - Round 4 (Replays Required)", 1, true),
      t(2, "UU Masters VIII - Round 10", 30, true),
      t(3, "UU Masters VII - Round 1 [REPLAYS MANDATORY]", -200, true),
      t(4, "UU Masters VII - Round 2", -190, true),
    ]);
    expect(groups.map((g) => g.threads.map((x) => x.id))).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
  it("une étape au nom inconnu rejoint son tournoi, s'il est de la même période", () => {
    const names = (...titles: [string, number][]) =>
      groupThreads(titles.map(([x, day], i) => t(i + 1, x, day)))
        .map((g) => [g.name, g.threads.length])
        .sort();
    expect(
      names(
        ["Español Premier League V - Semana 1", 1],
        ["Español Premier League V", 0],
        ["Español Premier League V - GRAN FINAL [VICTORIA]", 60],
      ),
    ).toEqual([["Español Premier League V", 3]]);
    // L'orthographe du tournoi est gardée, même si une étape l'écrit plus court
    expect(
      names(
        ["BW PL II - Week 1", 0],
        ["BWPL II - Week 2", 7],
        ["BWPL II - Dump", 9],
      ),
    ).toEqual([["BW PL II", 3]]);
    expect(
      names(
        ["Arabs Premier League - اسبوع 1", 0],
        ["Arabs Premier League - اسبوع 2", 7],
        ["Arabs Premier League - النهائي (won by X)", 40],
      ),
    ).toEqual([["Arabs Premier League 2026", 3]]);
    expect(
      names(
        ["Circuit OFCS 2026 : Phases Finales", 30],
        ["Circuit OFCS 2026", 0],
      ),
    ).toEqual([["Circuit OFCS 2026", 2]]);
    // Autre période : pas réuni
    expect(names(["RU Cup - Round 1", 0], ["RU Cup - Dump", 300])).toHaveLength(
      2,
    );
    // Nom trop court pour être celui d'un tournoi
    expect(names(["np: SV UU Stage 2", 0], ["np - Stage 1", 1])).toHaveLength(
      2,
    );
  });
});

it("parseForumPage : balisage actuel de Smogon (dates ISO, pas de data-tp-primary)", () => {
  const html = `
<div class="structItem structItem--thread is-prefix560 js-threadListItem-3784251">
  <touch-proxy class="structItem-cell structItem-cell--main">
    <div class="structItem-title">
      <a href="/forums/forums/dpp/?prefix_id=560" class="labelLink" rel="nofollow"><span class="label label--blue" dir="auto">Tournaments</span></a>
      <preview-tooltip preview-url="/forums/threads/dpppl-vi-finals.3784251/preview"><a href="/forums/threads/dpppl-vi-finals.3784251/" class="js-touchProxyPrimary"
        >
        DPPPL VI - Finals [Won by Sinnoh Lake Guardians]
      </a></preview-tooltip>
    </div>
    <ul class="structItem-parts">
      <li class="structItem-startDate"><a href="/forums/threads/dpppl-vi-finals.3784251/" rel="nofollow"><time  class="u-dt" dir="auto" datetime="2026-06-22T10:00:00Z" title="x"><dynamic-time timestamp="1782122400">x</dynamic-time></time></a></li>
    </ul>
  </touch-proxy>
  <div class="structItem-cell structItem-cell--meta"><dl class="pairs pairs--justified">
    <dt>Replies</dt>
    <dd>19</dd>
  </dl></div>
  <div class="structItem-cell structItem-cell--latest">
    <a href="/forums/threads/dpppl-vi-finals.3784251/latest" rel="nofollow"><time  class="structItem-latestDate u-dt" dir="auto" datetime="2026-07-06T12:00:00Z"></time></a>
  </div>
</div>`;
  expect(parseForumPage(html).threads).toEqual([
    {
      id: 3784251,
      url: "https://www.smogon.com/forums/threads/dpppl-vi-finals.3784251/",
      title: "DPPPL VI - Finals [Won by Sinnoh Lake Guardians]",
      label: "Tournaments",
      startedAt: Date.parse("2026-06-22T10:00:00Z"),
      lastPostAt: Date.parse("2026-07-06T12:00:00Z"),
      replies: 19,
      sticky: false,
    },
  ]);
});

it("formatsOf : variantes de SV OU", () => {
  expect([...formatsOf("gen9ou")]).toEqual([
    "gen9ou",
    "gen9predlcou",
    "gen9dlc1ou",
  ]);
  expect([...formatsOf("gen4ou")]).toEqual(["gen4ou"]);
  // Tier hors liste (saisie libre de From thread) : lui seul, pas les variantes de SV OU
  expect([...formatsOf("gen4uu")]).toEqual(["gen4uu"]);
});
