// Films for the theater.
//
// Every film here must be in the public domain. Video is streamed straight
// from the Internet Archive, so nothing large is stored in this repo.
import type { Reaction } from "./room";

export type Film = {
  id: string;
  title: string;
  year: number;
  director: string;
  runtime: string;
  src: string;
  sourcePage: string;
  rights: string;
  blurb: string;
  /** Seconds into `src`, and the reaction the demo guests have then. */
  moments: [number, Reaction][];
};

export const FILMS: Film[] = [
  {
    id: "night-of-the-living-dead",
    title: "Night of the Living Dead",
    year: 1968,
    director: "George A. Romero",
    runtime: "96 min",
    // archive.org/download redirects to whichever mirror holds the file;
    // it answers range requests, so seeking doesn't need the whole file.
    src: "https://archive.org/download/night_of_the_living_dead_dvd/Night.mp4",
    sourcePage: "https://archive.org/details/night_of_the_living_dead_dvd",
    rights:
      "Public domain in the US: it was released without a valid copyright notice.",
    blurb:
      "A brother and sister visit a grave in rural Pennsylvania. It goes poorly.",
    // When the demo guests react, and with what. (In a watch party, the
    // reactions come from real guests instead.)
    moments: [
      [16, "🍿"], [30, "🍿"], [46, "😂"], [61, "😂"], [77, "👏"], [92, "😂"],
      [112, "😱"], [124, "😂"], [138, "❤️"], [152, "😂"], [167, "😂"],
      [183, "😂"], [199, "😂"], [214, "😱"], [229, "🧟"], [245, "🧟"],
      [262, "😂"], [276, "😂"], [292, "😂"], [307, "😱"], [321, "😱"],
      [342, "🧟"], [354, "😱"], [371, "😱"], [391, "🧟"], [406, "😂"],
      [422, "😱"], [438, "😱"], [453, "😱"], [469, "😂"], [486, "😱"],
      [501, "🧟"], [519, "👏"], [539, "😂"], [556, "👏"], [574, "😂"],
      [598, "❤️"], [616, "❤️"], [634, "😱"],
    ],
  },
];
