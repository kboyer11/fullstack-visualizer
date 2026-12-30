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
import { useEffect, useRef, type RefObject } from "react";
import { useMediaQuery } from "./useMediaQuery";

type ActorNode = Node<{ label: string; tech: string; role: string; vertical: boolean }, "actor">;
type LinkEdge = Edge<Record<string, never>, "link">;

const ACTORS = [
  { id: "browser", label: "Browser", tech: "React", role: "Shows the page" },
  { id: "api", label: "API", tech: "Express", role: "Checks the rules" },
  { id: "db", label: "Database", tech: "PostgreSQL", role: "Stores the tickets" },
];

const NODE_WIDTH = 180;
const NODE_HEIGHT = 110;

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

export default function Diagram() {
  const vertical = useMediaQuery("(max-width: 640px)");

  const panel = useRef<HTMLDivElement>(null);

  return (
    <div ref={panel} className="diagram" role="group" aria-label="Diagram: browser, API, and database">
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

function ActorCard({ data }: NodeProps<ActorNode>) {
  return (
    <div className="actor">
      <Handle type="target" position={data.vertical ? Position.Top : Position.Left} />
      <strong>{data.label}</strong>
      <span className="actor-tech">{data.tech}</span>
      <span className="actor-role">{data.role}</span>
      <Handle type="source" position={data.vertical ? Position.Bottom : Position.Right} />
    </div>
  );
}

function Link({ sourceX, sourceY, targetX, targetY }: EdgeProps<LinkEdge>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  return <BaseEdge path={path} className="link" />;
}
