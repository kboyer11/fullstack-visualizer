export type Seat = { id: number; label: string; taken: boolean };

export async function fetchSeats(): Promise<Seat[]> {
  const res = await fetch("/api/seats");
  if (!res.ok) throw new Error(`API returned ${res.status}`);
  return res.json();
}

export async function buyTicket(seatId: number, buyerName: string): Promise<void> {
  const res = await fetch("/api/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seatId, buyerName }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `API returned ${res.status}`);
  }
}
