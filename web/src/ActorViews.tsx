import type { GateState, Scene } from "./scene";

const BROWSER_STATUS = {
  idle: "Waiting for a click",
  sending: "Building the request…",
  waiting: "Waiting for the reply…",
  sold: "✓ Seat is yours",
  refused: "✕ Purchase refused",
};

export function BrowserView({ scene }: { scene: Scene }) {
  const { order, browser } = scene;
  const taken = browser.phase === "sold" || browser.seatWasTaken;
  return (
    <>
      <div className="mini-page">
        <span className={`mini-seat${taken ? " taken" : ""}${browser.phase === "sold" ? " pop" : ""}`}>
          {order?.seatLabel ?? "?"}
        </span>
        <span className="mini-name">{order?.buyerName ?? "Name"}</span>
        <span className={browser.phase === "sending" ? "mini-buy clicked" : "mini-buy"}>Buy</span>
      </div>
      {order && browser.phase === "sending" && (
        <pre className="mini-json">
          <span>{"{"}</span>
          <span>{`  "seatId": ${order.seatId},`}</span>
          <span>{`  "buyerName": ${JSON.stringify(order.buyerName)}`}</span>
          <span>{"}"}</span>
        </pre>
      )}
      {browser.httpStatus !== null && <p className="mini-http pop">HTTP {browser.httpStatus}</p>}
      <p className={`mini-status ${browser.phase}`}>{BROWSER_STATUS[browser.phase]}</p>
    </>
  );
}

const GATE_MARKS: Record<GateState, string> = {
  idle: "",
  active: "…",
  passed: "✓",
  failed: "✕",
  skipped: "–",
};

export function ApiView({ scene }: { scene: Scene }) {
  return (
    <ol className="gates">
      {scene.gates.map(({ name, state }) => (
        <li key={name} className={`gate ${state}`}>
          <span key={state} className="gate-mark">
            {GATE_MARKS[state]}
          </span>
          {name}
          {state === "skipped" && <small>not reached</small>}
        </li>
      ))}
    </ol>
  );
}

export function DatabaseView({ scene }: { scene: Scene }) {
  const { order, db } = scene;
  const looking = db.phase !== "idle";
  return (
    <>
      <div className="table">
        <div className="table-name">seats</div>
        {db.seatRows.map((row) => (
          <div
            key={row.id}
            className={looking && row.id === order?.seatId ? "table-row match" : "table-row"}
          >
            <span>{row.id}</span>
            <span>{row.label}</span>
          </div>
        ))}
        {db.seatRows.length === 0 && <div className="table-row empty">…</div>}
        {db.phase === "lookup" && <div className="scan" />}
      </div>
      <div className="table">
        <div className="table-name">tickets</div>
        {!looking && <div className="table-row empty">…</div>}
        {db.phase === "lookup" && (
          <div className={`table-row late ${db.ticketFound ? "conflict" : "empty"}`}>
            {db.ticketFound
              ? `Seat ${order?.seatId} has a ticket`
              : `None for seat ${order?.seatId}`}
          </div>
        )}
        {db.phase === "saved" && (
          <div className="table-row new">
            <span>#{db.ticketId}</span>
            <span>seat {order?.seatId}</span>
            <span className="cut">{order?.buyerName}</span>
          </div>
        )}
        {db.phase === "blocked" && (
          <>
            <div className="table-row conflict">Seat {order?.seatId} has a ticket</div>
            <div className="table-row bounce">
              <span>seat {order?.seatId}</span>
              <span className="cut">{order?.buyerName}</span>
            </div>
            <div className="unique late">✕ Blocked by the UNIQUE rule</div>
          </>
        )}
      </div>
    </>
  );
}
