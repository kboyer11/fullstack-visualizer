import {
  Handle,
  Position,
  ReactFlow,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/base.css";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { Arrow, type Line } from "../Arrow";
import { useMediaQuery } from "../useMediaQuery";
import { linksIn, type Beat, type Boxes, type BoxId, type Chapter, type Packet } from "./story";

const NAMES: Record<BoxId, [name: string, tech: string]> = {
  browser: ["Browser", "React"],
  lb: ["Load balancer", "Nginx"],
  "node-1": ["Server 1", "Express"],
  "node-2": ["Server 2", "Express"],
  "node-3": ["Server 3", "Express"],
  cache: ["Cache", "Redis"],
  queue: ["Queue", "Redis"],
  worker: ["Worker", "Node.js"],
  "db-a": ["Database A", "Postgres"],
  "db-b": ["Database B", "Postgres"],
  replica: ["Replica of A", "Postgres"],
};

const BOX = { width: 200, height: 170 };
const GAP = { width: 150, height: 70 };
const PILL = { width: 92, height: 28 };
const ARROW_ROOM = 16; // packets stop short, so the arrowhead shows
const WAVE_MS = 1300;
const STAGGER_MS = 130;
const FIT = { padding: 0.04, maxZoom: 1.5 };

type Point = { x: number; y: number };
type TourNode = Node<Record<string, never>, "box">;
type TourEdge = Edge<{ from: Point; to: Point }, "link">;

type Scene = { beat: Beat; shown: Boxes; playId: string; onLanded: () => void };
const SceneContext = createContext<Scene | null>(null);
const useScene = () => useContext(SceneContext)!;

const NODE_TYPES = { box: Box };
const EDGE_TYPES = { link: Link };

type TourDiagramProps = { chapter: Chapter; beats: Beat[]; index: number; playId: string };

export default function TourDiagram({ chapter, beats, index, playId }: TourDiagramProps) {
  const beat = beats[index];
  const panel = useRef<HTMLDivElement>(null);
  const upright = useMediaQuery("(max-aspect-ratio: 4/5)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [landedId, setLandedId] = useState("");
  const landed = reducedMotion || beat.packets.length === 0 || landedId === playId;

  const { nodes, edges } = useMemo(() => layOut(chapter, beats, upright), [chapter, beats, upright]);
  // Boxes change when the packets land, not when they leave.
  const shown = landed ? beat.boxes : (beats[index - 1]?.boxes ?? beat.boxes);

  return (
    <div ref={panel} className="tour-diagram" role="group" aria-label={`Diagram: ${chapter.name}`}>
      <SceneContext value={{ beat, shown, playId, onLanded: () => setLandedId(playId) }}>
        <ReactFlow
          key={`${chapter.name}-${upright}`}
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          forceColorMode="light"
          fitView
          fitViewOptions={FIT}
          minZoom={0.1}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          panOnDrag={false}
          zoomOnScroll={false}
          zoomOnPinch={false}
          zoomOnDoubleClick={false}
          preventScrolling={false}
        >
          <FitOnResize panel={panel} />
        </ReactFlow>
      </SceneContext>
    </div>
  );
}

function FitOnResize({ panel }: { panel: RefObject<HTMLDivElement | null> }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const observer = new ResizeObserver(() => void fitView(FIT));
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [fitView, panel]);
  return null;
}

// Turns a chapter's columns and rows into positions. Tall screens swap the two.
function layOut(chapter: Chapter, beats: Beat[], upright: boolean) {
  const corner = (id: BoxId): Point => {
    const [column, row] = chapter.places[id]!;
    const [x, y] = upright ? [row, column] : [column, row];
    const gap = upright ? { width: 40, height: 110 } : GAP;
    return { x: x * (BOX.width + gap.width), y: y * (BOX.height + gap.height) };
  };
  const middle = (id: BoxId): Point => {
    const { x, y } = corner(id);
    return { x: x + BOX.width / 2, y: y + BOX.height / 2 };
  };
  const nodes: TourNode[] = (Object.keys(chapter.places) as BoxId[]).map((id) => ({
    id,
    type: "box",
    position: corner(id),
    ...BOX,
    data: {},
  }));
  const edges: TourEdge[] = linksIn(beats).map(([a, b]) => ({
    id: `${a}:${b}`,
    source: a,
    target: b,
    type: "link",
    data: { from: middle(a), to: middle(b) },
  }));
  return { nodes, edges };
}

function Box({ id }: NodeProps<TourNode>) {
  const { beat, shown } = useScene();
  const [name, tech] = NAMES[id as BoxId];
  const state = shown[id as BoxId];
  const busy = beat.packets.some((packet) => packet.from === id || packet.to === id);
  return (
    <div className={`tour-box${busy ? " busy" : ""}${state?.down ? " down" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <div className="tour-box-title">
        <strong>{name}</strong>
        <span>{tech}</span>
      </div>
      {state?.down && <p className="tour-down">✕ Down</p>}
      <ul>
        {state?.rows.map((row) => (
          <li key={row.id} className={row.tone}>
            {row.text}
          </li>
        ))}
      </ul>
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

function Link({ source, target, data }: EdgeProps<TourEdge>) {
  const { beat, playId, onLanded } = useScene();
  const { from, to } = data!;
  const travels = (packet: Packet, a: string, b: string) => packet.from === a && packet.to === b;
  const onThisLink = beat.packets.filter((p) => travels(p, source, target) || travels(p, target, source));
  const last = beat.packets.length - 1;

  if (onThisLink.length === 0) return <Arrow line={between(from, to)} className="arrow plain" />;
  // With traffic both ways, the arrow follows whichever goes last.
  const final = onThisLink.at(-1)!;
  const forward = final.from === source;
  return (
    <>
      <Arrow
        key={playId}
        line={forward ? between(from, to) : between(to, from)}
        className={`arrow active ${final.kind}`}
      />
      {onThisLink.map((packet) => {
        const [a, b] = packet.from === source ? [from, to] : [to, from];
        const group = onThisLink.filter((p) => p.from === packet.from && p.wave === packet.wave);
        const place = group.indexOf(packet);
        const index = beat.packets.indexOf(packet);
        return (
          <Pill
            key={`${playId}-${index}`}
            packet={packet}
            path={packetPath(a, b, place - (group.length - 1) / 2)}
            delay={(packet.wave ?? 0) * WAVE_MS + place * STAGGER_MS}
            onLanded={index === last ? onLanded : undefined}
          />
        );
      })}
    </>
  );
}

type PillProps = { packet: Packet; path: Line; delay: number; onLanded?: () => void };

function Pill({ packet, path, delay, onLanded }: PillProps) {
  const style = {
    "--sx": path.x1,
    "--sy": path.y1,
    "--tx": path.x2,
    "--ty": path.y2,
    animationDelay: `${delay}ms`,
  } as CSSProperties;
  return (
    <g className={`packet ${packet.kind}`} style={style} onAnimationEnd={onLanded}>
      <rect
        x={-PILL.width / 2}
        y={-PILL.height / 2}
        {...PILL}
        rx={packet.kind === "query" ? 3 : PILL.height / 2}
      />
      <text textAnchor="middle" dominantBaseline="central">
        {packet.label}
      </text>
    </g>
  );
}

// How far a box of this size reaches from its middle in a direction.
function reach(size: { width: number; height: number }, dx: number, dy: number): number {
  return Math.min(
    dx === 0 ? Infinity : size.width / 2 / Math.abs(dx),
    dy === 0 ? Infinity : size.height / 2 / Math.abs(dy),
  );
}

function direction(a: Point, b: Point) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  return { dx: (b.x - a.x) / length, dy: (b.y - a.y) / length };
}

// A line from the edge of one box to the edge of another.
function between(a: Point, b: Point): Line {
  const { dx, dy } = direction(a, b);
  const edge = reach(BOX, dx, dy) + 5;
  return { x1: a.x + dx * edge, y1: a.y + dy * edge, x2: b.x - dx * edge, y2: b.y - dy * edge };
}

// Packets slide out from under one box and stop beside the next. Several at once
// travel side by side.
function packetPath(a: Point, b: Point, offset: number): Line {
  const { dx, dy } = direction(a, b);
  const start = reach(BOX, dx, dy) - reach(PILL, dx, dy);
  const end = reach(BOX, dx, dy) + reach(PILL, dx, dy) + ARROW_ROOM;
  const flat = Math.abs(dx) >= Math.abs(dy);
  const shift = offset * (flat ? PILL.height + 3 : PILL.width + 3);
  const [sx, sy] = flat ? [0, shift] : [shift, 0];
  return {
    x1: a.x + dx * start + sx,
    y1: a.y + dy * start + sy,
    x2: b.x - dx * end + sx,
    y2: b.y - dy * end + sy,
  };
}
