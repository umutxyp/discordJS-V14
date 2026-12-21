import { test } from "node:test"
import assert from "node:assert/strict"
import { artworkSize } from "../src/lib/artwork-core.ts"

const id = "dQw4w9WgXcQ"

test("a big cover gets YouTube's sharper thumbnail", () => {
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, "lg"), `https://i.ytimg.com/vi/${id}/hqdefault.jpg`)
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, "lg"), `https://i.ytimg.com/vi/${id}/hqdefault.jpg`)
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/sddefault.jpg`, "lg"), `https://i.ytimg.com/vi/${id}/sddefault.jpg`)
})

test("a small square in a row loads the smaller thumbnail", () => {
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`, "sm"), `https://i.ytimg.com/vi/${id}/mqdefault.jpg`)
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/sddefault.jpg`, "sm"), `https://i.ytimg.com/vi/${id}/mqdefault.jpg`)
  assert.equal(artworkSize(`https://i.ytimg.com/vi_webp/${id}/maxresdefault.webp`, "sm"), `https://i.ytimg.com/vi_webp/${id}/mqdefault.webp`)
  assert.equal(artworkSize(`https://img.youtube.com/vi/${id}/hqdefault.jpg`, "sm"), `https://img.youtube.com/vi/${id}/mqdefault.jpg`)
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, "sm"), `https://i.ytimg.com/vi/${id}/mqdefault.jpg`)
})

test("other covers and signed thumbnails are left as they are", () => {
  const signed = `https://i.ytimg.com/vi/${id}/hqdefault.jpg?sqp=-oaymwE&rs=AOn4CL`
  assert.equal(artworkSize(signed, "sm"), signed)
  const music = "https://lh3.googleusercontent.com/abc=w120-h120-l90-rj"
  assert.equal(artworkSize(music, "sm"), music)
  assert.equal(artworkSize(music, "lg"), music)
  assert.equal(artworkSize("https://i.scdn.co/image/ab67616d0000b273", "sm"), "https://i.scdn.co/image/ab67616d0000b273")
  assert.equal(artworkSize(`https://i.ytimg.com/vi/${id}/hq720.jpg`, "sm"), `https://i.ytimg.com/vi/${id}/hq720.jpg`)
  assert.equal(artworkSize(null, "sm"), null)
})
