import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { RecoveryCodes } from "@/components/auth/recovery-codes";
import { addDialogsToJsdom } from "./jsdom-dialog";

const CODES = Array.from({ length: 10 }, (_, at) => `AAAA-BBBB-CCC${at}`);
const QUESTION = "Did you save your codes?";

const done = vi.fn();
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const dialog = () => screen.getByRole<HTMLDialogElement>("dialog");
/** What the browser does with Escape. */
const escape = () => {
  const open = dialog();
  open.close();
  fireEvent(open, new Event("close"));
};
const closeTab = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented ? "asks" : "closes";
};
const goBack = async () => {
  await act(async () => {
    const gone = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    window.history.back();
    await gone;
  });
};

let copy: ReturnType<typeof vi.fn>;
beforeAll(addDialogsToJsdom);
beforeEach(() => {
  done.mockClear();
  copy = vi.fn(async () => {});
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: copy } }));
  window.history.replaceState(null, "", "/signup");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("The recovery codes", () => {
  it("are all shown, and can be copied", async () => {
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(CODES);

    press("Copy");
    expect(await screen.findByText("The codes are copied.")).toBeInTheDocument();
    for (const code of CODES) expect(copy.mock.calls[0][0]).toContain(code);
  });

  it("the question starts on the button that loses nothing", () => {
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Done");
    expect(screen.getByRole("button", { name: "Go back" })).toHaveFocus();
  });

  it("can be downloaded as a text file", async () => {
    let file: Blob | undefined;
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: (blob: Blob) => ((file = blob), "blob:codes"), revokeObjectURL: vi.fn() })
    );
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      names.push(this.download);
    });
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Download");

    expect(names).toEqual(["trackema-recovery-codes.txt"]);
    const text = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsText(file!);
    });
    for (const code of CODES) expect(text).toContain(code);
    press("Done");
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
  });

  it("are not taken for saved when copying did not work", async () => {
    copy.mockRejectedValue(new Error("not allowed"));
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Copy");
    expect(await screen.findByText(/could not be copied/)).toBeInTheDocument();
    expect(window.getSelection()!.toString()).toContain(CODES[0]);

    press("Done");
    expect(screen.getByRole("dialog", { name: QUESTION })).toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();
  });
});

describe("Leaving the recovery codes", () => {
  const WAYS: Array<[string, () => void | Promise<void>]> = [
    ["Done", () => press("Done")],
    ["Escape", escape],
    ["the back button of the browser", goBack],
  ];

  it.each(WAYS)("asks first with %s, and goes back to them", async (_, leave) => {
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    await leave();
    expect(screen.getByRole("dialog", { name: QUESTION })).toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();

    press("Go back");
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    expect(done).not.toHaveBeenCalled();

    // And it asks the next time too
    await leave();
    expect(screen.getByRole("dialog", { name: QUESTION })).toBeInTheDocument();
  });

  it.each(WAYS)("does not ask with %s after they were copied", async (_, leave) => {
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Copy");
    await screen.findByText("The codes are copied.");
    await leave();
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(screen.queryByRole("dialog", { name: QUESTION })).toBeNull();
  });

  it("goes back to the codes with Escape on the question, which is the safe answer", () => {
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Done");
    escape();
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    expect(done).not.toHaveBeenCalled();
  });

  it("goes on once the viewer says that they are saved, and leaves no step behind in the browser", async () => {
    window.history.pushState({ page: "the one before" }, "");
    render(<RecoveryCodes codes={CODES} onDone={done} />);
    press("Done");
    press("I saved them");
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(window.history.state).toEqual({ page: "the one before" });
  });

  it("asks before the tab closes, until they are saved", async () => {
    const { unmount } = render(<RecoveryCodes codes={CODES} onDone={done} />);
    expect(closeTab()).toBe("asks");
    press("Copy");
    await screen.findByText("The codes are copied.");
    await waitFor(() => expect(closeTab()).toBe("closes"));
    unmount();

    const second = render(<RecoveryCodes codes={CODES} onDone={done} />);
    second.unmount();
    expect(closeTab()).toBe("closes");
  });
});
