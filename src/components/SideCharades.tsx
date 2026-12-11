import React from "react";
import { GameState, SIDE_CHARADES_KEY } from "../shared/types";
import TurnWordGame from "./TurnWordGame";

interface MinigameProps {
  isAdmin: boolean;
  gameState: GameState;
  sendGameStateToServer: (gameState: GameState) => void;
}

// The Reverse Charades minigame (shared/minigames.ts, picked from the host's
// Minigames dropdown; no tiles): the team acts out the word on the TV for one
// guesser facing away. Its words are gameData.charades[SIDE_CHARADES_KEY], the
// part of the Reverse Charades list the board tiles didn't get (a pack tile
// with no words of its own shares this list and its place).
const SideCharades: React.FC<MinigameProps> = ({ isAdmin, gameState, sendGameStateToServer }) => {
  const list = gameState.gameData.charades?.[SIDE_CHARADES_KEY];
  return (
    <TurnWordGame
      isAdmin={isAdmin}
      title={list?.category ?? "Reverse Charades"}
      words={list?.words ?? []}
      state={gameState.sideCharades}
      onChange={(sideCharades) => sendGameStateToServer({ ...gameState, sideCharades })}
      teams={gameState.teams}
      wordOnTv
    />
  );
};

export default SideCharades;
