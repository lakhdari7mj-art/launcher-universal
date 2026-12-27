/** Avance par petits pas, 30 par seconde : ce tour de cadre est redessiné à chaque pas. Adapté de Border Beam (Magic UI, licence MIT) : en CSS, pour s'arrêter avec la fenêtre. */
export function BorderBeam({ size = 90 }: { size?: number }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[inherit] border border-transparent mask-[linear-gradient(transparent,transparent),linear-gradient(#000,#000)] mask-intersect [mask-clip:padding-box,border-box] motion-reduce:hidden in-[.light]:hidden"
    >
      <div
        className="absolute aspect-square animate-beam bg-linear-to-l from-ring via-primary to-transparent"
        style={{ width: size, offsetPath: `rect(0 auto auto 0 round ${size}px)` }}
      />
    </div>
  );
}
