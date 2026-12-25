import { test } from "node:test"
import assert from "node:assert/strict"
import { bytesText, clockText, isLocalCover, seconds } from "../src/lib/format-core.ts"

test("durations: seconds, long mixes included; only too-large numbers are milliseconds", () => {
  assert.equal(seconds(187), 187)
  assert.equal(seconds("187.4"), 187)
  assert.equal(seconds(25200), 25200) // a 7-hour mix
  assert.equal(seconds(48 * 3600), 48 * 3600)
  assert.equal(seconds(215000 * 1000), 0)
  assert.equal(seconds(90_000_000), 90000) // milliseconds of a 25-hour stream
  assert.equal(seconds(-1), 0)
  assert.equal(seconds(null), 0)
  assert.equal(seconds("abc"), 0)
})

test("clock: minutes, and hours past an hour", () => {
  assert.equal(clockText(187), "3:07")
  assert.equal(clockText(25200), "7:00:00")
  assert.equal(clockText(3725), "1:02:05")
  assert.equal(clockText(-5), "0:00")
  assert.equal(clockText(NaN), "0:00")
})

test("sizes: the unit follows the rounded number", () => {
  assert.equal(bytesText(0), "0 KB")
  assert.equal(bytesText(512 * 1024), "512 KB")
  assert.equal(bytesText(1024 * 1024 - 1), "1 MB")
  assert.equal(bytesText(1024 * 1024 * 1024 - 1), "1 GB")
  assert.equal(bytesText(1.5 * 1024 * 1024 * 1024), "1.5 GB")
  assert.equal(bytesText(50 * 1024 * 1024 * 1024), "50 GB")
  assert.equal(bytesText(NaN), "0 KB")
})

test("covers of own files: the app's own address of one, on every system, and nothing else", () => {
  const id = "0123456789abcdef0123456789abcdef"
  assert.equal(isLocalCover(`localcover://localhost/${id}`), true)
  assert.equal(isLocalCover(`http://localcover.localhost/${id}`), true)
  for (const other of [
    "",
    id,
    `localcover://localhost/${id.slice(1)}`,
    `localcover://localhost/${id}0`,
    `localcover://localhost/${id}.jpg`,
    `localcover://localhost/${id}?x=1`,
    `localcover://localhost/${id}\n`,
    `localcover://localhost/../${id}`,
    `localcover://localhost/${id.toUpperCase()}`,
    `localcover://elsewhere/${id}`,
    `media://localhost/${id}`,
    `http://localhost/${id}`,
    `http://example.com/${id}`,
    `http://localcover.localhost.example.com/${id}`,
    `http://localcover.localhost:8080/${id}`,
    `https://localcover.localhost/${id}`,
    `file:///${id}`,
  ])
    assert.equal(isLocalCover(other), false, other)
})
