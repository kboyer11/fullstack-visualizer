export type ShardName = "db-a" | "db-b";

// Picks a database from the seat alone, so every server always agrees.
export function shardFor(seat: string): ShardName {
  let sum = 0;
  for (const char of seat) sum += char.charCodeAt(0);
  return sum % 2 === 0 ? "db-a" : "db-b";
}
