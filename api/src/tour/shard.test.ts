import assert from "node:assert/strict";
import { test } from "node:test";
import { shardFor } from "./shard.js";

test("a seat always goes to the same database", () => {
  assert.equal(shardFor("A1"), shardFor("A1"));
});

test("seats are split evenly between the databases", () => {
  const seats = ["A", "B", "C", "D"].flatMap((r) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => r + n));
  assert.equal(seats.filter((seat) => shardFor(seat) === "db-a").length, 16);
});
