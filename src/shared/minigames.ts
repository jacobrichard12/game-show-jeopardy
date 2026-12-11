// Minigames: games outside the board, on the host page's Minigames tab
// (AdminPageWrapper), which has a selector for which one is on. The TV
// follows GameState.minigame; a board tab clears it. A minigame keeps its own state while the host is away,
// so leaving and coming back picks up where it was.
//
// To add one: an id and label here, its component in
// components/MinigameView.tsx, and any state it needs on GameState.

export type MinigameId = "charades" | "catchphrase";

export interface MinigameInfo {
  id: MinigameId;
  label: string;
}

export const MINIGAMES: MinigameInfo[] = [
  // Teams go back and forth with running totals (SideCharades); words are
  // gameData.charades[SIDE_CHARADES_KEY].
  { id: "charades", label: "Reverse Charades" },
  // A describer reads the word on the host page and talks; the TV never
  // shows it (Catchphrase). Words: gameData.catchphrase.
  { id: "catchphrase", label: "Catchphrase" },
];

export const isMinigameId = (value: unknown): value is MinigameId =>
  MINIGAMES.some((game) => game.id === value);

// The minigame on screen now, if any (only from the board, not mid-tile).
export function currentMinigame(state: {
  minigame?: MinigameId | null;
  currentGame: { gameName: string };
}): MinigameId | null {
  return state.currentGame.gameName === "board" && isMinigameId(state.minigame) ? state.minigame : null;
}
