import React, { useEffect, useRef } from "react";
import { dingAudio, getRandomAudio, happyFiles } from "../shared/audio";
import { bestTeams, charadesTarget, charadesWord, updateQuestionState } from "../shared/partyGames";
import { playSound } from "../shared/sound";
import { teamColor } from "../shared/teamColors";
import {
  CharadesQuestionState,
  GameState,
  getCurrentQuestion,
  QuestionProps,
  SIDE_CHARADES_KEY,
} from "../shared/types";
import NoQuestionAvailable from "./NoQuestionAvailable";

// Reverse charades on the board: one guesser stands with their back to the TV
// while the rest of the team acts out the word on screen. The team that
// picked the tile plays a turn (timed with the host's Toggle Timer, not a
// clock of its own) and wins the tile by getting the tile's target number of
// words (charadesTarget: $100 needs 3 … $500 needs 7). Reaching it ends the
// turn with a celebration; if they miss, the host can start another team's
// turn to steal. The host taps "Got it" or "Skip", or "End turn" when time's
// up, and awards the points with the normal buttons. Words carry on from
// where the last team stopped, so no team sees a word twice. A pack tile with
// no words of its own ("shared") plays from the Reverse Charades minigame's
// list and moves the same place in it, so the tile and the minigame never
// repeat each other's words. (The minigame itself, SideCharades, on the
// host's Minigames tab, has no target: teams alternate and totals add up.)
//
// variant "catchphrase" (a Head to Head tile dealt Catchphrase): a describer
// reads the word on the host page and talks; the TV never shows it. No
// target: every team gets one turn and the most words wins.
const ReverseCharades: React.FC<QuestionProps & { variant?: "charades" | "catchphrase" }> = ({
  isAdmin,
  gameState,
  sendGameStateToServer,
  variant = "charades",
}) => {
  const catchphrase = variant === "catchphrase";
  const prompt = getCurrentQuestion(
    (catchphrase ? gameState.gameData.catchphrase : gameState.gameData.charades) ?? {},
    gameState
  );
  const questionState = gameState.currentGame.questionState as CharadesQuestionState;
  const scores = questionState.scores ?? {};
  const totalGot = Object.values(scores).reduce<number>((sum, n) => sum + (n ?? 0), 0);
  // Catchphrase has no target (most words wins).
  const target = catchphrase ? null : charadesTarget(gameState.currentGame.value, gameState.isDoubleJeopardy);
  const madeIt =
    target === null ? [] : gameState.teams.filter((team) => (scores[team.id] ?? 0) >= target).map((team) => team.id);

  // On the TV: a ding for every word a team gets, a cheer when a team
  // reaches the target.
  const prevTotal = useRef(totalGot);
  const prevMade = useRef(madeIt.length);
  useEffect(() => {
    const before = prevTotal.current;
    prevTotal.current = totalGot;
    if (!isAdmin && totalGot > before) playSound(dingAudio);
  }, [isAdmin, totalGot]);
  useEffect(() => {
    const before = prevMade.current;
    prevMade.current = madeIt.length;
    if (!isAdmin && madeIt.length > before) playSound(getRandomAudio(happyFiles));
  }, [isAdmin, madeIt.length]);

  if (!prompt) {
    return <NoQuestionAvailable />;
  }

  // A shared tile reads the minigame's list and place; otherwise its own.
  const sideList = gameState.gameData.charades?.[SIDE_CHARADES_KEY];
  const shared = !catchphrase && !!prompt.shared && !!sideList;
  const words = shared ? sideList!.words : prompt.words;
  const wordIndex = shared ? gameState.sideCharades?.wordIndex ?? 0 : questionState.wordIndex;

  const teams = gameState.teams;
  const activeId = questionState.activeTeamId;
  const activeIndex = teams.findIndex((team) => team.id === activeId);
  const activeTeam = activeIndex >= 0 ? teams[activeIndex] : undefined;
  const word = charadesWord(words, wordIndex);
  const longestWord = words.reduce((a, b) => (b.length > a.length ? b : a), "");
  const turnLive = !!activeTeam;
  const played = teams.filter((team) => typeof scores[team.id] === "number");
  // A turn ended short of the target and nobody has made it: others can steal.
  const missed = !catchphrase && !turnLive && played.length > 0 && madeIt.length === 0;
  const madeNames = teams.filter((team) => madeIt.includes(team.id)).map((team) => team.name);
  // Catchphrase: once every team has played, the most words wins.
  const catchphraseWinners =
    catchphrase && !turnLive && played.length === teams.length ? bestTeams(scores) : [];
  const winnerNames = teams.filter((team) => catchphraseWinners.includes(team.id)).map((team) => team.name);

  // Applies the changes and moves on one word: in the minigame's list, or
  // the tile's own.
  const withNextWord = (changes: Partial<CharadesQuestionState> = {}): GameState => {
    if (!shared) {
      return updateQuestionState<CharadesQuestionState>(gameState, {
        ...changes,
        wordIndex: questionState.wordIndex + 1,
      });
    }
    const next: GameState = updateQuestionState<CharadesQuestionState>(gameState, changes);
    return {
      ...next,
      sideCharades: {
        activeTeamId: null,
        lastTeamId: null,
        totals: {},
        turnScore: 0,
        turns: 0,
        ...gameState.sideCharades,
        wordIndex: wordIndex + 1,
      },
    };
  };
  const nextWord = (changes: Partial<CharadesQuestionState> = {}) => sendGameStateToServer(withNextWord(changes));

  // Starting (or redoing) a turn gives that team a fresh score. Switching
  // teams mid-turn also moves on a word: the old one has been seen.
  const startTurn = (teamId: string) => {
    if (!isAdmin) return;
    const changes = { activeTeamId: teamId, scores: { ...scores, [teamId]: 0 } };
    const next = turnLive ? withNextWord(changes) : updateQuestionState<CharadesQuestionState>(gameState, changes);
    sendGameStateToServer({ ...next, whoseTurn: teamId });
  };
  // Hides the word on the TV and moves on one, so the next team gets a word
  // nobody has seen.
  const endTurn = () => {
    if (isAdmin && activeId) nextWord({ activeTeamId: null });
  };
  // Reaching the target ends the turn (and the TV celebrates).
  const gotIt = () => {
    if (!isAdmin || !activeId) return;
    const got = (scores[activeId] ?? 0) + 1;
    nextWord({ scores: { ...scores, [activeId]: got }, ...(target !== null && got >= target ? { activeTeamId: null } : {}) });
  };
  const skip = () => {
    if (isAdmin && activeId) nextWord();
  };

  return (
    <div className="rounded-xl bg-ink p-3 text-center text-white sm:p-6">
      <p className="font-display text-3xl font-semibold text-accent sm:text-5xl xl:text-8xl">
        {catchphrase ? "CATCHPHRASE" : "REVERSE CHARADES"}
      </p>
      <p className="mt-2 text-lg text-blue-100 sm:text-2xl xl:text-5xl">
        {target === null ? (
          "Every team gets a turn: most words wins"
        ) : (
          <>
            Get <span className="font-display font-semibold text-white">{target} words</span> to win
          </>
        )}
      </p>

      {activeTeam && (
        <p className="mt-4 text-lg sm:text-2xl xl:text-5xl">
          Up now:{" "}
          <span className={`font-display font-semibold ${teamColor(activeIndex).text}`}>
            {activeTeam.name}
          </span>
        </p>
      )}

      {/* The word: TV only during a turn (never for Catchphrase); the host
          always, with the same layout either way so the host's buttons don't
          move. */}
      {(isAdmin || (turnLive && !catchphrase)) && (
        <div className="mx-auto my-5 max-w-3xl rounded-lg border-2 border-accent/50 p-4">
          {isAdmin && (
            <p className="text-sm uppercase tracking-widest text-white/60">
              {!turnLive ? "Next word (host only)" : catchphrase ? "For the describer (not on the TV)" : "On the TV now"}
            </p>
          )}
          {/* Sized by an invisible copy of the tile's longest word, so a
              longer word wrapping onto more lines never moves the buttons
              below (same trick as Put It In Order's slots). */}
          <div className="grid font-display text-4xl font-semibold sm:text-6xl xl:text-9xl">
            <span className="invisible col-start-1 row-start-1" aria-hidden="true">
              {longestWord}
            </span>
            <p
              aria-label="Current word"
              className="col-start-1 row-start-1 flex items-center justify-center"
            >
              {word}
            </p>
          </div>
        </div>
      )}
      {!turnLive && madeNames.length > 0 && (
        <p
          role="status"
          className="my-6 font-display text-3xl font-semibold text-amber-300 motion-safe:animate-gentle-bounce sm:text-6xl xl:text-8xl"
        >
          🎉 {madeNames.join(" & ")} made it!
        </p>
      )}
      {catchphrase && turnLive && !isAdmin && (
        <p className="my-6 font-display text-3xl font-semibold text-white/80 sm:text-6xl xl:text-8xl">
          Describe it, don't say it!
        </p>
      )}
      {winnerNames.length > 0 && (
        <p
          role="status"
          className="my-6 font-display text-3xl font-semibold text-amber-300 motion-safe:animate-gentle-bounce sm:text-6xl xl:text-8xl"
        >
          🏆 {winnerNames.join(" & ")} {winnerNames.length > 1 ? "tie!" : "wins!"}
        </p>
      )}
      {missed && (
        <p role="status" className="my-6 font-display text-3xl font-semibold text-white/80 sm:text-6xl xl:text-8xl">
          So close! Steal?
        </p>
      )}
      {!turnLive && !isAdmin && played.length === 0 && (
        <p className="my-6 font-display text-3xl font-semibold text-white/60 sm:text-6xl xl:text-8xl">
          Get ready…
        </p>
      )}

      {isAdmin && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={gotIt}
              disabled={!activeId}
              className="rounded bg-emerald-600 px-6 py-3 text-lg text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              ✓ Got it
            </button>
            <button
              type="button"
              onClick={skip}
              disabled={!activeId}
              className="rounded bg-gray-200 px-6 py-3 text-lg text-gray-800 hover:bg-gray-300 disabled:opacity-50"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={endTurn}
              disabled={!activeId}
              className="rounded bg-orange-500 px-6 py-3 text-lg text-white hover:bg-orange-600 disabled:opacity-50"
            >
              End turn
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {/* The team that picked the tile goes first (highlighted); after
                a miss, the others can steal; a team that played can redo. */}
            {teams.map((team, index) => {
              const hasPlayed = typeof scores[team.id] === "number";
              const isPicker = played.length === 0 && team.id === gameState.whoseTurn;
              const label = hasPlayed ? "Redo" : missed ? "Steal:" : "Start";
              return (
                <button
                  key={team.id}
                  type="button"
                  onClick={() => startTurn(team.id)}
                  className={`rounded px-3 py-2 text-sm text-white ${teamColor(index).chip} ${
                    isPicker ? "ring-2 ring-white ring-offset-2 ring-offset-ink" : ""
                  }`}
                >
                  {label} {team.name}'s turn
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ul className="mx-auto mt-5 max-w-2xl space-y-2">
        {teams.map((team, index) => {
          const count = scores[team.id];
          const isWinner = !turnLive && (madeIt.includes(team.id) || catchphraseWinners.includes(team.id));
          return (
            <li
              key={team.id}
              className={`flex justify-between rounded-lg border-2 p-3 text-lg sm:text-2xl xl:p-5 xl:text-5xl ${
                isWinner
                  ? "border-amber-300 bg-amber-400/20"
                  : team.id === activeId
                  ? "border-accent/60 bg-surface"
                  : "border-white/10 bg-surface"
              }`}
            >
              <span className={`font-display font-semibold ${teamColor(index).text}`}>
                {isWinner && <span aria-hidden="true">🏆 </span>}
                {team.name}
              </span>
              <span>
                {typeof count !== "number"
                  ? "—"
                  : target === null
                  ? `${count} word${count === 1 ? "" : "s"}`
                  : `${count} / ${target}${count >= target ? " ✓" : ""}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

// A Head to Head tile dealt Catchphrase.
export const CatchphraseTile: React.FC<QuestionProps> = (props) => <ReverseCharades {...props} variant="catchphrase" />;

export default ReverseCharades;
