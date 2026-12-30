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
import "./diagram.css";
import "./views.css";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { ApiView, BrowserView, DatabaseView } from "./ActorViews";
import type { Seat } from "./api";
import { buildScene, type Scene } from "./scene";
import type { Step } from "./trace";
import { useMediaQuery } from "./useMediaQuery";
import type { Replay } from "./useReplay";

type ActorNode = Node<{ label: string; tech: string; vertical: boolean }, "actor">;
type LinkEdge = Edge<Record<string, never>, "link">;

const ACTORS = [
  { id: "browser", label: "Browser", tech: "React" },
  { id: "api", label: "API", tech: "Express" },
  { id: "db", label: "Database", tech: "PostgreSQL" },
];

const NODE_WIDTH = 240;
const NODE_HEIGHT = 256;
const PACKET_WIDTH = 104;
const PACKET_HEIGHT = 42;
const LANE_SHIFT = 10; // distance of each lane from the middle of the link

function buildNodes(vertical: boolean): ActorNode[] {
  return ACTORS.map(({ id, ...data }, i) => ({
    id,
    type: "actor",
    position: vertical ? { x: 0, y: i * (NODE_HEIGHT + 110) } : { x: i * (NODE_WIDTH + 210), y: 0 },
    width: NODE_WIDTH,
    height: NODE_HEIGHT,
    data: { ...data, vertical },
  }));
}

const NODES = { row: buildNodes(false), column: buildNodes(true) };
const EDGES: LinkEdge[] = [
  { id: "browser-api", source: "browser", target: "api", type: "link" },
  { id: "api-db", source: "api", target: "db", type: "link" },
];
const NODE_TYPES = { actor: ActorCard };
const EDGE_TYPES = { link: Link };
const VIEWS = { browser: BrowserView, api: ApiView, db: DatabaseView };
const FIT = { padding: 0.03, maxZoom: 1.1 };

// Nodes and edges read the current step from here, so the arrays above never change.
type Moment = Pick<Replay, "steps" | "index" | "step" | "run"> & {
  scene: Scene;
  landed: boolean;
  onLanded: () => void;
};
const MomentContext = createContext<Moment | null>(null);
const useMoment = () => useContext(MomentContext)!;

export default function Diagram({ replay, seats }: { replay: Replay; seats: Seat[] }) {
  const { steps, index, step, run } = replay;
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  // Work inside a box starts when its packet arrives. Using the end of the packet's
  // own animation, not a timer, means pausing holds everything back together.
  const [landedRun, setLandedRun] = useState(-1);
  const landed = reducedMotion || step?.from === step?.to || landedRun === run;
  const moment: Moment = {
    steps,
    index,
    step,
    run,
    landed,
    scene: buildScene(steps, index, landed, seats),
    onLanded: () => setLandedRun(run),
  };

  const vertical = useMediaQuery("(max-width: 640px)");

  const panel = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={panel}
      className={replay.paused ? "diagram paused" : "diagram"}
      role="group"
      aria-label="Diagram: browser, API, and database"
    >
      <MomentContext value={moment}>
        <ReactFlow
          key={vertical ? "column" : "row"}
          nodes={vertical ? NODES.column : NODES.row}
          edges={EDGES}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          forceColorMode="light"
          fitView
          fitViewOptions={FIT}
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
      </MomentContext>
    </div>
  );
}

// React Flow only fits the diagram once, so fit it again when the panel resizes.
function FitOnResize({ panel }: { panel: RefObject<HTMLDivElement | null> }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const observer = new ResizeObserver(() => void fitView(FIT));
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [fitView, panel]);
  return null;
}

function ActorCard({ id, data }: NodeProps<ActorNode>) {
  const { steps, index, step, landed, scene } = useMoment();
  const active = (landed ? step?.to : step?.from) === id;
  // The first failed step shows where the request was turned away. It stays marked from then on.
  const failedAt = steps.findIndex((s) => s.status === "error");
  const rejected = failedAt !== -1 && index >= failedAt && steps[failedAt].from === id;
  const View = VIEWS[id as keyof typeof VIEWS];

  return (
    <div className={`actor${active ? " active" : ""}${rejected ? " rejected" : ""}`}>
      {rejected && <span className="actor-badge">✕ Rejected here</span>}
      <Handle type="target" position={data.vertical ? Position.Top : Position.Left} />
      <div className="actor-title">
        <strong>{data.label}</strong>
        <span>{data.tech}</span>
      </div>
      {/* The caption and step list say the same thing in words. */}
      <div className="actor-view" aria-hidden="true">
        <View scene={scene} />
      </div>
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} />
    </div>
  );
}

