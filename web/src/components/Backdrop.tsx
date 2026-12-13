/** Sfondo decorativo con il logo di Quota. */
export function Backdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-canvas"
    >
      <div className="absolute inset-0 grid place-items-center">
        <div className="backdrop-mark">
          <img
            src="/backdrop-mark.webp"
            alt=""
            draggable={false}
            className="backdrop-drift w-[min(78vmin,860px)] max-w-none select-none"
          />
        </div>
      </div>
    </div>
  );
}
