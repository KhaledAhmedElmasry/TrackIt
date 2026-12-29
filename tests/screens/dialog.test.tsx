import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextBox } from "@/components/ui/text-box";
import { addDialogsToJsdom } from "./jsdom-dialog";

beforeAll(addDialogsToJsdom);

function Question() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Remove</Button>
      {isOpen && (
        <Dialog title="Remove Copper Tide?" onClose={() => setIsOpen(false)}>
          <Button onClick={() => setIsOpen(false)}>Keep it</Button>
        </Dialog>
      )}
    </>
  );
}

describe("A dialog", () => {
  it("has its question as its name, and closes with the browser's own way", () => {
    render(<Question />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    const dialog = screen.getByRole<HTMLDialogElement>("dialog", { name: "Remove Copper Tide?" });
    expect(dialog.open).toBe(true);
    // What Escape does in a browser
    dialog.close();
    fireEvent(dialog, new Event("close"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("A button that is busy", () => {
  it("can not be pressed again", () => {
    const press = vi.fn();
    render(
      <Button isBusy onClick={press}>
        Save
      </Button>
    );
    const button = screen.getByRole("button", { name: "Save" });
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(press).not.toHaveBeenCalled();
  });
});

describe("A text box", () => {
  it("says what is wrong together with its name", () => {
    render(<TextBox label="Email" hint="The one you signed up with" problem="This is not an email address" />);
    const box = screen.getByRole("textbox", { name: "Email" });
    expect(box).toHaveAccessibleDescription("The one you signed up with This is not an email address");
    expect(box).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("This is not an email address");
  });
});
