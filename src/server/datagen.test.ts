import charadesWords from "../data/charadesWords.json";
import partyGames from "../data/partyGames.json";
import { CHARADES_TILE_WORDS, DIFFICULTY_SLOTS } from "../shared/slots";
import { SIDE_CHARADES_KEY } from "../shared/types";
import {
  CATCHPHRASE_TILE_WORDS,
  createCharadesData,
  createHeadToHeadData,
  createPartyGameData,
} from "./datagen";

describe("createCharadesData", () => {
  it("deals each board tile its own words and gives the Reverse Charades tab the rest", () => {
    const words: string[] = charadesWords.words;
    const data = createCharadesData(words);
    const slots = Object.values(DIFFICULTY_SLOTS).flat();
    const tileWords = slots.flatMap((slot) => data[slot].words);
    const side = data[SIDE_CHARADES_KEY].words;

    expect(tileWords).toHaveLength(slots.length * CHARADES_TILE_WORDS);
    // Every word is used once: on a tile or on the tab, never both.
    expect([...tileWords, ...side].sort()).toEqual([...words].sort());
    expect(side.filter((w) => tileWords.includes(w))).toEqual([]);
    expect(data[SIDE_CHARADES_KEY].category).toBe("Reverse Charades");
  });
});

describe("Head to Head bank entries that play another game", () => {
  const challenge = (title: string) => ({ title, players: 1, adminInfo: "" });
  const bank = {
    easy: [challenge("A"), challenge("B"), challenge("C"), { type: "scavenger" }],
    medium: [challenge("D"), challenge("E"), challenge("F"), { type: "charades" }],
    hard: [challenge("G"), { type: "catchphrase" }],
  };

  it("deals them to slots like challenges, recording which game each plays", () => {
    const { head, headGames } = createHeadToHeadData(bank);
    expect(Object.values(headGames).sort()).toEqual(["catchphrase", "charades", "scavenger"]);
    Object.entries(headGames).forEach(([slot, game]) => {
      expect(head[slot]).toBeUndefined();
      const tier = game === "scavenger" ? "easy" : game === "charades" ? "medium" : "hard";
      expect(DIFFICULTY_SLOTS[tier as keyof typeof DIFFICULTY_SLOTS]).toContain(Number(slot));
    });
    expect(Object.keys(head)).toHaveLength(7);
  });

  it("gives each one its own question that no other tile or minigame shows", () => {
    const { headGames } = createHeadToHeadData(bank);
    const key = (game: string) => `head:${Object.keys(headGames).find((slot) => headGames[slot] === game)}`;
    const data = createPartyGameData(headGames);

    const scavengerItem = data.scavenger![key("scavenger")].item;
    const columnItems = Object.entries(data.scavenger!)
      .filter(([k]) => !k.startsWith("head:"))
      .map(([, v]) => v.item);
    expect(columnItems).not.toContain(scavengerItem);

    const headWords = data.charades![key("charades")].words;
    expect(headWords).toHaveLength(CHARADES_TILE_WORDS);
    const otherWords = Object.entries(data.charades!)
      .filter(([k]) => k !== key("charades"))
      .flatMap(([, v]) => v.words);
    expect(otherWords.filter((w) => headWords.includes(w))).toEqual([]);

    const phrase = data.catchphrase![key("catchphrase")].words;
    expect(phrase).toHaveLength(CATCHPHRASE_TILE_WORDS);
    expect(data.catchphrase![SIDE_CHARADES_KEY].words.filter((w) => phrase.includes(w))).toEqual([]);
  });

  it("gives a Guess That Word entry a random puzzle of its tier that the column isn't using", () => {
    const wheelBank = {
      easy: [challenge("A"), challenge("B"), challenge("C"), { type: "wheel" }],
      medium: [challenge("D"), challenge("E"), challenge("F"), challenge("H")],
      hard: [challenge("G"), challenge("I")],
    };
    const { headGames } = createHeadToHeadData(wheelBank);
    const slot = Object.keys(headGames).find((s) => headGames[s] === "wheel")!;
    const data = createPartyGameData(headGames);
    const puzzle = data.wheel![`head:${slot}`];
    expect((partyGames.wheel.easy as { phrase: string }[]).map((p) => p.phrase)).toContain(puzzle.phrase);
    const columnPhrases = Object.entries(data.wheel!)
      .filter(([k]) => !k.startsWith("head:"))
      .map(([, p]) => p.phrase);
    expect(columnPhrases).not.toContain(puzzle.phrase);
  });

  it("the real bank's hard tiles are all games (Reverse Charades, Catchphrase, Guess That Word)", () => {
    const { headGames } = createHeadToHeadData();
    const hard = DIFFICULTY_SLOTS.hard.map((slot) => headGames[slot]);
    hard.forEach((game) => expect(["charades", "catchphrase", "wheel"]).toContain(game));
  });
});
