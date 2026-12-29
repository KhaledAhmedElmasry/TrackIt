import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Poster } from "@/components/ui/poster";

afterEach(cleanup);

describe("A picture from TMDB", () => {
  it("gives way to the drawing for titles without one when it does not load", () => {
    const { container, rerender } = render(<Poster path="/gone.jpg" mediaType="movie" />);
    expect(container.querySelector("svg")).toBeNull();
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();

    // Another title in the same place starts over
    rerender(<Poster path="/here.jpg" mediaType="movie" />);
    expect(container.querySelector("img")).not.toBeNull();
  });
});
