import { test } from "node:test"
import assert from "node:assert/strict"
import { linkService } from "../src/lib/import/services.ts"

test("Spotify playlist and album links", () => {
  assert.equal(linkService("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=abc"), "spotify")
  assert.equal(linkService("open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy"), "spotify")
  assert.equal(linkService("https://open.spotify.com/intl-tr/playlist/37i9dQZF1DXcBWIGoYBM5M"), "spotify")
  assert.equal(linkService("https://open.spotify.com/embed/album/4aawyAB9vmqN3uQ7FjRGTy"), "spotify")
  assert.equal(linkService("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M"), "spotify")
  assert.equal(linkService("spotify:user:someone:playlist:37i9dQZF1DXcBWIGoYBM5M"), "spotify")
  assert.equal(linkService("https://spotify.link/AbC123"), "spotify")
  // Songs and artists are not lists to import.
  assert.equal(linkService("https://open.spotify.com/track/3zOYmiNOuyDL0ClxJcEJ0T"), null)
  assert.equal(linkService("https://open.spotify.com/artist/0TnOYISbd1XYRBk9myaseg"), null)
  assert.equal(linkService("spotify:track:3zOYmiNOuyDL0ClxJcEJ0T"), null)
  assert.equal(linkService("https://open.spotify.com/playlist/short"), null)
  assert.equal(linkService("https://spotify.link/"), null)
})

test("Deezer playlist and album links", () => {
  assert.equal(linkService("https://www.deezer.com/playlist/908622995"), "deezer")
  assert.equal(linkService("https://www.deezer.com/tr/album/302127?utm_source=x"), "deezer")
  assert.equal(linkService("deezer.com/pt-br/playlist/908622995"), "deezer")
  assert.equal(linkService("https://link.deezer.com/s/30abc"), "deezer")
  assert.equal(linkService("https://deezer.page.link/xyz"), "deezer")
  assert.equal(linkService("https://www.deezer.com/track/116348632"), null)
  assert.equal(linkService("https://www.deezer.com/playlist/abc"), null)
})

test("Apple Music playlist and album links", () => {
  assert.equal(linkService("https://music.apple.com/us/album/in-between-dreams/1440857781"), "apple")
  assert.equal(linkService("https://music.apple.com/tr/album/1440857781?i=1440857786"), "apple")
  assert.equal(linkService("https://music.apple.com/us/playlist/todays-hits/pl.f4d106fed2bd41149aaacabb233eb5eb"), "apple")
  assert.equal(linkService("https://music.apple.com/pe/playlist/pl.u-abc123XYZ"), "apple")
  assert.equal(linkService("https://music.apple.com/us/song/better-together/1440857786"), null)
  assert.equal(linkService("https://music.apple.com/us/playlist/x/1440857786"), null)
})

test("anything else", () => {
  assert.equal(linkService("https://www.youtube.com/playlist?list=PLabc123"), null)
  assert.equal(linkService("https://open.spotify.com.evil.example/playlist/37i9dQZF1DXcBWIGoYBM5M"), null)
  assert.equal(linkService("https://user@open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"), null)
  assert.equal(linkService("https://open.spotify.com:8443/playlist/37i9dQZF1DXcBWIGoYBM5M"), null)
  assert.equal(linkService("https://tidal.com/browse/playlist/abc"), null)
  assert.equal(linkService("Daft Punk Get Lucky"), null)
  assert.equal(linkService(""), null)
})
