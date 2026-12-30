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
import { createContext, useContext, useEffect, useRef, type CSSProperties, type RefObject } from "react";
import type { Step } from "./trace";
import { useMediaQuery } from "./useMediaQuery";
import type { Replay } from "./useReplay";

type ActorNode = Node<{ label: string; tech: string; role: string; vertical: boolean }, "actor">;
type LinkEdge = Edge<Record<string, never>, "link">;

const ACTORS = [
  { id: "browser", label: "Browser", tech: "React", role: "Shows the page" },
  { id: "api", label: "API", tech: "Express", role: "Checks the rules" },
  { id: "db", label: "Database", tech: "PostgreSQL", role: "Stores the tickets" },
];

const NODE_WIDTH = 180;
const NODE_HEIGHT = 110;
const PACKET_WIDTH = 76;
const PACKET_HEIGHT = 30;

function buildNodes(vertical: boolean): ActorNode[] {
  return ACTORS.map(({ id, ...data }, i) => ({
    id,
    type: "actor",
    position: vertical ? { x: 0, y: i * 220 } : { x: i * 350, y: 0 },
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

// Nodes and edges read the current step from here, so the arrays above never change.
const ReplayContext = createContext<Pick<Replay, "steps" | "index" | "step" | "run">>({
  steps: [],
  index: 0,
  step: undefined,
  run: 0,
});

export default function Diagram({ replay }: { replay: Replay }) {
  const vertical = useMediaQuery("(max-width: 640px)");

  const panel = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={panel}
      className={replay.paused ? "diagram paused" : "diagram"}
      role="group" aria-label="Diagram: browser, API, and database">
      <ReplayContext value={replay}>
        <ReactFlow
          key={vertical ? "column" : "row"}
          nodes={vertical ? NODES.column : NODES.row}
          edges={EDGES}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          forceColorMode="light"
          fitView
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
      </ReplayContext>
    </div>
  );
}

// React Flow only fits the diagram once, so fit it again when the panel resizes.
function FitOnResize({ panel }: { panel: RefObject<HTMLDivElement | null> }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const observer = new ResizeObserver(() => void fitView());
    observer.observe(panel.current!);
    return () => observer.disconnect();
  }, [fitView, panel]);
  return null;
}

function ActorCard({ id, data }: NodeProps<ActorNode>) {
  const { steps, index, step } = useContext(ReplayContext);
  const active = step?.to === id;
  // The first failed step shows where the request was turned away. It stays marked from then on.
  const failedAt = steps.findIndex((s) => s.status === "error");
  const rejected = failedAt !== -1 && index >= failedAt && steps[failedAt].from === id;
  const arriving = active && step.from !== step.to;

  return (
    <div className={`actor${active ? " active" : ""}${arriving ? " arriving" : ""}${rejected ? " rejected" : ""}`}>
      {rejected && <span className="actor-badge">✕ Rejected here</span>}
      <Handle type="target" position={data.vertical ? Position.Top : Position.Left} />
      <strong>{data.label}</strong>
      <span className="actor-tech">{data.tech}</span>
      <span className="actor-role">{data.role}</span>
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} />
    </div>
  );
}

function Link({ source, target, sourceX, sourceY, targetX, targetY }: EdgeProps<LinkEdge>) {
  const { step, run } = useContext(ReplayContext);
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const forward = step?.from === source && step.to === target;
  const backward = step?.from === target && step.to === source;

  // Keep the whole packet visible: start and stop just outside the boxes.
  const vertical = sourceX === targetX;
  const gapX = vertical ? 0 : PACKET_WIDTH / 2 + 4;
  const gapY = vertical ? PACKET_HEIGHT / 2 + 4 : 0;
  const ends = {
    "--sx": sourceX + gapX,
    "--sy": sourceY + gapY,
    "--tx": targetX - gapX,
    "--ty": targetY - gapY,
  };
  return (
    <>
      <BaseEdge path={path} className="link" />
      {step && (forward || backward) && (
        <Packet key={run} step={step} style={ends as CSSProperties} backward={backward} />
      )}
    </>
  );
}

function Packet({ step, style, backward }: { step: Step; style: CSSProperties; backward: boolean }) {
  const { kind, label } = describePacket(step);
  return (
    <g className={`packet ${kind}${backward ? " backward" : ""}`} style={style}>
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
