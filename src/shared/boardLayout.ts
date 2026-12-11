import standardBoard from "../data/boards/standard.json";

// Board layouts (ROADMAP C6). A board is one or more pages of columns; each
// column is a title plus the game that plays there. The Standard board
// (src/data/boards/standard.json) has two pages, Classic and Party; a custom
// content pack (server/packs.ts) defines one page or several, which the
// server puts in GameState.board. No questions live here, so it's safe in the browser.
export interface BoardColumn {
  title: string;
  game: string; // a GameData key: "feud", "millionaire", "wheel", ...
  // Tiles that play as another game (custom packs): slot key -> game, e.g.
  // { "200": "scavenger" } in a Head to Head column.
  tiles?: Record<string, string>;
}

export interface BoardLayoutPage {
  id: string;
  label: string;
  columns: BoardColumn[];
  // Round 1 tile values down each column (a custom pack's "rows"); missing =
  // all of TILE_VALUES (the usual 5 rows).
  values?: number[];
  // A pack's side-game page: no tiles, never a tab. It gives the Reverse
  // Charades minigame (shared/minigames.ts) the pack's own word list.
  sideGame?: "charades";
}

export const STANDARD_PAGES: BoardLayoutPage[] = standardBoard.pages as BoardLayoutPage[];
export const CUSTOM_PAGE_ID = "custom";
// Round 1 tile values; Double Jeopardy doubles what the board shows. A board
// can use fewer rows (the first N values); 5 is the most the normal question
// banks fill.
export const TILE_VALUES = [100, 200, 300, 400, 500];
export const MAX_ROWS = TILE_VALUES.length;

// The round 1 values a page's columns use.
export function pageValues(page: BoardLayoutPage): number[] {
  return page.values && page.values.length > 0 ? page.values : TILE_VALUES;
}

interface HasBoard {
  board?: BoardLayoutPage[];
  boardPage?: string;
  // Head to Head tiles dealt another game this game (GameData.headGames).
  gameData?: { headGames?: Record<string, string> };
}

// The pages a game shows: its own board if it has one, else Standard.
// The board's pages of tiles. A pack's side-game page isn't one: its game
// is a minigame, on the host's Minigames tab.
export function boardPages(state: HasBoard): BoardLayoutPage[] {
  const pages = (state.board ?? []).filter((page) => !page.sideGame);
  return pages.length > 0 ? pages : STANDARD_PAGES;
}

// The page on screen now (falls back to the first page).
export function currentBoardPage(state: HasBoard): BoardLayoutPage {
  const pages = boardPages(state);
  return pages.find((page) => page.id === state.boardPage) ?? pages[0];
}

// The game a tile plays as: its column's game unless the pack mixed in
// another type for that tile, or (Head to Head) the bank dealt that tile a
// game this time. `slotKey` is the bank key (DJ: value/2 + 1).
export function tileGame(state: HasBoard, columnGame: string, slotKey: number): string {
  const column = boardPages(state)
    .flatMap((page) => page.columns)
    .find((c) => c.game === columnGame);
  const packed = column?.tiles?.[String(slotKey)];
  if (packed) return packed;
  if (columnGame === "head") return state.gameData?.headGames?.[String(slotKey)] ?? columnGame;
  return columnGame;
}

export function isCustomBoard(state: HasBoard): boolean {
  return boardPages(state)[0]?.id === CUSTOM_PAGE_ID;
}

// A custom board's title for a game's column (custom boards only, so the
// Standard game keeps its usual question-page titles).
export function customColumnTitle(state: HasBoard, game: string): string | undefined {
  if (!isCustomBoard(state)) return undefined;
  return boardPages(state)
    .flatMap((page) => page.columns)
    .find((column) => column.game === game)?.title;
}

// The Standard board's title for a game, used as a custom column's default.
export function standardColumnTitle(game: string): string | undefined {
  for (const page of STANDARD_PAGES) {
    const column = page.columns.find((c) => c.game === game);
    if (column) return column.title;
  }
  return undefined;
}
