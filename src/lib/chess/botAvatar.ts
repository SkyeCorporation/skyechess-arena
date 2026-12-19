import calm from "@/assets/esdeath-calm.jpg.asset.json";
import fierce from "@/assets/esdeath-fierce.jpg.asset.json";

import { botTier, type Difficulty } from "./types";

/** Photo of the bot for a level: calm for Easy and Normal, fierce for Hard and Champion. */
export function botPhoto(d: Difficulty | null): string {
  return botTier(d) === "fierce" ? fierce.url : calm.url;
}
