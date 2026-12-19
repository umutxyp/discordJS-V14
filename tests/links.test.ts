import { test } from "node:test"
import assert from "node:assert/strict"
import { isVideoId, parseYouTubeLink } from "../src/lib/links.ts"

const video = (videoId: string) => ({ kind: "video", videoId })
const playlist = (listId: string) => ({ kind: "playlist", listId })

test("video links in every usual shape", () => {
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://m.youtube.com/watch?feature=share&v=dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://youtu.be/dQw4w9WgXcQ?si=xyz"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/shorts/a_b-c_d-e_f"), video("a_b-c_d-e_f"))
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/embed/dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
  // Pasted with spaces around, without the scheme, over http.
  assert.deepEqual(parseYouTubeLink("  youtu.be/dQw4w9WgXcQ \n"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("www.youtube.com/watch?v=dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("http://www.youtube.com/watch?v=dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("HTTPS://WWW.YOUTUBE.COM/watch?v=dQw4w9WgXcQ"), video("dQw4w9WgXcQ"))
})

test("a song in a playlist plays the song; a playlist alone is a playlist", () => {
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890abcdef"), video("dQw4w9WgXcQ"))
  assert.deepEqual(parseYouTubeLink("https://www.youtube.com/playlist?list=PL1234567890abcdef"), playlist("PL1234567890abcdef"))
  assert.deepEqual(parseYouTubeLink("https://music.youtube.com/playlist?list=OLAK5uy_abc-DEF"), playlist("OLAK5uy_abc-DEF"))
  assert.deepEqual(parseYouTubeLink("https://music.youtube.com/watch?list=RDAMVMdQw4w9WgXcQ"), playlist("RDAMVMdQw4w9WgXcQ"))
  assert.equal(parseYouTubeLink("https://www.youtube.com/playlist?list=bad/id"), null)
  assert.equal(parseYouTubeLink("https://www.youtube.com/playlist"), null)
})

test("ids are checked strictly", () => {
  assert.equal(parseYouTubeLink("https://www.youtube.com/watch?v=dQw4w9WgXc"), null) // 10
  assert.equal(parseYouTubeLink("https://www.youtube.com/watch?v=dQw4w9WgXcQQ"), null) // 12
  assert.equal(parseYouTubeLink("https://www.youtube.com/watch?v=dQw4w9WgX%3CQ"), null)
  assert.equal(parseYouTubeLink("https://youtu.be/dQw4w9WgXcQ/extra"), null)
  assert.equal(parseYouTubeLink("https://www.youtube.com/shorts/short"), null)
  assert.equal(isVideoId("dQw4w9WgXcQ"), true)
  assert.equal(isVideoId("dQw4w9WgXc!"), false)
  assert.equal(isVideoId(null), false)
})

test("anything else is a search, not a link", () => {
  for (const text of [
    "",
    "rick astley",
    "dQw4w9WgXcQ",
    "https://www.youtube.com/@channel",
    "https://www.youtube.com/results?search_query=x",
    "https://example.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ",
    "https://notyoutube.com/watch?v=dQw4w9WgXcQ",
    "https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com:8443/watch?v=dQw4w9WgXcQ",
    "javascript:alert(1)//youtu.be/dQw4w9WgXcQ",
    "ftp://youtu.be/dQw4w9WgXcQ",
    "watch this https://youtu.be/dQw4w9WgXcQ",
  ]) {
    assert.equal(parseYouTubeLink(text), null, text)
  }
})
