import React from "react";
import { MINIGAMES, MinigameId } from "../shared/minigames";
import { GameState } from "../shared/types";
import Catchphrase from "./Catchphrase";
import SideCharades from "./SideCharades";

interface MinigameViewProps {
  id: MinigameId;
  isAdmin: boolean;
  gameState: GameState;
  sendGameStateToServer: (gameState: GameState) => void;
}

// A minigame (shared/minigames.ts) on the host page or the TV. Each one shows
// its own scores, so the board's scoreboard is hidden meanwhile.
const MinigameView: React.FC<MinigameViewProps> = ({ id, isAdmin, gameState, sendGameStateToServer }) => {
  switch (id) {
    case "charades":
      return <SideCharades isAdmin={isAdmin} gameState={gameState} sendGameStateToServer={sendGameStateToServer} />;
    case "catchphrase":
      return <Catchphrase isAdmin={isAdmin} gameState={gameState} sendGameStateToServer={sendGameStateToServer} />;
  }
};

// On the host's Minigames tab: which minigame is on (the TV follows).
export const MinigamePicker: React.FC<{ value: MinigameId; onPick: (id: MinigameId) => void }> = ({
  value,
  onPick,
}) => (
  <label className="inline-flex items-center gap-2 text-sm">
    <span className="font-semibold text-gray-700">Minigame</span>
    <select
      aria-label="Minigame"
      value={value}
      onChange={(e) => onPick(e.target.value as MinigameId)}
      className="rounded border bg-white px-2 py-1.5"
    >
      {MINIGAMES.map((game) => (
        <option key={game.id} value={game.id}>
          {game.label}
        </option>
      ))}
    </select>
  </label>
);

export default MinigameView;
