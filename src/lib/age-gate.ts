// YouTube answers some searches by signed-out clients with "confirm your age"
// instead of results, when the words are sexual. The server already asks once
// more without those words (music-core innertubeSearch GATED_STEMS); when even
// that finds nothing, Search says why and offers the way that always works:
// pasting the song's link.

/** The same word stems the server softens, inside a word too ("pussypodium"). */
const GATED_STEMS = ["pussy", "horny", "slut", "whore", "hentai", "porn", "nsfw", "xxx", "milf", "dick", "cock", "boob", "titties", "nude", "naked", "fuck", "bitch", "sex", "cum", "anal", "thot", "booty"]

/** Whether an empty result may be YouTube's age check rather than no such song. */
export function mayBeAgeGated(query: string): boolean {
  const q = query.toLowerCase()
  return GATED_STEMS.some((stem) => q.includes(stem))
}
