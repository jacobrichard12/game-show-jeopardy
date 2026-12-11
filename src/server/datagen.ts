import minuteBankJson from "../data/minuteBank.json";
import headToHeadBankJson from "../data/headToHeadBank.json";
import partyGamesJson from "../data/partyGames.json";
import catchphraseWordsJson from "../data/catchphraseWords.json";
import charadesWordsJson from "../data/charadesWords.json";
import {
  CharadesPrompts,
  ClosestQuestion,
  HEAD_TO_HEAD_GAME_TYPES,
  HeadToHeadGameType,
  HeadToHeadQuestion,
  mixedTileKey,
  Difficulty,
  FamilyFeudQuestions,
  GameData,
  HeadToHeadQuestions,
  MinuteQuestions,
  OrderPuzzle,
  PerformPrompt,
  SIDE_CHARADES_KEY,
  ScavengerItem,
  WheelPuzzle,
} from "../shared/types";
import { initFeudLibrary } from "./feud";
import {
  buildCharadesTiles,
  buildMillionaireQuestions,
  buildSlotBank,
  CHARADES_TILE_WORDS,
  DIFFICULTY_SLOTS,
  DifficultyBank,
  MillionairePool,
  shuffleArray,
} from "../shared/slots";
import { fetchTriviaQuestions } from "./trivia";

// The slot scheme now lives in shared/slots.ts (the client sandbox uses it
// too). Re-exported under the old names so other server files are unchanged.
export const DIFFICULTY_MAPPING = DIFFICULTY_SLOTS;
export { shuffleArray };
export type { MillionairePool };

// Millionaire trivia comes from OpenTDB, which rate-limits to ~1 request per
// 5s per IP. Fetching it fresh per room would make "Create Game" take
// 10-30s. Instead we fetch one larger pool at server startup and have every
// room draw a reshuffled slice from it — room creation is then instant, and
// simultaneous rooms occasionally share a question, which is an acceptable
// trade for not depending on a rate-limited external call per game.
export async function fetchMillionairePool(): Promise<MillionairePool> {
  // Ask for the max (50) OpenTDB returns per query rather than only what one
  // room needs (12/18) — the same request cost, but the surplus is what lets
  // multiple rooms draw different-looking slices instead of identical ones.
  const [easy, mediumHard] = await Promise.all([
    fetchTriviaQuestions(50, Difficulty.easy),
    fetchTriviaQuestions(50, Difficulty.medium),
  ]);
  return { easy, mediumHard };
}

// Builds a fresh GameData for one room. Feud/Minute/Head-to-Head are all
// local data (CSV/JSON), so they're regenerated and reshuffled per room at
// no cost; only Millionaire draws from the shared pool above.
export async function createRoomGameData(millionairePool: MillionairePool): Promise<GameData> {
  const minuteData = createMinuteQuestions();
  const { head, headGames } = createHeadToHeadData();
  const feudData = await createFeudQuestions();
  const millionaireData = buildMillionaireQuestions(millionairePool);

  return {
    feud: feudData,
    minute: minuteData,
    millionaire: millionaireData,
    head,
    headGames,
    ...createPartyGameData(headGames),
  };
}

// Head to Head: the bank holds challenges and entries that play another game
// ({ "type": "scavenger" | "charades" | "catchphrase" }). Each difficulty is
// shuffled and dealt to its slots like every other column; a slot dealt a
// game goes in headGames (its question is made by createPartyGameData).
export function createHeadToHeadData(
  bank: Record<string, unknown[]> = headToHeadBankJson as unknown as Record<string, unknown[]>
): { head: HeadToHeadQuestions; headGames: Record<string, HeadToHeadGameType> } {
  const head: HeadToHeadQuestions = {};
  const headGames: Record<string, HeadToHeadGameType> = {};
  Object.values(Difficulty).forEach((difficulty) => {
    const entries = shuffleArray(bank[difficulty] ?? []);
    DIFFICULTY_SLOTS[difficulty].forEach((slot, idx) => {
      const entry = entries[idx] as (HeadToHeadQuestion & { type?: string }) | undefined;
      if (!entry) return;
      if (isHeadToHeadGameType(entry.type)) headGames[slot] = entry.type;
      else head[slot] = entry;
    });
  });
  return { head, headGames };
}

const isHeadToHeadGameType = (value: unknown): value is HeadToHeadGameType =>
  HEAD_TO_HEAD_GAME_TYPES.includes(value as HeadToHeadGameType);

// The bank keys ("head:<slot>") of the Head to Head tiles dealt `game`.
const headKeysFor = (headGames: Record<string, HeadToHeadGameType>, game: HeadToHeadGameType) =>
  Object.keys(headGames)
    .filter((slot) => headGames[slot] === game)
    .map((slot) => ({ slot: Number(slot), key: mixedTileKey("head", Number(slot)) }));

const difficultyOf = (slot: number): Difficulty =>
  (Object.keys(DIFFICULTY_SLOTS) as Difficulty[]).find((d) => DIFFICULTY_SLOTS[d].includes(slot)) ?? Difficulty.medium;