// Each link has two lanes: requests go one way, replies come back the other.
function Link({ source, target, sourceX, sourceY, targetX, targetY }: EdgeProps<LinkEdge>) {
  const { steps, index, step, run, scene, onLanded } = useMoment();
  const vertical = sourceX === targetX;

  // A line from box to box, shifted sideways and trimmed so it does not touch them.
  const lane = (shift: number, trim: number) =>
    vertical
      ? { x1: sourceX + shift, y1: sourceY + trim, x2: targetX + shift, y2: targetY - trim }
      : { x1: sourceX + trim, y1: sourceY + shift, x2: targetX - trim, y2: targetY + shift };
  const flip = (l: Line): Line => ({ x1: l.x2, y1: l.y2, x2: l.x1, y2: l.y1 });

  // Packets ride beside their lane, so the arrow stays visible.
  const packetSize = vertical ? PACKET_WIDTH : PACKET_HEIGHT;
  const ride = LANE_SHIFT + 8 + packetSize / 2;
  const trim = (vertical ? PACKET_HEIGHT : PACKET_WIDTH) / 2 + 4;

  return [
    { from: source, to: target, line: lane(-LANE_SHIFT, 6), path: lane(-ride, trim) },
    { from: target, to: source, line: flip(lane(LANE_SHIFT, 6)), path: flip(lane(ride, trim)) },
  ].map(({ from, to, line, path }) => {
    const travels = (s: Step | undefined) => s?.from === from && s.to === to;
    const latest = steps.slice(0, index + 1).filter(travels).at(-1);
    const active = step !== undefined && travels(step);
    const kind = latest ? describePacket(latest, scene).kind : "idle";
    return (
      <g key={from}>
        <Arrow line={line} className={`arrow ${kind}${active ? " active" : ""}`} />
        {active && <Packet key={run} step={step} path={path} onLanded={onLanded} />}
      </g>
    );
  });
}

type Line = { x1: number; y1: number; x2: number; y2: number };

function Arrow({ line, className }: { line: Line; className: string }) {
  const { x1, y1, x2, y2 } = line;
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <g className={className}>
      <line {...line} />
      <path d="M-11,-7 L2,0 L-11,7 Z" transform={`translate(${x2} ${y2}) rotate(${angle})`} />
    </g>
  );
}

type PacketProps = { step: Step; path: Line; onLanded: () => void };

function Packet({ step, path, onLanded }: PacketProps) {
  const { scene } = useMoment();
  const { kind, label, content } = describePacket(step, scene);
  const style = { "--sx": path.x1, "--sy": path.y1, "--tx": path.x2, "--ty": path.y2 };
  return (
    <g className={`packet ${kind}`} style={style as CSSProperties} onAnimationEnd={onLanded}>
      <rect
        x={-PACKET_WIDTH / 2}
        y={-PACKET_HEIGHT / 2}
        width={PACKET_WIDTH}
        height={PACKET_HEIGHT}
        rx={kind === "query" ? 2 : PACKET_HEIGHT / 2}
      />
      <text textAnchor="middle" y={-4}>
        {label}
      </text>
      <text className="packet-content" textAnchor="middle" y={12}>
        {content}
      </text>
    </g>
  );
}

type PacketKind = "request" | "query" | "success" | "error";
type PacketInfo = { kind: PacketKind; label: string; content: string };

// What the packet is, and the real data it carries.
function describePacket(step: Step, { order, db }: Scene): PacketInfo {
  const seat = order?.seatLabel ?? "";
  const buyer = shorten(order?.buyerName ?? "");
  const failed = step.status === "error";
  switch (step.type) {
    case "browser.send":
      return { kind: "request", label: "POST", content: `${seat}, ${buyer}` };
    case "db.check":
      return { kind: "query", label: "SELECT", content: `seat ${seat}` };
    case "db.insert":
      return { kind: "query", label: "INSERT", content: `${seat}, ${buyer}` };
    case "db.check.result":
      if (failed) break;
      return { kind: "success", label: "✓ 1 row", content: db.ticketFound ? "taken" : "free" };
    case "db.insert.result":
      if (failed) break;
      return { kind: "success", label: "✓ Saved", content: `ticket #${db.ticketId}` };
    case "browser.receive":
      return {
        kind: failed ? "error" : "success",
        label: `${failed ? "✕" : "✓"} ${step.detail.status}`,
        content: failed ? "not sold" : `ticket #${db.ticketId}`,
      };
  }
  return { kind: "error", label: "✕ Error", content: String(step.detail.code ?? "") };
}

function shorten(text: string) {
  return text.length > 9 ? `${text.slice(0, 8)}…` : text;
}
