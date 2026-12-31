import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { WatchedMark } from "@/components/ui/marks";

const tick = () => screen.getByRole("button").querySelector("svg")!.parentElement!;

it("draws the tick in motion after a press, and not on a page that opens with it", () => {
  const { rerender } = render(<WatchedMark isWatched name="Episode 1" onPress={() => {}} />);
  expect(tick()).not.toHaveClass("animate-tick");
  fireEvent.click(screen.getByRole("button"));
  rerender(<WatchedMark isWatched={false} name="Episode 1" onPress={() => {}} />);
  rerender(<WatchedMark isWatched name="Episode 1" onPress={() => {}} />);
  expect(tick()).toHaveClass("animate-tick");
});
