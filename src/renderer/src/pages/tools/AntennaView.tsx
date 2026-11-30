interface Props {
  coilDiameterMm: number
  wireDiameterMm: number
  pitchMm: number
  turns: number
}

/** Ellipse squash of the coil's circular section, giving a slight top-down 3D view. */
const TILT = 0.28
const STEPS_PER_TURN = 64

/**
 * To-scale side view of the helix (all units are millimetres, so stroke width = wire diameter).
 * The rear half of every turn is drawn first and darker so the front half reads as in front.
 */
export default function AntennaView({
  coilDiameterMm,
  wireDiameterMm,
  pitchMm,
  turns
}: Props): React.JSX.Element {
  const r = coilDiameterMm / 2
  const height = (turns - 1) * pitchMm
  const ry = r * TILT
  const lead = Math.max(height * 0.15, coilDiameterMm * 0.6, 3)

  // `turns` full turns spread over the calculator's coil height. Angle θ runs around the axis;
  // z grows upward and SVG y grows downward, so y = -z. sin θ < 0 is the half facing the viewer.
  const rise = turns > 0 ? height / turns : 0
  const runs: { front: boolean; pts: string[] }[] = []
  for (let k = 0; k <= turns * STEPS_PER_TURN; k++) {
    const theta = (k / STEPS_PER_TURN) * 2 * Math.PI
    const p = `${(r * Math.cos(theta)).toFixed(3)},${(-(rise * theta) / (2 * Math.PI) - ry * Math.sin(theta)).toFixed(3)}`
    const front = Math.sin(theta) < 0
    const last = runs.at(-1)
    if (last?.front === front) last.pts.push(p)
    else {
      last?.pts.push(p) // share the joint point so front and back halves meet without a gap
      runs.push({ front, pts: [p] })
    }
  }
  const segments = (front: boolean): string[] =>
    runs.filter((s) => s.front === front && s.pts.length > 1).map((s) => s.pts.join(' '))

  // Layout in mm. Text width is estimated (~0.6 em per character) so labels never get clipped.
  const font = Math.max(coilDiameterMm, height, 10) * 0.06
  const gap = font * 1.2
  const half = wireDiameterMm / 2
  const textW = (t: string): number => t.length * font * 0.6
  const diamLabel = `⌀ ${coilDiameterMm.toFixed(2)} mm`
  const heightLabel = `${height.toFixed(1)} mm`
  const turnsLabel = `${turns} turns · pitch ${pitchMm} mm`
  const yDiam = -height - ry - half - gap // diameter dimension sits above the coil
  const xHeight = r + half + gap // height dimension to the right
  const connR = Math.max(wireDiameterMm * 0.9, font * 0.3)
  const minX = Math.min(-r - half - gap, -textW(diamLabel) / 2 - font)
  const maxX = Math.max(
    xHeight + font * 0.6 + Math.max(textW(heightLabel), textW(turnsLabel)) + font,
    r + connR + font * 0.4 + textW('feed') + font
  )
  const minY = yDiam - font * 1.8
  const maxY = lead + connR + font
  const dim = 'var(--mantine-color-dimmed)'

  return (
    <svg
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      width="100%"
      height="100%"
      style={{ display: 'block' }}
      role="img"
      aria-label={`Helix: ${turns} turns, ${coilDiameterMm.toFixed(2)} mm diameter, ${pitchMm} mm pitch`}
    >
      {/* Former (winding tube) */}
      <rect
        x={-r + wireDiameterMm / 2}
        y={-height - ry}
        width={Math.max(0, 2 * r - wireDiameterMm)}
        height={height + 2 * ry}
        fill="var(--mantine-color-default-border)"
        opacity={0.35}
      />
      {segments(false).map((pts, i) => (
        <polyline
          key={`b${i}`}
          points={pts}
          fill="none"
          stroke="#7a4a22"
          strokeWidth={wireDiameterMm}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {/* Feed lead from the first turn straight down to the connector */}
      <line
        x1={r}
        y1={0}
        x2={r}
        y2={lead}
        stroke="#c87533"
        strokeWidth={wireDiameterMm}
        strokeLinecap="round"
      />
      <circle cx={r} cy={lead} r={connR} fill="#e8b04a" />
      {segments(true).map((pts, i) => (
        <polyline
          key={`f${i}`}
          points={pts}
          fill="none"
          stroke="#d4833c"
          strokeWidth={wireDiameterMm}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}

      {/* Dimensions */}
      <g stroke={dim} strokeWidth={font * 0.06} fill={dim} fontSize={font}>
        {/* Diameter, above the coil */}
        <line x1={-r} y1={yDiam} x2={r} y2={yDiam} />
        <line x1={-r} y1={yDiam - font * 0.4} x2={-r} y2={yDiam + font * 0.4} />
        <line x1={r} y1={yDiam - font * 0.4} x2={r} y2={yDiam + font * 0.4} />
        <text x={0} y={yDiam - font * 0.5} stroke="none" textAnchor="middle">
          {diamLabel}
        </text>
        {height > 0 && (
          <>
            {/* Height, to the right */}
            <line x1={xHeight} y1={0} x2={xHeight} y2={-height} />
            <line x1={xHeight - font * 0.4} y1={0} x2={xHeight + font * 0.4} y2={0} />
            <line x1={xHeight - font * 0.4} y1={-height} x2={xHeight + font * 0.4} y2={-height} />
            <text
              x={xHeight + font * 0.6}
              y={-height / 2 - font * 0.6}
              stroke="none"
              dominantBaseline="middle"
            >
              {heightLabel}
            </text>
            <text
              x={xHeight + font * 0.6}
              y={-height / 2 + font * 0.7}
              stroke="none"
              dominantBaseline="middle"
            >
              {turnsLabel}
            </text>
          </>
        )}
        <text x={r + connR + font * 0.4} y={lead} stroke="none" dominantBaseline="middle">
          feed
        </text>
      </g>
    </svg>
  )
}
