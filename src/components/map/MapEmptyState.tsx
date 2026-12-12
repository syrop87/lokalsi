/** Shown over an empty map: no upcoming events yet, so point the user to "Dodaj wydarzenie". */
export default function MapEmptyState() {
  return (
    // pointer-events-none keeps the map draggable under the card.
    <div className="pointer-events-none absolute top-2 right-2 left-14 z-[1000] flex justify-center">
      <div
        role="status"
        className="bg-card text-card-foreground w-full max-w-sm rounded-lg border px-4 py-3 text-center text-sm shadow-lg"
      >
        <p className="font-semibold">Brak nadchodzących wydarzeń w okolicy.</p>
        <p className="text-muted-foreground">Dodaj pierwsze — kliknij „Dodaj wydarzenie”.</p>
      </div>
    </div>
  );
}
