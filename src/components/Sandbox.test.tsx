import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import partyGames from "../data/sandbox/party.json";
import { ALPHABET } from "../shared/partyGames";
import { buildSlotBank, DifficultyBank } from "../shared/slots";
import { GameName, getGameTitle } from "../shared/types";
import Sandbox from "./Sandbox";

// The Minute game embeds a YouTube player; don't load the real iframe API.
jest.mock("react-youtube", () => ({ __esModule: true, default: () => null }));
// The sandbox embeds the real host page and TV screen, which import the router.
jest.mock("react-router-dom", () => ({ useParams: () => ({}), useNavigate: () => () => {} }), { virtual: true });

// user-event v13 ships its own copy of @testing-library/dom, separate from the
// one React Testing Library configures, so its events aren't wrapped in act()
// automatically. Wrap them here so React flushes before each assertion.
const click = (el: HTMLElement) => {
  act(() => {
    userEvent.click(el);
  });
};
const type = (el: HTMLElement, text: string) => {
  act(() => {
    userEvent.type(el, text);
  });
};
const select = (el: HTMLElement, value: string) => {
  act(() => {
    userEvent.selectOptions(el, value);
  });
};

const tv = () => screen.getByLabelText("TV display");
const host = () => screen.getByText("Host panel").closest("section") as HTMLElement;
const chooseGame = (title: string) => select(screen.getByLabelText("Game mode"), title);
const revealToTv = () => click(screen.getByRole("button", { name: /Next \(reveal to TV\)/ }));

// Sources of every sound played, in order (asset imports are file names in
// tests, e.g. "http://localhost/yay.mp3").
let played: string[] = [];
const playedSince = (from: number) => played.slice(from);

beforeEach(() => {
  played = [];
  // jsdom doesn't implement media playback; the games play sounds on the TV.
  window.HTMLMediaElement.prototype.play = jest.fn(function (this: HTMLMediaElement) {
    played.push(this.src);
    return Promise.resolve();
  }) as any;
  window.HTMLMediaElement.prototype.pause = jest.fn();
});

const HAPPY = /(yay|winning\d)\./;
const SAD = /(oof|losing\d)\./;

