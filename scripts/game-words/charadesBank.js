// The old Reverse Charades bank (themed lists by difficulty), kept in
// src/data/charadesBank.json but not used by the game: board tiles and the
// side game play from src/data/charadesWords.json. The bank keeps only words
// that aren't already in that list, exactly or nearly (plural/singular,
// "-ing" forms, a leading "the"/"a": "Penguin" ~ "Penguins", "Walking a dog"
// ~ "Walk the dog"), and each word once.

const fs = require("fs");
const path = require("path");

const BANK = path.join(__dirname, "../../src/data/charadesBank.json");
const WORDS = path.join(__dirname, "../../src/data/charadesWords.json");
const DIFFS = ["easy", "medium", "hard"];

const stem = (t) => t.replace(/ies$/, "y").replace(/(ing|es|s)$/, "").replace(/e$/, "");

// Words that count as the same entry.
function likeKey(word) {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((t) => t && !["the", "a", "an"].includes(t))
    .map(stem)
    .join(" ");
}

// Drops bank words that match the word list (or an earlier bank word), and
// lists that end up empty. Returns the culled bank and what was removed.
function cullBank(bank, words) {
  const listed = new Map(words.map((w) => [likeKey(w), w]));
  const seen = new Set();
  const removed = [];
  const out = {};
  DIFFS.forEach((d) => {
    out[d] = [];
    (bank[d] || []).forEach((list) => {
      const kept = list.words.filter((w) => {
        const key = likeKey(w);
        if (listed.has(key)) {
          removed.push({ word: w, because: `in the word list as "${listed.get(key)}"` });
          return false;
        }
        if (seen.has(key)) {
          removed.push({ word: w, because: "already earlier in the bank" });
          return false;
        }
        seen.add(key);
        return true;
      });
      if (kept.length) out[d].push({ ...list, words: kept });
    });
  });
  return { bank: out, removed };
}

// One list per line, like partyGames.json.
function serializeBank(bank) {
  const entry = (e) =>
    `{ ${Object.keys(e)
      .map((k) => `${JSON.stringify(k)}: ${Array.isArray(e[k]) ? `[${e[k].map((x) => JSON.stringify(x)).join(", ")}]` : JSON.stringify(e[k])}`)
      .join(", ")} }`;
  const diffs = DIFFS.map((d) => `  ${JSON.stringify(d)}: [\n${(bank[d] || []).map((e) => `    ${entry(e)}`).join(",\n")}\n  ]`);
  return `{\n${diffs.join(",\n")}\n}\n`;
}

const readWords = () => JSON.parse(fs.readFileSync(WORDS, "utf8")).words;

module.exports = { BANK, WORDS, DIFFS, likeKey, cullBank, serializeBank, readWords };
