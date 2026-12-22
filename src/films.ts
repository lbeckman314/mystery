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
  /** A feature, or a short (which can belong to a series). */
  kind: "feature" | "short";
  series?: Series;
  /** What the demo guests tend to react with, now and then. */
  mood: Reaction[];
  /** Seconds into `src`, and the reaction the demo guests have then. */
  moments?: [number, Reaction][];
};

export type Series = {
  /** Short, for the lobby and the tab: "Superman". */
  name: string;
  /** Who made it, for the programme: "Fleischer Studios". */
  by: string;
};

const SUPERMAN: Series = { name: "Superman", by: "Fleischer Studios" };
const SUPERMAN_RIGHTS =
  "Public domain in the US: Paramount didn't renew its copyright.";
const superman = (
  id: string,
  title: string,
  year: number,
  minutes: number,
  file: string,
  blurb: string,
): Film => ({
  id,
  title,
  year,
  director: "Dave Fleischer",
  runtime: `${minutes} min`,
  src: `https://archive.org/download/SupermanCartoonsVideoQualityUpgrades/${file}.mp4`,
  sourcePage: "https://archive.org/details/SupermanCartoonsVideoQualityUpgrades",
  rights: SUPERMAN_RIGHTS,
  blurb,
  kind: "short",
  series: SUPERMAN,
  mood: ["👏", "👏", "😱", "❤️", "😂"],
});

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
    kind: "feature",
    mood: ["😱", "🧟", "😂"],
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
  {
    id: "plan-9-from-outer-space",
    title: "Plan 9 from Outer Space",
    year: 1957,
    director: "Edward D. Wood Jr.",
    runtime: "79 min",
    src: "https://archive.org/download/plan-9-from-outer-space_202009/Plan%209%20from%20Outer%20Space.mp4",
    sourcePage: "https://archive.org/details/plan-9-from-outer-space_202009",
    rights: "Public domain in the US.",
    blurb:
      "Aliens raise the dead to stop humanity building the ultimate weapon. Mind the cardboard.",
    kind: "feature",
    mood: ["😂", "😂", "😂", "🧟", "👏"],
  },
  {
    id: "robot-monster",
    title: "Robot Monster",
    year: 1953,
    director: "Phil Tucker",
    runtime: "63 min",
    src: "https://archive.org/download/robot-monster-1953/Robot%20Monster%20%281953%29.mp4",
    sourcePage: "https://archive.org/details/robot-monster-1953",
    rights: "Public domain in the US.",
    blurb:
      "The last family on Earth hides from Ro-Man: a gorilla suit in a diving helmet.",
    kind: "feature",
    mood: ["😂", "😂", "😂", "😱"],
  },
  {
    id: "teenagers-from-outer-space",
    title: "Teenagers from Outer Space",
    year: 1959,
    director: "Tom Graeff",
    runtime: "85 min",
    src: "https://archive.org/download/teenagers_from_outerspace/Teenagers_from_Outer_Space.mp4",
    sourcePage: "https://archive.org/details/teenagers_from_outerspace",
    rights: "Public domain in the US.",
    blurb:
      "A young alien runs away to a small American town, chased by a colleague and a giant lobster's shadow.",
    kind: "feature",
    mood: ["😂", "😂", "😱", "❤️"],
  },
  {
    id: "santa-claus-conquers-the-martians",
    title: "Santa Claus Conquers the Martians",
    year: 1964,
    director: "Nicholas Webster",
    runtime: "81 min",
    src: "https://archive.org/download/SantaClausConquerstheMartians1964/SantaClausConquerstheMartians1964.mp4",
    sourcePage: "https://archive.org/details/SantaClausConquerstheMartians1964",
    rights: "Public domain in the US.",
    blurb:
      "The children of Mars have no fun at all, so the Martians kidnap Santa Claus.",
    kind: "feature",
    mood: ["😂", "😂", "❤️", "👏", "🍿"],
  },
  {
    id: "reefer-madness",
    title: "Reefer Madness",
    year: 1936,
    director: "Louis J. Gasnier",
    runtime: "68 min",
    src: "https://archive.org/download/reefer_madness1938/reefer_madness1938.mp4",
    sourcePage: "https://archive.org/details/reefer_madness1938",
    rights: "Public domain in the US.",
    blurb:
      "A grave warning to parents about marijuana that has been making audiences laugh for decades.",
    kind: "feature",
    mood: ["😂", "😂", "😂", "😱"],
  },
  {
    id: "manos-the-hands-of-fate",
    title: "Manos: The Hands of Fate",
    year: 1966,
    director: "Harold P. Warren",
    runtime: "69 min",
    src: "https://archive.org/download/ManosTheHandsofFate_201508/Manos-TheHandsofFate.mp4",
    sourcePage: "https://archive.org/details/ManosTheHandsofFate_201508",
    rights:
      "Released without a copyright notice, so widely treated as public domain in the US, though the director's son has claimed rights through the screenplay.",
    blurb:
      "A family on a road trip gets lost and finds a lodge kept by Torgo, who takes care of the place while the Master is away.",
    kind: "feature",
    mood: ["😂", "😂", "😱", "🧟"],
  },
  superman("superman-the-mad-scientist", "The Mad Scientist", 1941, 10, "SupermanmadScientist",
    "Superman's first cartoon: a scientist turns an electric ray on Metropolis."),
  superman("superman-the-mechanical-monsters", "The Mechanical Monsters", 1941, 11, "SupermanmechanicalMonster",
    "Giant flying robots rob the city, and Lois Lane goes along for the ride."),
  superman("superman-billion-dollar-limited", "Billion Dollar Limited", 1942, 9, "SupermanbillionDollarLimited",
    "Bandits go after a train carrying a billion dollars in gold."),
  superman("superman-the-arctic-giant", "The Arctic Giant", 1942, 9, "SupermantheArticGiant",
    "A dinosaur frozen in Arctic ice thaws out in a Metropolis museum."),
  superman("superman-the-bulleteers", "The Bulleteers", 1942, 8, "SupermantheBulleteers",
    "Crooks in a bullet-shaped rocket car hold the city to ransom."),
  superman("superman-the-magnetic-telescope", "The Magnetic Telescope", 1942, 8, "SupermantheMagneticMonster",
    "A scientist's telescope pulls a comet down toward Earth."),
  superman("superman-electric-earthquake", "Electric Earthquake", 1942, 9, "SupermanelectricEarthquake",
    "A scientist who says Manhattan belongs to his people sets off earthquakes to take it back."),
  superman("superman-volcano", "Volcano", 1942, 8, "Supermanvolcano",
    "A volcano erupts over a town while Lois and Clark are covering it."),
  superman("superman-terror-on-the-midway", "Terror on the Midway", 1942, 8, "SupermanterrorOnTheMidway",
    "A giant gorilla breaks loose at the circus."),
];
