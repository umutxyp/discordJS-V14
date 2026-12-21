import { test } from "node:test"
import assert from "node:assert/strict"
import { isPlaylistNameRejected, tidyPlaylistName } from "../src/lib/playlist-name.ts"

test("names from other services keep their punctuation", () => {
  for (const n of ["620Km/H", "AC/DC hits", "Rock & Roll", "Summer (2024)", "Hits #1", "Lo-fi: beats", "¡Fiesta!", "100% Hits", "Türkçe Pop!", "हिंदी गाने", "เพลงไทย"]) {
    assert.equal(tidyPlaylistName(n), n)
  }
})

test("what beatra.app would refuse becomes a space", () => {
  assert.equal(tidyPlaylistName("Chill 🌙 vibes"), "Chill vibes")
  assert.equal(tidyPlaylistName("🔥🔥🔥"), "")
  assert.equal(tidyPlaylistName("Love <3"), "Love 3")
  assert.equal(tidyPlaylistName("a=b @night"), "a b night")
  assert.equal(tidyPlaylistName("  many   spaces \n here "), "many spaces here")
  assert.equal(tidyPlaylistName(null), "")
  assert.equal(tidyPlaylistName("x".repeat(150)).length, 100)
})

test("only a refused name counts as a name problem", () => {
  assert.equal(isPlaylistNameRejected({ status: 400, data: { error: "Name contains links, symbols, emoji or disallowed content" } }), true)
  assert.equal(isPlaylistNameRejected({ status: 400, data: { error: "Name must be 1-100 characters" } }), true)
  assert.equal(isPlaylistNameRejected({ status: 400, data: { error: "Description cannot contain links" } }), false)
  assert.equal(isPlaylistNameRejected({ status: 403, data: { error: "Playlist limit reached" } }), false)
  assert.equal(isPlaylistNameRejected(new Error("x")), false)
})