// Reverse Charades: each board tile gets its own words (buildCharadesTiles),
// then each extra key (a Head to Head tile dealt Reverse Charades,
// "head:<slot>") the next CHARADES_TILE_WORDS, and the minigame
// (SIDE_CHARADES_KEY, on the host's Minigames tab, played back and forth
// with running totals) everything left, so none of them repeat a word. A
// content pack's side-game page with its own words replaces the minigame's
// list (server/packs.ts).
export function createCharadesData(words: readonly string[], extraKeys: string[] = []): CharadesPrompts {
  const tiles = buildCharadesTiles(words);
  const dealt = new Set(Object.values(tiles).flatMap((tile) => tile.words));
  let rest = shuffleArray(words.filter((w) => !dealt.has(w)));
  const extra: CharadesPrompts = {};
  extraKeys.forEach((key) => {
    extra[key] = { words: rest.slice(0, CHARADES_TILE_WORDS) };
    rest = rest.slice(CHARADES_TILE_WORDS);
  });
  return { ...tiles, ...extra, [SIDE_CHARADES_KEY]: { category: "Reverse Charades", words: rest } };
}

// Catchphrase: Head to Head tiles dealt Catchphrase get their own words (up
// to CATCHPHRASE_TILE_WORDS each, since every team takes a turn; never more
// than leaves as many for the minigame), and the minigame (SIDE_CHARADES_KEY)
// the rest.
export const CATCHPHRASE_TILE_WORDS = 30;

export function createCatchphraseData(words: readonly string[], tileKeys: string[] = []): CharadesPrompts {
  let rest = shuffleArray([...words]);
  const per = tileKeys.length
    ? Math.max(1, Math.min(CATCHPHRASE_TILE_WORDS, Math.floor(rest.length / (tileKeys.length + 1))))
    : 0;
  const tiles: CharadesPrompts = {};
  tileKeys.forEach((key) => {
    tiles[key] = { words: rest.slice(0, per) };
    rest = rest.slice(per);
  });
  return { ...tiles, [SIDE_CHARADES_KEY]: { category: "Catchphrase", words: rest } };
}

// The party board's games (the Party page of src/data/boards/standard.json), reshuffled per room
// from the bundled banks, the same slot scheme as the others.
// `headGames`: Head to Head tiles dealt another game (createHeadToHeadData);
// each gets its own question here, under "head:<slot>", that no other tile
// or minigame shows.
export function createPartyGameData(
  headGames: Record<string, HeadToHeadGameType> = {}
): Pick<GameData, "wheel" | "act" | "charades" | "scavenger" | "closest" | "order" | "catchphrase"> {
  const bank = <T,>(source: unknown) => buildSlotBank(source as DifficultyBank<T>);
  const keys = (game: HeadToHeadGameType) => headKeysFor(headGames, game).map(({ key }) => key);
  return {
    wheel: withHeadPicks(bank<WheelPuzzle>(partyGamesJson.wheel), headGames, "wheel", partyGamesJson.wheel, (p) => p.phrase),
    act: bank<PerformPrompt>(partyGamesJson.act),
    // Reverse Charades plays from one word list, not a difficulty bank.
    charades: createCharadesData(charadesWordsJson.words, keys("charades")),
    catchphrase: createCatchphraseData(catchphraseWordsJson.words, keys("catchphrase")),
    scavenger: withHeadPicks(
      bank<ScavengerItem>(partyGamesJson.scavenger),
      headGames,
      "scavenger",
      partyGamesJson.scavenger,
      (item) => item.item
    ),
    closest: bank<ClosestQuestion>(partyGamesJson.closest),
    order: bank<OrderPuzzle>(partyGamesJson.order),
  };
}

// A Head to Head tile dealt Scavenger Sprint or Guess That Word gets a
// random question of its slot's difficulty (the tier its bank entry sits
// in) that the game's own column isn't using (any of that difficulty if
// they're all taken). `idOf` says when two questions are the same.
function withHeadPicks<T>(
  questions: Record<string, T>,
  headGames: Record<string, HeadToHeadGameType>,
  game: "scavenger" | "wheel",
  source: unknown,
  idOf: (question: T) => string
): Record<string, T> {
  const bank = source as DifficultyBank<T>;
  const used = new Set(Object.values(questions).map(idOf));
  const out = { ...questions };
  headKeysFor(headGames, game).forEach(({ slot, key }) => {
    const pool = shuffleArray(bank[difficultyOf(slot)] ?? []);
    const pick = pool.find((question) => !used.has(idOf(question))) ?? pool[0];
    if (!pick) return;
    used.add(idOf(pick));
    out[key] = pick;
  });
  return out;
}

export async function createFeudQuestions(): Promise<FamilyFeudQuestions> {
  const feudQuestions: FamilyFeudQuestions = {};

  const feudLibrary = await initFeudLibrary();

  Object.values(Difficulty).forEach((difficulty) => {
    DIFFICULTY_MAPPING[difficulty].forEach((value, idx) => {
      feudQuestions[value] = feudLibrary[difficulty][idx];
    });
  })
  return feudQuestions;
}

export function createMinuteQuestions(): MinuteQuestions {
  const minuteQuestions: MinuteQuestions = {};
  const shuffledQuestions = {
    [Difficulty.easy]: shuffleArray(minuteBankJson.easy),
    [Difficulty.medium]: shuffleArray(minuteBankJson.medium),
    [Difficulty.hard]: shuffleArray(minuteBankJson.hard),
  }
  Object.values(Difficulty).forEach((difficulty) => {
    DIFFICULTY_MAPPING[difficulty].forEach((value, idx) => {
      minuteQuestions[value] = shuffledQuestions[difficulty][idx];
    });
  });

  return minuteQuestions;
}

