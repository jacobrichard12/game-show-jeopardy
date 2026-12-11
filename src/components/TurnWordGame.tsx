import React, { useEffect, useRef } from "react";
import { dingAudio } from "../shared/audio";
import { bestTeams, charadesWord } from "../shared/partyGames";
import { playSound } from "../shared/sound";
import { teamColor } from "../shared/teamColors";
import { TurnGameState } from "../shared/types";

export const freshTurnGameState = (): TurnGameState => ({
  activeTeamId: null,
  lastTeamId: null,
  wordIndex: 0,
  totals: {},
  turnScore: 0,
  turns: 0,
});

interface TurnWordGameProps {
  isAdmin: boolean;
  title: string;
  words: string[];
  // Missing = not started yet.
  state?: TurnGameState;
  onChange: (state: TurnGameState) => void;
  teams: { id: string; name: string }[];
  // Reverse Charades shows the word to the room (the guesser faces away);
  // Catchphrase shows it only on the host page, for the describer.
  wordOnTv: boolean;
}

// The back-and-forth minigames (shared/minigames.ts): one long shuffled word
// list, teams taking turns for as many rounds as the host wants, with running
// totals separate from the main scores. The host starts a team's turn, taps
// Got it / Skip, then End turn; turns are timed with the host's Toggle Timer.
// Words carry on from where the last team stopped, so nobody sees one twice.
const TurnWordGame: React.FC<TurnWordGameProps> = ({ isAdmin, title, words, state: saved, onChange, teams, wordOnTv }) => {
  const state = saved ?? freshTurnGameState();
  const totalGot = Object.values(state.totals).reduce((sum, n) => sum + n, 0);

  // Ding on the TV for every word a team gets.
  const prevTotal = useRef(totalGot);
  useEffect(() => {
    const before = prevTotal.current;
    prevTotal.current = totalGot;
    if (!isAdmin && totalGot > before) playSound(dingAudio);
  }, [isAdmin, totalGot]);

  const activeIndex = teams.findIndex((team) => team.id === state.activeTeamId);
  const activeTeam = activeIndex >= 0 ? teams[activeIndex] : undefined;
  const turnLive = !!activeTeam;
  const round = Math.max(1, Math.ceil(state.turns / Math.max(1, teams.length)));
  // Next up: the team after the last one to play (the first team to start).
  const lastIndex = teams.findIndex((team) => team.id === state.lastTeamId);
  const nextIndex = lastIndex >= 0 ? (lastIndex + 1) % teams.length : 0;
  const leaders = bestTeams(state.totals);
  const word = charadesWord(words, state.wordIndex);
  const showWord = isAdmin || (wordOnTv && turnLive);

  const update = (changes: Partial<TurnGameState>) => {
    if (isAdmin) onChange({ ...state, ...changes });
  };
  // Switching teams mid-turn moves on a word: the old one has been seen.
  const startTurn = (teamId: string) =>
    update({
      activeTeamId: teamId,
      lastTeamId: teamId,
      turnScore: 0,
      turns: state.turns + 1,
      wordIndex: state.wordIndex + (turnLive ? 1 : 0),
    });
  // Ends the turn and moves on one word, so the next team gets a word nobody
  // has seen.
  const endTurn = () => {
    if (state.activeTeamId) update({ activeTeamId: null, wordIndex: state.wordIndex + 1 });
  };
  const gotIt = () => {
    if (!state.activeTeamId) return;
    const id = state.activeTeamId;
    update({
      wordIndex: state.wordIndex + 1,
      turnScore: state.turnScore + 1,
      totals: { ...state.totals, [id]: (state.totals[id] ?? 0) + 1 },
    });
  };
  const skip = () => {
    if (state.activeTeamId) update({ wordIndex: state.wordIndex + 1 });
  };
  // Keeps the place in the word list, so a new game doesn't repeat words.
  const resetTotals = () => update({ ...freshTurnGameState(), wordIndex: state.wordIndex });

  return (
    <div className="rounded-xl bg-ink p-3 text-center text-white sm:p-6">
      <p className="font-display text-3xl font-semibold text-accent sm:text-5xl xl:text-8xl">{title}</p>
      {/* The round, once the first turn has started. */}
      {state.turns > 0 && (
        <p className="mt-2 text-base text-blue-100 sm:text-xl xl:text-4xl">Round {round}</p>
      )}

      {activeTeam && (
        <p className="mt-4 text-lg sm:text-2xl xl:text-5xl">
          Up now:{" "}
          <span className={`font-display font-semibold ${teamColor(activeIndex).text}`}>{activeTeam.name}</span>
          <span className="text-white/70"> · {state.turnScore} this turn</span>
        </p>
      )}

      {showWord && words.length > 0 && (
        <div className="mx-auto my-5 max-w-3xl rounded-lg border-2 border-accent/50 p-4">
          {isAdmin && (
            <p className="text-sm uppercase tracking-widest text-white/60">
              {!turnLive ? "Next word (host only)" : wordOnTv ? "On the TV now" : "For the describer (not on the TV)"}
            </p>
          )}
          <p
            aria-label="Current word"
            className="flex min-h-[2.5em] items-center justify-center font-display text-4xl font-semibold sm:text-6xl xl:text-9xl"
          >
            {word}
          </p>
        </div>
      )}
      {/* Catchphrase on the TV: the word stays on the host page. */}
      {!isAdmin && !wordOnTv && turnLive && (
        <p className="my-6 font-display text-3xl font-semibold text-white/80 sm:text-6xl xl:text-8xl">
          Describe it, don't say it!
        </p>
      )}
      {words.length === 0 && <p className="my-6 text-xl text-white/60">No words for this minigame yet.</p>}
      {!activeTeam && !isAdmin && (
        <p className="my-6 font-display text-3xl font-semibold text-white/60 sm:text-6xl xl:text-8xl">Get ready…</p>
      )}

      {isAdmin && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={gotIt}
              disabled={!turnLive}
              className="rounded bg-emerald-600 px-6 py-3 text-lg text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              ✓ Got it
            </button>
            <button
              type="button"
              onClick={skip}
              disabled={!turnLive}
              className="rounded bg-gray-200 px-6 py-3 text-lg text-gray-800 hover:bg-gray-300 disabled:opacity-50"
            >
              Skip
            </button>
            <button
              type="button"
              onClick={endTurn}
              disabled={!turnLive}
              className="rounded bg-orange-500 px-6 py-3 text-lg text-white hover:bg-orange-600 disabled:opacity-50"
            >
              End turn
            </button>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {teams.map((team, index) => (
              <button
                key={team.id}
                type="button"
                onClick={() => startTurn(team.id)}
                className={`rounded px-3 py-2 text-sm text-white ${teamColor(index).chip} ${
                  !turnLive && index === nextIndex ? "ring-2 ring-white ring-offset-2 ring-offset-ink" : ""
                }`}
              >
                Start {team.name}'s turn
              </button>
            ))}
          </div>
          <p className="text-sm text-white/60">
            {words.length} words, shuffled; word {Math.min(state.wordIndex + 1, words.length)} next. Totals are separate
            from the main game's scores.{" "}
            <button type="button" onClick={resetTotals} className="underline hover:text-white">
              Reset totals
            </button>
          </p>
        </div>
      )}

      <ul className="mx-auto mt-5 max-w-2xl space-y-2">
        {teams.map((team, index) => {
          const total = state.totals[team.id] ?? 0;
          const leading = leaders.includes(team.id);
          return (
            <li
              key={team.id}
              className={`flex justify-between rounded-lg border-2 p-3 text-lg sm:text-2xl xl:p-5 xl:text-5xl ${
                leading
                  ? "border-amber-300 bg-amber-400/20"
                  : team.id === state.activeTeamId
                  ? "border-accent/60 bg-surface"
                  : "border-white/10 bg-surface"
              }`}
            >
              <span className={`font-display font-semibold ${teamColor(index).text}`}>
                {leading && <span aria-hidden="true">👑 </span>}
                {team.name}
              </span>
              <span>
                {total} word{total === 1 ? "" : "s"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default TurnWordGame;
