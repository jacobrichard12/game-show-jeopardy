import {
  boardPages,
  currentBoardPage,
  customColumnTitle,
  isCustomBoard,
  standardColumnTitle,
  STANDARD_PAGES,
  tileGame,
} from "./boardLayout";

const customBoard = [
  { id: "custom", label: "Smith night", columns: [{ title: "Smith Family Feud", game: "feud" }] },
];

describe("board layouts", () => {
  it("uses the Standard board (Classic + Party, today's columns) without a custom one", () => {
    expect(boardPages({})).toBe(STANDARD_PAGES);
    expect(STANDARD_PAGES.map((p) => [p.id, p.label, p.columns.map((c) => c.game)])).toEqual([
      ["classic", "Classic Games", ["feud", "millionaire", "minute", "charades", "head"]],
      ["party", "Party Games", ["wheel", "act", "scavenger", "closest", "order"]],
    ]);
    expect(isCustomBoard({})).toBe(false);
  });

  it("leaves a pack's side-game page off the board (it's the Reverse Charades minigame)", () => {
    const board = [...customBoard, { id: "custom-2", label: "Charades", columns: [], sideGame: "charades" as const }];
    expect(boardPages({ board }).map((p) => p.id)).toEqual(["custom"]);
  });

  it("plays a Head to Head tile as the game the bank dealt it", () => {
    const state = { gameData: { headGames: { "200": "scavenger" } } };
    expect(tileGame(state, "head", 200)).toBe("scavenger");
    expect(tileGame(state, "head", 300)).toBe("head");
    // Only Head to Head: other columns ignore it.
    expect(tileGame(state, "feud", 200)).toBe("feud");
  });

  it("picks the current page, falling back to the first", () => {
    expect(currentBoardPage({ boardPage: "party" }).id).toBe("party");
    expect(currentBoardPage({}).id).toBe("classic");
    expect(currentBoardPage({ boardPage: "nope" }).id).toBe("classic");
    expect(currentBoardPage({ board: customBoard }).id).toBe("custom");
  });

  it("gives column titles: custom boards only, and Standard defaults", () => {
    expect(customColumnTitle({ board: customBoard }, "feud")).toBe("Smith Family Feud");
    expect(customColumnTitle({}, "feud")).toBeUndefined(); // Standard keeps its titles
    expect(standardColumnTitle("millionaire")).toBe("Who Wants to be a Millionaire");
    expect(standardColumnTitle("nope")).toBeUndefined();
  });
});
