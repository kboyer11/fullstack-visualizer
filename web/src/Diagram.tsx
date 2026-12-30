import {
  BaseEdge,
  getStraightPath,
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
const NODE_HEIGHT = 235;
const PACKET_WIDTH = 76;
const PACKET_HEIGHT = 30;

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

function Link({ source, target, sourceX, sourceY, targetX, targetY }: EdgeProps<LinkEdge>) {
  const { step, run, onLanded } = useMoment();
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const forward = step?.from === source && step.to === target;
  const backward = step?.from === target && step.to === source;

  // Keep the whole packet visible: start and stop just outside the boxes.
  const vertical = sourceX === targetX;
  const gapX = vertical ? 0 : PACKET_WIDTH / 2 + 4;
  const gapY = vertical ? PACKET_HEIGHT / 2 + 4 : 0;
  const start = { x: sourceX + gapX, y: sourceY + gapY };
  const end = { x: targetX - gapX, y: targetY - gapY };
  const [from, to] = forward ? [start, end] : [end, start];
  const ends = { "--sx": from.x, "--sy": from.y, "--tx": to.x, "--ty": to.y };
  return (
    <>
      <BaseEdge path={path} className="link" />
      {step && (forward || backward) && (
        <Packet key={run} step={step} style={ends as CSSProperties} onLanded={onLanded} />
      )}
    </>
  );
}

type PacketProps = { step: Step; style: CSSProperties; onLanded: () => void };

function Packet({ step, style, onLanded }: PacketProps) {
  const { kind, label } = describePacket(step);
  return (
    <g className={`packet ${kind}`} style={style} onAnimationEnd={onLanded}>
      <rect
        x={-PACKET_WIDTH / 2}
        y={-PACKET_HEIGHT / 2}
        width={PACKET_WIDTH}
        height={PACKET_HEIGHT}
        rx={kind === "query" ? 2 : PACKET_HEIGHT / 2}
      />
      <text textAnchor="middle" dominantBaseline="central">
        {label}
      </text>
    </g>
  );
}

type PacketKind = "request" | "query" | "success" | "error";

function describePacket(step: Step): { kind: PacketKind; label: string } {
  if (step.type === "browser.send") return { kind: "request", label: "POST" };
  if (step.status === "error") {
    return { kind: "error", label: `✕ ${step.detail.status ?? "error"}` };
  }
  if (step.type === "browser.receive") return { kind: "success", label: `✓ ${step.detail.status}` };
  if (step.to === "db") return { kind: "query", label: "SQL" };
  return { kind: "success", label: "✓ rows" };
}