describe("Sandbox", () => {
  it("starts on Guess That Word with a host panel and a TV, hidden until 'Next'", () => {
    render(<Sandbox />);
    expect(screen.getByText("Host panel")).toBeInTheDocument();
    expect(screen.getByText("TV display")).toBeInTheDocument();
    expect(within(tv()).getByText(/The challenge will be revealed soon/)).toBeInTheDocument();

    revealToTv();
    expect(within(tv()).queryByText(/revealed soon/)).not.toBeInTheDocument();
  });

  it("can show just the host or just the TV", () => {
    render(<Sandbox />);
    click(screen.getByRole("button", { name: "TV only" }));
    expect(screen.queryByText("Host panel")).not.toBeInTheDocument();
    expect(screen.getByLabelText("TV display")).toBeInTheDocument();
    click(screen.getByRole("button", { name: "Host only" }));
    expect(screen.getByText("Host panel")).toBeInTheDocument();
    expect(screen.queryByLabelText("TV display")).not.toBeInTheDocument();
  });

  it("shows the question slot in the state panel", () => {
    render(<Sandbox />);
    click(screen.getByRole("button", { name: /Show game state/ }));
    expect(screen.getByText(/"slot": 100/)).toBeInTheDocument();
    click(screen.getByLabelText("Double Jeopardy"));
    // A 100 tile in Double Jeopardy is worth 200 and uses the twin slot (200/2+1).
    expect(screen.getByText(/"slot": 101/)).toBeInTheDocument();
  });

  describe("Wheel Puzzle", () => {
    it("host taps letters; both screens mark them used and the TV can't tap", () => {
      render(<Sandbox />);
      revealToTv();

      const [hostA, tvA] = screen.getAllByRole("button", { name: "Guess A" });
      expect(hostA).toBeEnabled();
      expect(tvA).toBeDisabled();

      click(hostA);
      screen.getAllByRole("button", { name: "Guess A" }).forEach((b) => expect(b).toBeDisabled());
    });

    it("passes the turn on a miss but keeps it on a hit", () => {
      // Pin the shuffle so the puzzle in the 100 slot is known ahead of time.
      const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
      try {
        const { phrase } = buildSlotBank(
          partyGames.wheel as unknown as DifficultyBank<{ phrase: string }>
        )[100];
        const hitLetter = ALPHABET.find((l) => phrase.includes(l))!;
        const missLetter = ALPHABET.find((l) => !phrase.includes(l))!;

        render(<Sandbox />);
        revealToTv();
        click(screen.getByRole("button", { name: /Show game state/ }));
        expect(screen.getByText(/"whoseTurn": "team-1"/)).toBeInTheDocument();

        // A hit keeps the turn with the same team...
        click(screen.getAllByRole("button", { name: `Guess ${hitLetter}` })[0]);
        expect(screen.getByText(/"whoseTurn": "team-1"/)).toBeInTheDocument();

        // ...a miss passes it on.
        click(screen.getAllByRole("button", { name: `Guess ${missLetter}` })[0]);
        expect(screen.getByText(/"whoseTurn": "team-2"/)).toBeInTheDocument();
      } finally {
        random.mockRestore();
      }
    });

    it("plays the puzzle-display sting once when the puzzle appears on the TV", () => {
      render(<Sandbox />);
      expect(played).toEqual([]);
      revealToTv();
      expect(played).toEqual([expect.stringMatching(/puzzle-display/)]);
    });

    it("'Reveal puzzle' finishes it with a cheer on the TV", () => {
      render(<Sandbox />);
      revealToTv();
      const before = played.length;
      click(screen.getByRole("button", { name: "Reveal puzzle" }));
      expect(within(tv()).getByText("Solved!")).toBeInTheDocument();
      expect(playedSince(before)).toEqual([expect.stringMatching(HAPPY)]);
    });

    it("'Wrong guess' flashes an X with a buzzer on the TV and passes the turn", () => {
      render(<Sandbox />);
      revealToTv();
      click(screen.getByRole("button", { name: /Show game state/ }));
      expect(screen.queryByRole("img", { name: "Wrong" })).not.toBeInTheDocument();

      const before = played.length;
      click(screen.getByRole("button", { name: /Wrong guess/ }));
      // The X is portaled to <body> (so the TV's scaling can't trap it). Only
      // the TV flashes one; the host panel doesn't.
      expect(screen.getAllByRole("img", { name: "Wrong" })).toHaveLength(1);
      expect(playedSince(before)).toEqual([expect.stringMatching(/buzzer/)]);
      expect(screen.getByText(/"whoseTurn": "team-2"/)).toBeInTheDocument();
    });
  });

  describe("Act / Draw / Describe", () => {
    it("shows the secret word only to the host until revealed", () => {
      render(<Sandbox />);
      chooseGame("Act, Draw, Describe");
      revealToTv();

      expect(screen.getByText(/Secret word \(host only\)/)).toBeInTheDocument();
      expect(within(tv()).queryByText(/The word was/)).not.toBeInTheDocument();
      expect(within(tv()).getByLabelText("Time remaining")).toHaveTextContent(/^[01]:\d\d$/);

      click(screen.getByRole("button", { name: "Show word on TV" }));
      expect(within(tv()).getByText(/The word was/)).toBeInTheDocument();
    });

    it("the host can start the clock", () => {
      render(<Sandbox />);
      chooseGame("Act, Draw, Describe");
      revealToTv();
      click(screen.getByRole("button", { name: /Start clock/ }));
      expect(screen.getByRole("button", { name: /Pause clock/ })).toBeInTheDocument();
    });
  });

  describe("Scavenger Sprint", () => {
    it("hides the item until the host shows it; no clock", () => {
      render(<Sandbox />);
      chooseGame("Scavenger Sprint");
      revealToTv();
      expect(within(tv()).getByText(/Find it and bring it to the host/)).toBeInTheDocument();
      expect(within(tv()).getByText("Get ready…")).toBeInTheDocument();
      expect(screen.getByText("Item (host only)")).toBeInTheDocument();
      // No countdown anywhere (owner, 2026-10-01): first team to bring it wins.
      expect(screen.queryByLabelText("Time remaining")).toBeNull();
      expect(screen.queryByRole("button", { name: /clock/i })).toBeNull();

      const before = played.length;
      click(screen.getByRole("button", { name: "Show item" }));
      // The orchestra hit plays once, on the TV.
      expect(playedSince(before)).toEqual([expect.stringMatching(/reveal-hit/)]);
      expect(within(tv()).queryByText("Get ready…")).not.toBeInTheDocument();
      expect(screen.getByText("On the TV now")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Show item" })).toBeDisabled();
      expect(screen.queryByLabelText("Time remaining")).toBeNull();
    });
  });

  describe("Countdown clock", () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it("the host can change the seconds; the TV shows Time's up with a buzzer at zero", () => {
      jest.useFakeTimers();
      render(<Sandbox />);
      chooseGame("Act, Draw, Describe");
      revealToTv();

      const seconds = screen.getByLabelText("Clock seconds");
      act(() => {
        userEvent.clear(seconds);
      });
      type(seconds, "90");
      click(screen.getByRole("button", { name: "Set seconds" }));
      expect(within(tv()).getByLabelText("Time remaining")).toHaveTextContent("1:30");

      act(() => {
        userEvent.clear(seconds);
      });
      type(seconds, "5");
      click(screen.getByRole("button", { name: "Set seconds" }));
      expect(within(tv()).getByLabelText("Time remaining")).toHaveTextContent("0:05");

      click(screen.getByRole("button", { name: /Start clock/ }));
      // The seconds box is locked while the clock runs.
      expect(screen.getByLabelText("Clock seconds")).toBeDisabled();
      const before = played.length;
      // One second at a time, so each second renders (and sounds) on its own.
      for (let i = 0; i < 6; i++) {
        act(() => {
          jest.advanceTimersByTime(1000);
        });
      }
      expect(within(tv()).getByText("Time's up!")).toBeInTheDocument();
      const sounds = playedSince(before);
      // A tick (not the answer ding) for each of the last seconds, then the buzzer.
      expect(sounds.filter((src) => /tick/.test(src)).length).toBeGreaterThanOrEqual(4);
      expect(sounds.filter((src) => /yes-ding/.test(src))).toHaveLength(0);
      expect(sounds.filter((src) => /buzzer/.test(src))).toHaveLength(1);
    });
  });

  describe("Closest Wins", () => {
    it("locks guesses, reveals, names the closest team, and awards the tile", () => {
      render(<Sandbox />);
      chooseGame("Closest Wins");
      revealToTv();

      // Everything shows "thinking" until locked in, and nothing is revealed yet.
      expect(within(tv()).getAllByText("thinking…")).toHaveLength(2);
      expect(screen.getByRole("button", { name: "Reveal answer" })).toBeDisabled();

      // 0 and 1 are both at-or-under every answer in the bank, so 1 is always closer.
      type(screen.getByLabelText("Team A guess"), "0");
      click(screen.getByRole("button", { name: "Lock in Team A" }));
      type(screen.getByLabelText("Team B guess"), "1");
      click(screen.getByRole("button", { name: "Lock in Team B" }));
      expect(within(tv()).getAllByText(/Locked in/)).toHaveLength(2);

      const before = played.length;
      click(screen.getByRole("button", { name: "Reveal answer" }));
      expect(within(tv()).getByText("Winner: Team B")).toBeInTheDocument();
      expect(playedSince(before)).toEqual([expect.stringMatching(HAPPY)]);

      // Award the tile to the winner with the normal points button.
      click(screen.getByRole("button", { name: /Add 100 points to Team B/ }));
      expect(within(tv()).getByText("100")).toBeInTheDocument();
    });

    it("lets the host change a locked guess", () => {
      render(<Sandbox />);
      chooseGame("Closest Wins");
      revealToTv();
      type(screen.getByLabelText("Team A guess"), "5");
      click(screen.getByRole("button", { name: "Lock in Team A" }));
      click(screen.getByRole("button", { name: "Change Team A" }));
      expect(screen.getByLabelText("Team A guess")).toHaveValue("5");
    });
  });

  describe("Put It In Order", () => {
    // Pins the shuffle so the puzzle in the 100 slot (and its order) is known.
    const withOrderPuzzle = (run: (items: string[]) => void) => {
      const random = jest.spyOn(Math, "random").mockReturnValue(0.5);
      try {
        const { items } = buildSlotBank(
          partyGames.order as unknown as DifficultyBank<{ items: string[] }>
        )[100];
        render(<Sandbox />);
        chooseGame("Put It In Order");
        revealToTv();
        run(items);
      } finally {
        random.mockRestore();
      }
    };
    const tvAnswer = () => within(tv()).getByRole("list", { name: "Team's answer" });
    // What a TV answer slot shows, ignoring the invisible sizer text.
    const tvSlotText = (n: number) => {
      const clone = within(tvAnswer()).getAllByRole("listitem")[n - 1].cloneNode(true) as HTMLElement;
      clone.querySelectorAll("[aria-hidden='true']").forEach((el) => el.remove());
      return clone.textContent;
    };
    // The letter an item carries in the scrambled list, read off the TV.
    const labelOf = (item: string) =>
      within(tv()).getByText(item, { selector: "li" }).firstChild!.textContent;
    const slot = (n: number) => screen.getByRole("button", { name: new RegExp(`^Slot ${n}:`) });
    const pick = (item: string) => screen.getByRole("button", { name: `Pick ${item}` });
    const place = (item: string, n: number) => {
      click(pick(item));
      click(slot(n));
    };
    const tvStatus = () => within(tv()).getByRole("status");

    it("two columns; Reveal all replaces the team's answer with the correct order", () => {
      withOrderPuzzle((items) => {
        expect(within(tv()).getByText("Scrambled")).toBeInTheDocument();
        expect(within(tv()).getByText(/Playing:/)).toHaveTextContent("Playing: Team A");
        // No separate correct-order column, and no step-by-step reveal.
        expect(within(tv()).queryByText("Correct order")).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Reveal next" })).not.toBeInTheDocument();
        // The host (only) sees the answer key as scrambled-list letters.
        expect(within(host()).getByText(/^Answer:/)).toHaveTextContent(
          `Answer: ${items.map((item) => labelOf(item)).join(" ")}`
        );
        expect(within(tv()).queryByText(/^Answer:/)).not.toBeInTheDocument();

        // The team's (wrong) answer, then Reveal all overrides it.
        [...items].reverse().forEach((item, i) => place(item, i + 1));
        const before = played.length;
        click(screen.getByRole("button", { name: "Reveal all" }));
        expect(playedSince(before)).toEqual([expect.stringMatching(/yes-ding/)]);
        expect(within(tv()).getByText("Correct order")).toBeInTheDocument();
        items.forEach((item, i) => expect(tvSlotText(i + 1)).toBe(`${i + 1}.${labelOf(item)}${item}`));
        within(tvAnswer())
          .getAllByRole("listitem")
          .forEach((li) => expect(li).toHaveClass("bg-emerald-700"));
        expect(tvStatus()).toHaveTextContent("The correct order");

        // Locked until Reset round.
        expect(screen.getByRole("button", { name: "Check answer" })).toBeDisabled();
        expect(slot(1)).toBeDisabled();
        click(screen.getByRole("button", { name: "Reset round" }));
        expect(slot(1)).toHaveAccessibleName("Slot 1: empty");
        expect(within(tv()).queryByText("Correct order")).not.toBeInTheDocument();
      });
    });

    it("the host clicks items into slots and the TV fills in live", () => {
      withOrderPuzzle((items) => {
        const checkButton = screen.getByRole("button", { name: "Check answer" });
        expect(checkButton).toBeDisabled();
        expect(within(tvAnswer()).getAllByRole("listitem")).toHaveLength(items.length);
        expect(tvSlotText(1)).toBe("1.—");

        place(items[0], 1);
        expect(slot(1)).toHaveAccessibleName(`Slot 1: ${items[0]}`);
        expect(tvSlotText(1)).toBe(`1.${labelOf(items[0])}${items[0]}`);

        // Moving it to another slot empties the first.
        click(slot(1));
        click(slot(2));
        expect(slot(1)).toHaveAccessibleName("Slot 1: empty");
        expect(tvSlotText(2)).toBe(`2.${labelOf(items[0])}${items[0]}`);

        // Removing sends it back to the pool.
        click(screen.getByRole("button", { name: `Remove ${items[0]}` }));
        expect(tvSlotText(2)).toBe("2.—");
      });
    });

    it("Check answer marks the slots and plays a sad sound, then a cheer once fixed", () => {
      withOrderPuzzle((items) => {
        // Swap the first two: everything else is right.
        items.forEach((item, i) => place(item, i === 0 ? 2 : i === 1 ? 1 : i + 1));
        const checkButton = screen.getByRole("button", { name: "Check answer" });
        expect(checkButton).toBeEnabled();

        let before = played.length;
        click(checkButton);
        expect(tvStatus()).toHaveTextContent(
          `Not quite: ${items.length - 2} of ${items.length} in the right place`
        );
        expect(within(tvAnswer()).getAllByRole("listitem")[0]).toHaveClass("bg-red-700");
        expect(within(tvAnswer()).getAllByRole("listitem")[2]).toHaveClass("bg-emerald-700");
        expect(playedSince(before)).toEqual([expect.stringMatching(SAD)]);

        // Checking again replays the sound.
        before = played.length;
        click(checkButton);
        expect(playedSince(before)).toEqual([expect.stringMatching(SAD)]);

        // Editing clears the result.
        click(slot(1));
        click(slot(2));
        expect(tvStatus().textContent?.trim()).toBe("");
        expect(within(tvAnswer()).getAllByRole("listitem")[0]).toHaveClass("bg-tile");

        before = played.length;
        click(checkButton);
        expect(tvStatus()).toHaveTextContent("Correct!");
        expect(playedSince(before)).toEqual([expect.stringMatching(HAPPY)]);

        // Reset round clears the answer and the result.
        click(screen.getByRole("button", { name: "Reset round" }));
        expect(tvStatus().textContent?.trim()).toBe("");
        expect(slot(1)).toHaveAccessibleName("Slot 1: empty");
        expect(screen.getByRole("button", { name: "Check answer" })).toBeDisabled();
      });
    });

    it("the host can drag items into slots and back to the pool", () => {
      withOrderPuzzle((items) => {
        const drag = (from: HTMLElement, to: HTMLElement) => {
          fireEvent.dragStart(from);
          fireEvent.dragOver(to);
          fireEvent.drop(to);
          fireEvent.dragEnd(from);
        };
        drag(pick(items[0]), slot(3));
        expect(tvSlotText(3)).toBe(`3.${labelOf(items[0])}${items[0]}`);

        // Slot to slot swaps.
        drag(pick(items[1]), slot(1));
        drag(slot(3), slot(1));
        expect(slot(1)).toHaveAccessibleName(`Slot 1: ${items[0]}`);
        expect(slot(3)).toHaveAccessibleName(`Slot 3: ${items[1]}`);

        // Dragging onto the scrambled list takes it back out.
        drag(slot(1), pick(items[2]));
        expect(slot(1)).toHaveAccessibleName("Slot 1: empty");
      });
    });
  });

  describe("Reverse Charades", () => {
    it("the picking team plays to the tile's target; a miss lets another team steal", () => {
      render(<Sandbox />);
      chooseGame("Reverse Charades");
      revealToTv();

      // $100 needs 3 words. Before any turn the TV shows no word.
      expect(within(tv()).getByText(/to win/)).toHaveTextContent("Get 3 words to win");
      expect(within(tv()).getByText("Get ready…")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Got it/ })).toBeDisabled();

      click(screen.getByRole("button", { name: "Start Team A's turn" }));
      expect(within(tv()).getByText(/Up now:/)).toHaveTextContent("Team A");
      // No clock of its own: the host uses Toggle Timer.
      expect(screen.queryByRole("button", { name: /Pause clock/ })).toBeNull();
      const firstWord = within(tv()).getByLabelText("Current word").textContent!;
      expect(firstWord.length).toBeGreaterThan(0);

      let before = played.length;
      click(screen.getByRole("button", { name: /Got it/ }));
      expect(playedSince(before)).toEqual([expect.stringMatching(/yes-ding/)]);
      click(screen.getByRole("button", { name: "Skip" }));
      click(screen.getByRole("button", { name: /Got it/ }));
      expect(within(tv()).getByText("2 / 3")).toBeInTheDocument();
      expect(within(tv()).getByLabelText("Current word")).not.toHaveTextContent(firstWord);

      // Time's up short of the target: the TV hides the word, others can steal.
      click(screen.getByRole("button", { name: "End turn" }));
      expect(within(tv()).queryByLabelText("Current word")).toBeNull();
      expect(within(tv()).getByText("So close! Steal?")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Redo Team A's turn" })).toBeInTheDocument();

      click(screen.getByRole("button", { name: "Steal: Team B's turn" }));
      expect(within(tv()).getByText(/Up now:/)).toHaveTextContent("Team B");
      expect(within(tv()).getByText("0 / 3")).toBeInTheDocument();

      // Reaching the target ends the turn with a cheer.
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: /Got it/ }));
      before = played.length;
      click(screen.getByRole("button", { name: /Got it/ }));
      expect(playedSince(before)).toEqual(
        expect.arrayContaining([expect.stringMatching(/yes-ding/), expect.stringMatching(HAPPY)])
      );
      expect(within(tv()).getByRole("status")).toHaveTextContent("Team B made it!");
      expect(within(tv()).getByText("3 / 3 ✓")).toBeInTheDocument();
      expect(within(tv()).queryByLabelText("Current word")).toBeNull();
      expect(screen.getByRole("button", { name: /Got it/ })).toBeDisabled();
    });

    it("the Reverse Charades minigame plays back and forth, with running totals and no target", () => {
      render(<Sandbox />);
      chooseGame("Reverse Charades minigame");
      const teamRow = (name: string) => within(tv()).getByText(name).closest("li")!;

      click(screen.getByRole("button", { name: "Start Team A's turn" }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: /Got it/ }));
      // No target: four words don't end the turn.
      expect(screen.getByRole("button", { name: "End turn" })).toBeEnabled();
      click(screen.getByRole("button", { name: "End turn" }));

      click(screen.getByRole("button", { name: "Start Team B's turn" }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: "End turn" }));
      click(screen.getByRole("button", { name: "Start Team A's turn" }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: "End turn" }));

      // Totals carry over across turns.
      expect(teamRow("Team A")).toHaveTextContent("5 words");
      expect(teamRow("Team B")).toHaveTextContent("1 word");
      expect(within(tv()).queryByText(/to win/)).toBeNull();
    });

    it("a Catchphrase tile: every team plays, the word stays off the TV, most words wins", () => {
      render(<Sandbox />);
      chooseGame("Catchphrase");
      revealToTv();
      expect(within(tv()).getByText(/most words wins/)).toBeInTheDocument();

      click(screen.getByRole("button", { name: "Start Team A's turn" }));
      expect(within(host()).getByLabelText("Current word")).toBeInTheDocument();
      expect(within(tv()).queryByLabelText("Current word")).toBeNull();
      expect(within(tv()).getByText("Describe it, don't say it!")).toBeInTheDocument();
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: /Got it/ }));
      // No target: the turn keeps going until End turn.
      expect(screen.getByRole("button", { name: "End turn" })).toBeEnabled();
      click(screen.getByRole("button", { name: "End turn" }));

      click(screen.getByRole("button", { name: "Start Team B's turn" }));
      click(screen.getByRole("button", { name: /Got it/ }));
      click(screen.getByRole("button", { name: "End turn" }));
      expect(within(tv()).getByRole("status")).toHaveTextContent("Team A wins!");
    });

    it("a Double Jeopardy tile has the same target as its row", () => {
      render(<Sandbox />);
      chooseGame("Reverse Charades");
      act(() => {
        fireEvent.click(screen.getByLabelText("Double Jeopardy"));
      });
      revealToTv();
      expect(within(tv()).getByText(/to win/)).toHaveTextContent("Get 3 words to win");
    });
  });

  describe("Reverse Charades word box", () => {
    it("keeps one size for the whole tile, so the host's buttons never move", () => {
      render(<Sandbox />);
      chooseGame("Reverse Charades");
      revealToTv();
      click(screen.getByRole("button", { name: "Start Team A's turn" }));

      // The box is sized by a hidden copy of the tile's longest word.
      const hostBox = () => within(host()).getByLabelText("Current word").parentElement!;
      const sizer = () => hostBox().querySelector('[aria-hidden="true"]')!.textContent!;
      const first = sizer();
      for (let i = 0; i < 5; i++) {
        const shown = within(host()).getByLabelText("Current word").textContent!;
        expect(sizer()).toBe(first);
        expect(first.length).toBeGreaterThanOrEqual(shown.length);
        click(screen.getByRole("button", { name: "Skip" }));
      }
    });
  });

  describe("Family Feud (original game)", () => {
    it("host reveals an answer and the TV shows it", () => {
      render(<Sandbox />);
      chooseGame("Family Feud");
      revealToTv();

      const tvItems = () => within(tv()).getAllByRole("listitem");
      // What the TV shows: the layer that isn't invisible.
      const shown = (item: HTMLElement) =>
        Array.from(item.children)
          .filter((layer) => !layer.classList.contains("invisible"))
          .map((layer) => layer.textContent)
          .join("");
      expect(shown(tvItems()[0])).toBe("1"); // numbered chip, answer hidden
      // Both layers are always laid out, so a reveal can't change the row's
      // size (the TV scales to fit; a size change rescaled the screen).
      const before = tvItems()[0].textContent;

      click(within(host()).getAllByRole("listitem")[0]);
      expect(shown(tvItems()[0])).not.toBe("1"); // now shows the answer + points
      expect(tvItems()[0].textContent).toBe(before);
    });

    it("the host sees the prompt from the start, so showing it doesn't move the host's buttons", () => {
      render(<Sandbox />);
      chooseGame("Family Feud");
      revealToTv();
      const hostText = host().textContent;
      // On the TV the prompt holds its space but stays invisible until shown.
      const tvPrompt = tv().querySelector("p.invisible") as HTMLElement;
      expect(tvPrompt).not.toBeNull();
      const promptText = tvPrompt.textContent!;
      click(screen.getByRole("button", { name: "Show Feud Prompt" }));
      expect(host().textContent).toBe(hostText);
      expect(within(tv()).getByText(promptText)).not.toHaveClass("invisible");
    });

    it("Show Feud Prompt is recorded", () => {
      render(<Sandbox />);
      chooseGame("Family Feud");
      revealToTv();
      click(screen.getByRole("button", { name: /Show game state/ }));
      expect(screen.getByText(/"showFeudPrompt": false/)).toBeInTheDocument();
      click(screen.getByRole("button", { name: "Show Feud Prompt" }));
      expect(screen.getByText(/"showFeudPrompt": true/)).toBeInTheDocument();
    });
  });

  describe("Millionaire (original game)", () => {
    // Answer buttons are labelled "A.", "B.", ... in a leading <span>.
    const answerButton = (letter: string) =>
      Array.from(host().querySelectorAll("button")).find(
        (b) => b.firstElementChild?.textContent === `${letter}.`
      ) as HTMLElement;

    it("reveals answers one at a time, then takes the contestant's pick", () => {
      render(<Sandbox />);
      chooseGame("Who Wants To Be A Millionaire");
      revealToTv();

      const shownMarks = () => within(tv()).queryAllByText("???").filter((el) => !el.classList.contains("invisible"));
      expect(shownMarks()).toHaveLength(4);
      // The answers are laid out under the "???" from the start, so revealing
      // doesn't change the TV's layout (it scales to fit; that rescaled it).
      const tvText = tv().textContent;
      // The host already sees the answers, so revealing doesn't change the
      // host panel's text (which is what made the buttons jump).
      expect(within(host()).queryAllByText("???").filter((el) => !el.classList.contains("invisible"))).toHaveLength(0);
      const hostText = host().textContent;
      for (let i = 0; i < 4; i++) {
        click(screen.getByRole("button", { name: "Reveal Next Answer" }));
      }
      expect(shownMarks()).toHaveLength(0);
      expect(tv().textContent).toBe(tvText);
      expect(host().textContent).toBe(hostText);

      expect(screen.getByRole("button", { name: "Highlight Correct Answer" })).toBeDisabled();
      click(answerButton("A"));
      expect(screen.getByRole("button", { name: "Highlight Correct Answer" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Next Question" })).toBeEnabled();
    });

    it.each([["a team's points", /Add 100 points to Team A/], ["no points", /No One Gets Points/]])(
      "awarding %s stops the soundtrack on the TV",
      (_, buttonName) => {
        render(<Sandbox />);
        chooseGame("Who Wants To Be A Millionaire");
        revealToTv();
        expect(played).toContainEqual(expect.stringMatching(/sountrack/));
        const pause = window.HTMLMediaElement.prototype.pause as jest.Mock;
        const soundtrackPauses = () =>
          pause.mock.instances.filter((el: HTMLMediaElement) => /sountrack/.test(el.src)).length;
        const before = soundtrackPauses();

        click(screen.getByRole("button", { name: buttonName }));
        expect(soundtrackPauses()).toBeGreaterThan(before);
      }
    );
  });

  describe("Minute To Win It (original game)", () => {
    it("the host can play the video on the TV", () => {
      render(<Sandbox />);
      chooseGame("Minute To Win It");
      const before = played.length;
      revealToTv();
      // The orchestra hit plays when the challenge is revealed on the TV.
      expect(playedSince(before)).toEqual([expect.stringMatching(/reveal-hit/)]);
      expect(screen.getByText("Video on the display is paused.")).toBeInTheDocument();
      click(screen.getByRole("button", { name: /Play video/ }));
      expect(screen.getByText("Video on the display is playing.")).toBeInTheDocument();
    });

    it("has its own Show timer button", () => {
      render(<Sandbox />);
      chooseGame("Minute To Win It");
      revealToTv();
      expect(screen.getByRole("button", { name: "⏱ Show timer" })).toBeInTheDocument();
    });

    it("Show timer puts the timer on the TV, in the corner or full screen", () => {
      render(<Sandbox />);
      chooseGame("Minute To Win It");
      revealToTv();
      expect(within(tv()).queryByTestId("timer-overlay")).toBeNull();

      click(screen.getByRole("button", { name: "⏱ Show timer" }));
      expect(within(tv()).getByTestId("timer-overlay")).toBeInTheDocument();
      // The challenge stays on screen under the corner box; full screen
      // hides it (Tailwind's "hidden"; jsdom has no stylesheet to check).
      const challenge = () => within(tv()).getByRole("heading", { level: 1, name: /Sample Minute/ });
      expect(challenge().closest(".hidden")).toBeNull();

      click(screen.getByRole("button", { name: "⛶ Full-screen timer" }));
      expect(challenge().closest(".hidden")).not.toBeNull();
      click(screen.getByRole("button", { name: "⧉ Timer in corner" }));
      expect(challenge().closest(".hidden")).toBeNull();

      click(screen.getByRole("button", { name: "⏱ Hide timer" }));
      expect(within(tv()).queryByTestId("timer-overlay")).toBeNull();
    });
  });

  describe("Head To Head (original game)", () => {
    it("shows players per team, then the title once the host reveals it", () => {
      render(<Sandbox />);
      chooseGame("Head To Head");
      revealToTv();
      expect(within(tv()).getByText(/Players Per Team/)).toBeInTheDocument();

      const before = within(tv()).getAllByRole("heading", { level: 1 }).length;
      const soundsBefore = played.length;
      click(screen.getByRole("button", { name: "Show Title" }));
      expect(within(tv()).getAllByRole("heading", { level: 1 }).length).toBe(before + 1);
      // The same orchestra hit as Scavenger Sprint's reveal, once, on the TV.
      expect(playedSince(soundsBefore)).toEqual([expect.stringMatching(/reveal-hit/)]);
    });
  });

  it("No One Gets Points plays a sad sound and shows 'No points!' on the TV", () => {
    render(<Sandbox />);
    revealToTv();
    const before = played.length;
    click(screen.getByRole("button", { name: "No One Gets Points" }));
    expect(playedSince(before)).toEqual([expect.stringMatching(/losing2/)]);
    expect(screen.getByRole("img", { name: "No points" })).toHaveTextContent("No points!");
  });

  it("the divider between the panels resizes them (drag, keys, double-click)", () => {
    render(<Sandbox />);
    const divider = screen.getByRole("separator", { name: "Resize host and TV panels" });
    // Starts a quarter of the way across.
    expect(divider).toHaveAttribute("aria-valuenow", "25");

    // A 1000px-wide layout starting at x=0: dropping at x=300 → 30% host.
    const main = divider.parentElement!;
    main.getBoundingClientRect = () => ({ left: 0, width: 1000 } as DOMRect);
    // jsdom's PointerEvent has no clientX; a MouseEvent named pointermove does.
    const moveTo = (clientX: number) =>
      fireEvent(screen.getByTestId("resize-layer"), new MouseEvent("pointermove", { bubbles: true, clientX }));
    fireEvent.pointerDown(divider);
    moveTo(300);
    fireEvent.pointerUp(screen.getByTestId("resize-layer"));
    expect(divider).toHaveAttribute("aria-valuenow", "30");
    expect(screen.queryByTestId("resize-layer")).toBeNull();

    // Clamped to 20–80%.
    fireEvent.pointerDown(divider);
    moveTo(50);
    fireEvent.pointerUp(screen.getByTestId("resize-layer"));
    expect(divider).toHaveAttribute("aria-valuenow", "20");

    fireEvent.keyDown(divider, { key: "ArrowRight" });
    expect(divider).toHaveAttribute("aria-valuenow", "22");
    fireEvent.doubleClick(divider);
    expect(divider).toHaveAttribute("aria-valuenow", "25");
  });

  // Every game must have a question for every tile, in both rounds. This is
  // the guard against a bank that's too short for the board.
  it("every game has a question for every tile, with and without Double Jeopardy", () => {
    render(<Sandbox />);
    const games = Object.values(GameName).filter(
      (g) => !["board", "timer"].includes(g)
    );
    expect(games).toHaveLength(11);

    games.forEach((game) => {
      chooseGame(getGameTitle(game));
      [100, 200, 300, 400, 500].forEach((tile) => {
        select(screen.getByLabelText("Tile value"), String(tile));
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        click(screen.getByLabelText("Double Jeopardy"));
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        click(screen.getByLabelText("Double Jeopardy")); // back to normal
      });
    });
  });

  it("scores carry across games and can be reset", () => {
    render(<Sandbox />);
    revealToTv();
    click(screen.getByRole("button", { name: "Reveal puzzle" }));
    click(screen.getByRole("button", { name: /Add 100 points to Team A/ }));
    expect(within(tv()).getByText("100")).toBeInTheDocument();

    chooseGame("Scavenger Sprint");
    expect(within(tv()).getByText("100")).toBeInTheDocument();

    click(screen.getByRole("button", { name: "Reset scores" }));
    expect(within(tv()).queryByText("100")).not.toBeInTheDocument();
  });

  it("supports four teams", () => {
    render(<Sandbox />);
    select(screen.getByLabelText("Team count"), "4");
    expect(within(tv()).getByText("Team D")).toBeInTheDocument();
  });
});
