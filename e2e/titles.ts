/** Titles that do not exist, for the browser tests. The repository is public. */

export interface Series {
  name: string;
  year: number;
  /** How many episodes each season has. */
  seasons: number[];
  /** In how many days the last episode airs. Less than 0 is in the past. */
  lastAirsIn: number;
  hasEnded: boolean;
  hasSpecials?: boolean;
  overview: string;
}

export interface Movie {
  name: string;
  year: number;
  minutes: number;
  isInSet?: boolean;
}

export const SERIES: Record<number, Series> = {
  101: {
    name: "Northern Lights",
    year: 2024,
    seasons: [8, 8, 8],
    lastAirsIn: 18,
    hasEnded: false,
    hasSpecials: true,
    overview: "A radio host in a small northern town answers calls that were made forty years ago.",
  },
  102: {
    name: "Foggy Harbor",
    year: 2023,
    seasons: [10, 10],
    lastAirsIn: 9,
    hasEnded: false,
    overview: "A ferry pilot and a retired customs officer look for a boat that nobody else remembers.",
  },
  103: {
    name: "Tin Harvest",
    year: 2017,
    seasons: [12],
    lastAirsIn: -1200,
    hasEnded: true,
    overview: "A farm where nothing grows but metal.",
  },
  104: {
    name: "Twelve Bells",
    year: 2018,
    seasons: [12],
    lastAirsIn: -1000,
    hasEnded: true,
    overview: "A clock strikes twelve once too often.",
  },
  105: {
    name: "The Extraordinarily Long and Winding Story of the Lighthouse Keeper's Seventh Apprentice",
    year: 2025,
    seasons: [10, 10],
    lastAirsIn: 30,
    hasEnded: false,
    overview:
      "Seven apprentices came to the lighthouse, and six of them left without a word. The seventh finds their letters behind the lamp, one for every year, and each of them asks for the same thing.",
  },
  106: {
    name: "Paper Moon Precinct",
    year: 2013,
    seasons: [6, 6, 6, 6, 6, 6, 6, 6],
    lastAirsIn: -900,
    hasEnded: true,
    hasSpecials: true,
    overview: "Nine detectives share one desk, and none of them will say who bought the lamp.",
  },
};

export const SET = { id: 900, name: "A Thousand Kites Collection" };

export const MOVIES: Record<number, Movie> = {
  201: { name: "A Thousand Kites", year: 2018, minutes: 124, isInSet: true },
  202: { name: "A Thousand Kites: Headwind", year: 2021, minutes: 131, isInSet: true },
  204: { name: "Low Tide", year: 2023, minutes: 102 },
  206: { name: "Salt Road", year: 2024, minutes: 118 },
  207: { name: "Unimaginativelyoverlongcompoundwordtitle", year: 2022, minutes: 97 },
  211: { name: "Kite Season", year: 2024, minutes: 88 },
};

export const EPISODE_NAMES = [
  "Arrivals",
  "The Long Pier",
  "Salt and Tin",
  "A Borrowed Coat",
  "Second Bell",
  "Quiet Water",
  "The Map Room",
  "Paper Lanterns",
  "Half Past Nine",
  "What the Tide Left",
  "An Empty Chair",
  "Homeward",
];
