import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { createDefaultTeams, GameName, GameState, SIDE_CHARADES_KEY } from "../shared/types";
import Catchphrase from "./Catchphrase";

const base = (overrides: Partial<GameState> = {}): GameState =>
  ({
    started: true,
    teams: createDefaultTeams(2),
    currentGame: { gameName: GameName.BOARD, gameTitle: "", value: 0, questionState: { promptVisible: false } },
    isDoubleJeopardy: false,
    answered: {},
    doubleJeopardyAnswered: {},
    gameData: { catchphrase: { [SIDE_CHARADES_KEY]: { words: ["Fire truck", "Pancake", "Lighthouse"] } } },
    minigame: "catchphrase",
    ...overrides,
  } as unknown as GameState);

describe("Catchphrase", () => {
  it("shows the word to the host (the describer) but never on the TV", () => {
    const sent: GameState[] = [];
    const host = render(<Catchphrase isAdmin gameState={base()} sendGameStateToServer={(gs) => sent.push(gs)} />);
    expect(screen.getByLabelText("Current word")).toHaveTextContent("Fire truck");
    fireEvent.click(screen.getByRole("button", { name: "Start Team A's turn" }));
    const live = sent[sent.length - 1];
    host.unmount();

    render(<Catchphrase isAdmin={false} gameState={live} sendGameStateToServer={() => {}} />);
    expect(screen.queryByLabelText("Current word")).toBeNull();
    expect(screen.queryByText("Fire truck")).toBeNull();
    expect(screen.getByText("Describe it, don't say it!")).toBeInTheDocument();
    expect(screen.getByText(/Up now:/)).toHaveTextContent("Team A");
  });

  it("keeps running totals in its own state, apart from Reverse Charades", () => {
    const sent: GameState[] = [];
    let state = base();
    const { rerender } = render(<Catchphrase isAdmin gameState={state} sendGameStateToServer={(gs) => sent.push(gs)} />);
    const press = (name: string | RegExp) => {
      fireEvent.click(screen.getByRole("button", { name }));
      state = sent[sent.length - 1];
      rerender(<Catchphrase isAdmin gameState={state} sendGameStateToServer={(gs) => sent.push(gs)} />);
    };
    press("Start Team A's turn");
    press(/Got it/);
    press(/Got it/);
    press("End turn");
    press("Start Team B's turn");
    press(/Got it/);
    press("End turn");
    expect(state.catchphrase).toMatchObject({ totals: { "team-1": 2, "team-2": 1 }, turns: 2 });
    expect(state.sideCharades).toBeUndefined();
  });

  it("says so when there are no words yet", () => {
    render(<Catchphrase isAdmin gameState={base({ gameData: {} as any })} sendGameStateToServer={() => {}} />);
    expect(screen.getByText("No words for this minigame yet.")).toBeInTheDocument();
  });
});
