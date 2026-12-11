import { currentMinigame, isMinigameId, MINIGAMES } from "./minigames";

describe("minigames", () => {
  it("lists Reverse Charades, then Catchphrase", () => {
    expect(MINIGAMES).toEqual([
      { id: "charades", label: "Reverse Charades" },
      { id: "catchphrase", label: "Catchphrase" },
    ]);
    expect(isMinigameId("charades")).toBe(true);
    expect(isMinigameId("catchphrase")).toBe(true);
    expect(isMinigameId("nope")).toBe(false);
  });

  it("is on screen only from the board, and only a known one", () => {
    expect(currentMinigame({ minigame: "charades", currentGame: { gameName: "board" } })).toBe("charades");
    expect(currentMinigame({ minigame: "charades", currentGame: { gameName: "feud" } })).toBeNull();
    expect(currentMinigame({ minigame: null, currentGame: { gameName: "board" } })).toBeNull();
    expect(currentMinigame({ minigame: "nope" as any, currentGame: { gameName: "board" } })).toBeNull();
  });
});
