export type BoxId =
  | "browser"
  | "lb"
  | "node-1"
  | "node-2"
  | "node-3"
  | "cache"
  | "queue"
  | "worker"
  | "db-a"
  | "db-b"
  | "replica";

export type Row = { id: string; text: string; tone?: "good" | "bad" };
export type BoxState = { rows: Row[]; down?: boolean };
export type Boxes = Partial<Record<BoxId, BoxState>>;

export type Packet = {
  from: BoxId;
  to: BoxId;
  label: string;
  kind: "request" | "query" | "success" | "error";
  wave?: number; // later waves leave after earlier ones arrive
};

// One press of the arrow key: what moves, and what the boxes show once it lands.
export type Beat = { title: string; packets: Packet[]; boxes: Boxes };

export type Chapter = {
  name: string;
  places: Partial<Record<BoxId, [column: number, row: number]>>;
  play: () => Promise<Beat[]>;
};

// Every pair of boxes that something travels between during a chapter.
export function linksIn(beats: Beat[]): [BoxId, BoxId][] {
  const links = new Map<string, [BoxId, BoxId]>();
  for (const { from, to } of beats.flatMap((beat) => beat.packets)) {
    const key = [from, to].sort().join(":");
    if (!links.has(key)) links.set(key, [from, to]);
  }
  return [...links.values()];
}

const MAX_ROWS = 5;

// Collects beats. Each one starts from what the boxes showed in the last.
export function tellStory() {
  const beats: Beat[] = [];
  let boxes: Boxes = {};

  return {
    beats,
    beat(title: string, packets: Packet[] = []) {
      beats.push({ title, packets, boxes });
    },
    add(box: BoxId, ...rows: Row[]) {
      const old = boxes[box]?.rows ?? [];
      boxes = { ...boxes, [box]: { ...boxes[box], rows: [...old, ...rows].slice(-MAX_ROWS) } };
    },
    set(box: BoxId, state: BoxState) {
      boxes = { ...boxes, [box]: state };
    },
    remove(box: BoxId, id: string) {
      const rows = (boxes[box]?.rows ?? []).filter((row) => row.id !== id);
      boxes = { ...boxes, [box]: { ...boxes[box], rows } };
    },
  };
}
