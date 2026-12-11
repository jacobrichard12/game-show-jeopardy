import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { SandboxPack } from "../shared/types";
import SandboxDemo from "./SandboxDemo";

jest.mock("react-youtube", () => ({ __esModule: true, default: () => null }));
// The demo embeds the real host page and TV screen, which import the router.
jest.mock("react-router-dom", () => ({ useParams: () => ({}), useNavigate: () => () => {} }), { virtual: true });

// Plays the server: lists packs, answers sandboxPack.
const listeners: Record<string, (data: any) => void> = {};
const mockEmitted: [string, any][] = [];
const mockSocket = {
  on: (event: string, fn: (data: any) => void) => {
    listeners[event] = fn;
  },
  off: () => {},
  emit: (event: string, data: any) => {
    mockEmitted.push([event, data]);
  },
};
jest.mock("./SocketContext", () => ({
  useOptionalSocket: () => mockSocket,
  useSocket: () => mockSocket,
}));

const pack: SandboxPack = {
  id: "night",
  name: "Night",
  gameData: { charades: { side: { category: "Reverse Charades", words: ["Halo"] } } } as any,
  board: [
    { id: "custom", label: "Main", columns: [{ title: "Head to Head", game: "head" }], values: [100, 200, 300, 400, 500] },
    { id: "custom-2", label: "Reverse Charades", columns: [], sideGame: "charades" },
  ],
  titleScreen: { title: "Night Games", subtitle: "Welcome!" },
  hideJoinCode: true,
  noDoubleJeopardy: true,
};

const tv = () => screen.getByLabelText("TV display");
const host = () => screen.getByText("Host panel").closest("section") as HTMLElement;

beforeEach(() => {
  mockEmitted.length = 0;
  window.sessionStorage.setItem("sandboxAdminToken", "secret");
  window.HTMLMediaElement.prototype.play = jest.fn(() => Promise.resolve()) as any;
  window.HTMLMediaElement.prototype.pause = jest.fn();
});

