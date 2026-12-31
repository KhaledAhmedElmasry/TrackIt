import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DropDown } from "@/components/ui/drop-down";

const SEASONS = [1, 2, 3, 10, 12, 0].map((value) => ({ value, label: value ? `Season ${value}` : "Specials" }));
const chosen = vi.fn();

function Example() {
  const [season, setSeason] = useState(2);
  const choose = (value: number) => {
    chosen(value);
    setSeason(value);
  };
  return <DropDown label="Season" options={SEASONS} value={season} onChange={choose} />;
}

const button = () => screen.getByRole("combobox", { name: "Season" });
const list = () => screen.queryByRole("listbox", { name: "Season" });
const press = (...keys: string[]) => keys.map((key) => fireEvent.keyDown(button(), { key })).at(-1);
/** The option that the keyboard is on, as a screen reader hears it. */
const current = () => document.getElementById(button().getAttribute("aria-activedescendant") ?? "")?.textContent;

beforeEach(() => {
  chosen.mockClear();
  render(<Example />);
  button().focus();
});
afterEach(cleanup);

describe("A drop-down list", () => {
  it("shows what is chosen, and all options once it is pressed", () => {
    expect(button()).toHaveTextContent("Season 2");
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(list()).toBeNull();

    fireEvent.click(button());

    expect(button()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(SEASONS.map(({ label }) => label));
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Season 2");
  });

  it("chooses with a press, and closes", () => {
    fireEvent.click(button());
    fireEvent.click(screen.getByRole("option", { name: "Season 10" }));
    expect(chosen.mock.calls).toEqual([[10]]);
    expect(list()).toBeNull();
    expect(button()).toHaveTextContent("Season 10");
  });

  it("closes without a change when it is pressed again, or something beside it", () => {
    fireEvent.click(button());
    fireEvent.click(button());
    expect(list()).toBeNull();

    fireEvent.click(button());
    fireEvent.blur(button());
    expect(list()).toBeNull();

    // An iPhone leaves the keyboard where it is
    fireEvent.click(button());
    fireEvent.pointerDown(document.body);
    expect(list()).toBeNull();
    expect(chosen).not.toHaveBeenCalled();
  });

  it("follows the arrows, Home and End, and changes nothing before Enter", () => {
    press("ArrowDown");
    expect(current()).toBe("Season 2");
    press("ArrowDown");
    expect(current()).toBe("Season 3");
    press("Home", "ArrowUp");
    expect(current()).toBe("Season 1");
    press("End", "ArrowDown");
    expect(current()).toBe("Specials");
    expect(chosen).not.toHaveBeenCalled();
    press("Enter");
    expect(chosen.mock.calls).toEqual([[0]]);
    expect(list()).toBeNull();
  });

  it("follows a mouse that moves, and not one that lies still while the list scrolls under it", () => {
    const moveTo = (name: string, clientY: number) =>
      fireEvent.pointerMove(screen.getByRole("option", { name }), { clientX: 50, clientY });
    press("Enter");
    moveTo("Season 3", 200);
    moveTo("Season 10", 240);
    expect(current()).toBe("Season 10");
    press("End");
    // Safari tells of a move whenever something else comes to lie under the mouse
    moveTo("Season 12", 240);
    expect(current()).toBe("Specials");

    // The list opens where the mouse happens to be
    press("Escape", "Enter");
    moveTo("Season 12", 260);
    expect(current()).toBe("Season 2");
  });

  it.each(["Enter", " ", "ArrowUp", "ArrowDown"])("opens with the key “%s”", (key) => {
    press(key);
    expect(current()).toBe("Season 2");
  });

  it("closes with Escape and changes nothing", () => {
    press("Enter", "Home", "Escape");
    expect(list()).toBeNull();
    expect(chosen).not.toHaveBeenCalled();
  });

  it("chooses with Tab and lets the keyboard go on", () => {
    press("Enter");
    // Not kept from the browser, which moves on to what comes next
    expect(press("Home", "Tab")).toBe(true);
    expect(chosen.mock.calls).toEqual([[1]]);
  });

  it.each([
    ["sp", "Specials"],
    ["3", "Season 3"],
    // The whole number wins over one that only begins with it
    ["1", "Season 1"],
    ["12", "Season 12"],
    ["season 1", "Season 1"],
    // The same letter again goes on to the next one
    ["ss", "Season 10"],
  ])("goes to what is typed: “%s”", (letters, label) => {
    press(...letters);
    expect(current()).toBe(label);
  });

  it("begins a new word after a pause", async () => {
    press("1");
    await new Promise((resolve) => setTimeout(resolve, 800));
    press("3");
    expect(current()).toBe("Season 3");
  });
});
