import React from "react";
import { GameState, SIDE_CHARADES_KEY } from "../shared/types";
import TurnWordGame from "./TurnWordGame";

interface MinigameProps {
  isAdmin: boolean;
  gameState: GameState;
  sendGameStateToServer: (gameState: GameState) => void;
}

// The Catchphrase minigame (shared/minigames.ts): one describer per team
// reads the word on the host page and describes it out loud, without saying
// it, for their team to guess. The TV never shows the word, only whose turn
// it is and the running totals. Words: src/data/catchphraseWords.json,
// shuffled per game, minus any dealt to Head to Head tiles
// (gameData.catchphrase[SIDE_CHARADES_KEY]).
const Catchphrase: React.FC<MinigameProps> = ({ isAdmin, gameState, sendGameStateToServer }) => (
  <TurnWordGame
    isAdmin={isAdmin}
    title="Catchphrase"
    words={gameState.gameData.catchphrase?.[SIDE_CHARADES_KEY]?.words ?? []}
    state={gameState.catchphrase}
    onChange={(catchphrase) => sendGameStateToServer({ ...gameState, catchphrase })}
    teams={gameState.teams}
    wordOnTv={false}
  />
);

export default Catchphrase;
