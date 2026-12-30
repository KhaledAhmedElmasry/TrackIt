"use client";

import { type KeyboardEvent, type PointerEvent as Move, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { findTyped } from "./find-typed";
import { Icon } from "./icon";

interface DropDownProps<Value> {
  /** What is chosen here, for a screen reader. */
  label: string;
  options: ReadonlyArray<{ value: Value; label: string }>;
  value: Value;
  onChange: (value: Value) => void;
}

interface Open {
  /** The place in the list that the keyboard or the mouse is on. */
  current: number;
  isAbove: boolean;
  /** How high the list can be. A longer one scrolls. */
  height: number;
}

/** Letters that come sooner after each other than this, in milliseconds, are one word. */
const ONE_WORD = 700;
const OPTION = 44;
const HIGHEST = 10.5 * OPTION;
/** What the search at the top and the menu at the bottom of a phone cover, with some room. */
const COVERED = 104;

/**
 * A drop-down list. The browser would draw the open list of a `select` itself, in the
 * colors of the system, and on Windows our light words stood on white there. As in a
 * `select`, the keyboard stays on the button.
 */
export function DropDown<Value extends string | number>({ label, options, value, onChange }: DropDownProps<Value>) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ letters: "", at: 0 });
  /** Where the mouse was last seen over the open list. */
  const mouse = useRef<string | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const isOpen = open !== null;
  const current = open?.current;

  const chosen = Math.max(0, options.findIndex((option) => option.value === value));
  const last = options.length - 1;

  // A press on the page does not take the keyboard from the button on an iPhone
  useEffect(() => {
    if (!isOpen) return;
    const leave = ({ target }: PointerEvent) => {
      if (!box.current?.contains(target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", leave);
    return () => document.removeEventListener("pointerdown", leave);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (current !== undefined) showInList(list.current, current);
  }, [current]);

  const goTo = (place: number) => {
    const next = Math.min(Math.max(place, 0), last);
    if (!isOpen) mouse.current = null;
    setOpen((before) => ({ ...(before ?? roomFor(box.current!, options.length)), current: next }));
  };
  /** A browser also tells of a move when the list opens or scrolls under a mouse that lies still. */
  const follow = ({ clientX, clientY }: Move, place: number) => {
    const before = mouse.current;
    mouse.current = `${clientX} ${clientY}`;
    if (before !== null && before !== mouse.current && place !== current) goTo(place);
  };
  const choose = (place: number) => {
    setOpen(null);
    if (place !== chosen) onChange(options[place].value);
  };

  const isTyping = (now: number) => typed.current.letters !== "" && now - typed.current.at < ONE_WORD;
  const type = (letter: string, now: number) => {
    const word = isTyping(now) ? typed.current.letters + letter : letter;
    typed.current = { letters: word, at: now };
    const from = current ?? chosen;
    goTo(findTyped(word, options.map((option) => option.label), from) ?? from);
  };

  const press = (event: KeyboardEvent) => {
    const { key, ctrlKey, altKey, metaKey, timeStamp } = event;
    if (ctrlKey || altKey || metaKey) return;

    if (key === "Tab") {
      if (current !== undefined) choose(current);
      return;
    }
    if (key.length === 1 && (key !== " " || isTyping(timeStamp))) type(key, timeStamp);
    else if (key === "Home") goTo(0);
    else if (key === "End") goTo(last);
    else if (key === "ArrowDown") goTo(current === undefined ? chosen : current + 1);
    else if (key === "ArrowUp") goTo(current === undefined ? chosen : current - 1);
    else if ((key === "Enter" || key === " ") && current === undefined) goTo(chosen);
    else if (key === "Enter" || key === " ") choose(current!);
    else if (key === "Escape" && isOpen) setOpen(null);
    else return;
    event.preventDefault();
  };

  return (
    <span ref={box} className={`relative ${isOpen ? "z-10" : ""}`}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}list` : undefined}
        aria-activedescendant={isOpen ? `${id}${current}` : undefined}
        onClick={(event) => {
          event.currentTarget.focus();
          if (isOpen) setOpen(null);
          else goTo(chosen);
        }}
        onKeyDown={press}
        onBlur={() => setOpen(null)}
        className="flex h-[46px] max-w-[70vw] items-center gap-4 raised rounded-control pr-4 pl-5 font-bold text-[17px] transition-[filter] duration-[140ms] hover:brightness-125"
      >
        <span className="truncate">{options[chosen]?.label}</span>
        <Icon name="down" size={18} />
      </button>
      {open && (
        <ul
          ref={list}
          id={`${id}list`}
          role="listbox"
          aria-label={label}
          // The keyboard stays on the button
          onMouseDown={(event) => event.preventDefault()}
          style={{ maxHeight: open.height }}
          className={`absolute left-0 w-max min-w-full max-w-[80vw] animate-appear overflow-y-auto overscroll-contain glass-thick rounded-item p-1.5 [--glass-depth:84%] ${
            open.isAbove ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          }`}
        >
          {options.map((option, place) => (
            <li
              key={option.value}
              id={`${id}${place}`}
              role="option"
              aria-selected={place === chosen}
              data-current={place === current || undefined}
              onPointerMove={(event) => follow(event, place)}
              onClick={() => choose(place)}
              className="flex min-h-11 items-center justify-between gap-6 rounded-control px-4 aria-selected:font-bold aria-selected:text-main data-current:bg-text/12"
            >
              {option.label}
              {place === chosen && <Icon name="tick" size={18} />}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/** Where a list of this many options has room in the window: under its button, or else over it. */
function roomFor(button: HTMLElement, options: number): Omit<Open, "current"> {
  const { top, bottom } = button.getBoundingClientRect();
  const above = top - COVERED;
  const below = window.innerHeight - bottom - COVERED;
  const wanted = Math.min(options * OPTION + 14, HIGHEST);
  const isAbove = below < wanted && above > below;
  return { isAbove, height: Math.min(HIGHEST, Math.max(isAbove ? above : below, 3 * OPTION)) };
}

/** Scrolls the list, and never the page, until all of this option shows. */
function showInList(list: HTMLElement | null, place: number) {
  const option = list?.children[place];
  if (!list || !(option instanceof HTMLElement)) return;
  const end = option.offsetTop + option.offsetHeight;
  if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop;
  else if (end > list.scrollTop + list.clientHeight) list.scrollTop = end - list.clientHeight;
}