describe("Sandbox whole-game demo", () => {
  it("plays a pack through on the real host page and TV: title, start, board, pause, restart", () => {
    render(<SandboxDemo />);
    act(() => listeners.packList({ packs: [{ id: "night", name: "Night" }] }));
    act(() => {
      fireEvent.change(screen.getByLabelText("Content"), { target: { value: "night" } });
    });
    expect(mockEmitted).toContainEqual(["sandboxPack", { adminToken: "secret", packId: "night" }]);
    act(() => listeners.sandboxPackResult({ ok: true, pack }));

    // The pack's lobby, without the join code on the TV.
    expect(within(tv()).getByRole("heading", { name: "Night Games" })).toBeInTheDocument();
    expect(within(tv()).queryByText("DEMO")).toBeNull();
    // No Game setup (that needs a room), but Start Game.
    expect(within(host()).queryByRole("button", { name: /Game setup/ })).toBeNull();
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Start Game" }));
    });

    // Both screens move to the board. The pack's side-game page isn't a
    // tab of its own: Reverse Charades is on the Minigames tab.
    expect(within(host()).queryByRole("button", { name: "Reverse Charades" })).toBeNull();
    expect(within(tv()).getAllByText("Head to Head").length).toBeGreaterThan(0);

    // The Minigames tab: host and TV switch to the first minigame; the
    // board's tab goes back.
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Minigames" }));
    });
    expect(within(host()).getByRole("heading", { name: "Host Page - Minigames" })).toBeInTheDocument();
    expect(within(host()).getByLabelText("Minigame")).toHaveValue("charades");
    expect(within(tv()).getByText("Get ready…")).toBeInTheDocument();
    expect(within(tv()).queryByText("Head to Head")).toBeNull();
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Main" }));
    });
    expect(within(tv()).getAllByText("Head to Head").length).toBeGreaterThan(0);

    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: /Pause game/ }));
    });
    expect(within(tv()).getByText("We'll be right back!")).toBeInTheDocument();

    // Restart: back to the lobby.
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Restart game/ }));
    });
    expect(within(tv()).getByRole("heading", { name: "Night Games" })).toBeInTheDocument();
  });

  it("runs on sample content without a pack, and team count starts over", () => {
    render(<SandboxDemo />);
    expect(within(tv()).getByRole("heading", { name: "Game Show Jeopardy" })).toBeInTheDocument();
    act(() => {
      fireEvent.change(screen.getByLabelText("Team count"), { target: { value: "3" } });
    });
    expect(within(tv()).getByText("Team C")).toBeInTheDocument();
  });

  it("starts on sample content, and can load real game content from the server", () => {
    render(<SandboxDemo />);
    expect(screen.getByLabelText("Content")).toHaveValue("");
    expect(screen.getByText(/Sample content ·/)).toBeInTheDocument();

    act(() => {
      fireEvent.change(screen.getByLabelText("Content"), { target: { value: "__real__" } });
    });
    expect(mockEmitted).toContainEqual(["sandboxRealContent", { adminToken: "secret" }]);
    const realData = { feud: { 100: { prompt: "A real survey", answers: [] } } };
    act(() => listeners.sandboxRealContentResult({ ok: true, gameData: realData }));
    expect(screen.getByLabelText("Content")).toHaveValue("__real__");
    expect(screen.getByText(/Real game content ·/)).toBeInTheDocument();

    // Back to the samples.
    act(() => {
      fireEvent.change(screen.getByLabelText("Content"), { target: { value: "" } });
    });
    expect(screen.getByText(/Sample content ·/)).toBeInTheDocument();
  });

  it("opens a Head to Head tile the bank dealt Scavenger Sprint as that game, with its own item", () => {
    render(<SandboxDemo />);
    act(() => {
      fireEvent.change(screen.getByLabelText("Content"), { target: { value: "__real__" } });
    });
    const realData = {
      feud: {},
      minute: {},
      millionaire: {},
      head: {},
      headGames: { "100": "scavenger" },
      scavenger: { 100: { item: "Column item" }, "head:100": { item: "Head to Head item" } },
    };
    act(() => listeners.sandboxRealContentResult({ ok: true, gameData: realData }));
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Start Game" }));
    });
    act(() => {
      fireEvent.click(host().querySelector('[data-tile="head-100"]') as HTMLElement);
    });
    // The host sees the Scavenger Sprint item for this tile, not the column's.
    expect(host().textContent).toMatch(/Up next: Scavenger Sprint: Head to Head item/);
    expect(host().textContent).not.toMatch(/Column item/);
    expect(within(tv()).getAllByText(/Head to Head/).length).toBeGreaterThan(0);
  });

  it("explains when real content is refused", () => {
    render(<SandboxDemo />);
    act(() => {
      fireEvent.change(screen.getByLabelText("Content"), { target: { value: "__real__" } });
    });
    act(() => listeners.sandboxRealContentResult({ ok: false, reason: "Invalid host token." }));
    expect(screen.getByText("Invalid host token.")).toBeInTheDocument();
    expect(screen.getByLabelText("Content")).toHaveValue("");
  });

  it("changes the board theme mid-game from the host's Settings, and the Theme picker follows", () => {
    render(<SandboxDemo />);
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Start Game" }));
    });
    expect(document.documentElement.getAttribute("data-theme")).toBeNull();

    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: /Settings/ }));
    });
    const themes = within(host()).getByRole("group", { name: "Board theme" });
    act(() => {
      fireEvent.click(within(themes).getByRole("button", { name: /Neon/ }));
    });
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Save" }));
    });

    expect(document.documentElement.getAttribute("data-theme")).toBe("neon");
    expect(screen.getByLabelText("Theme")).toHaveValue("neon");
  });

  it("switches minigames with the selector on the Minigames tab, and reopens the last one", () => {
    render(<SandboxDemo />);
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Start Game" }));
    });
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Minigames" }));
    });
    act(() => {
      fireEvent.change(within(host()).getByLabelText("Minigame"), { target: { value: "catchphrase" } });
    });
    expect(within(tv()).getByText("Catchphrase")).toBeInTheDocument();
    // Board and back: the tab reopens Catchphrase.
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Classic Games" }));
    });
    expect(within(tv()).queryByText("Catchphrase")).toBeNull();
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Minigames" }));
    });
    expect(within(host()).getByLabelText("Minigame")).toHaveValue("catchphrase");
    act(() => {
      fireEvent.click(within(host()).getByRole("button", { name: "Start Team A's turn" }));
    });
    expect(within(host()).getByLabelText("Current word")).toHaveTextContent(/Sample phrase/);
    expect(within(tv()).queryByLabelText("Current word")).toBeNull();
    expect(within(tv()).getByText("Describe it, don't say it!")).toBeInTheDocument();
  });
});
