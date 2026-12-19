import { useEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Pause, Play } from 'lucide-react'

// Project the cut panels onto a common base. Only their separation changes during assembly.
export function Assembly() {
  const [time, seek] = useState(0),
    [playing, play] = useState(false),
    [large, expand] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const update = () => expand(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange', update)
    return () => document.removeEventListener('fullscreenchange', update)
  }, [])
  useEffect(() => {
    if (!playing) return
    let last = performance.now(),
      frame = 0
    function tick(now: number) {
      const delta = (now - last) / 1000
      seek((t) => Math.min(18, t + delta))
      last = now
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing])
  useEffect(() => {
    if (time === 18) play(false)
  }, [time])
  const gap = (start: number) =>
    0.5 + Math.cos(Math.min(1, Math.max(0, (time - start) / 6)) * Math.PI) * 0.5
  const y = gap(0) * 75,
    x = gap(4) * 70,
    d = gap(8) * 55,
    z = gap(12) * 50
  return (
    <div ref={root} className="demoBox">
      <svg viewBox="0 0 570 362" role="img" aria-label="Cardboard desk organizer assembly">
        <defs>
          <linearGradient id="board">
            <stop stopColor="#b37542" />
            <stop offset="1" stopColor="#deac70" />
          </linearGradient>
          <pattern id="flute" patternUnits="userSpaceOnUse" width="7" height="7">
            <path d="M2 0v7" stroke="#532909" opacity=".15" />
          </pattern>
          <pattern id="edge" width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="5" height="5" fill="#eac287" />
            <path d="m0 0 2.5 5L5 0" stroke="#6c401d" fill="none" />
          </pattern>
          <filter id="soft">
            <feGaussianBlur stdDeviation="13" />
          </filter>
          <g id="side">
            <path d="M0 0v-65q52-29 104-100V-59Z" fill="url(#board)" />
            <path d="M0 0v-65q52-29 104-100V-59Z" fill="url(#flute)" />
            <path d="M0 0v-65q52-29 104-100" stroke="url(#edge)" strokeWidth="6" fill="none" />
          </g>
        </defs>
        <ellipse cx="275" cy="305" rx="175" ry="21" fill="#25370c" opacity=".36" filter="url(#soft)" />
        <g transform="matrix(1 .15 0 1 108 221)" stroke="#704721" strokeLinejoin="round">
          <g stroke="white" strokeWidth="2" strokeDasharray="4 5" opacity={gap(10)}>
            <path
              d={`M${-x} 0H0M${235 + x} 0H235M104 -59v${-y}M339 -59v${-y}M0 0l${-z} ${z * 0.57}M235 0l${-z} ${z * 0.57}`}
            />
            {[78, 156].map((i) => (
              <path key={i} d={`M${i} 0v${-d}m104 -59v${d}`} />
            ))}
          </g>
          <g transform={`translate(104 ${-59 - y})`}>
            <rect y="-106" width="235" height="106" fill="url(#board)" />
            <rect y="-106" width="235" height="106" fill="url(#flute)" />
            <path d="M0-106h235V0" stroke="url(#edge)" strokeWidth="6" fill="none" />
          </g>
          <path d="M0 0l104-59h235L235 0Z" fill="#e1b581" />
          <path d="M0 0h235l104-59" fill="none" strokeWidth="7" stroke="url(#edge)" />
          {[-x, 78, 156, 235 + x].map((n, i) => (
            <use key={i} href="#side" x={n} y={i === 1 || i === 2 ? -d : 0} />
          ))}
          <g transform={`translate(${-z} ${z * 0.57})`}>
            <rect width="235" height="49" y="-49" fill="url(#board)" />
            <rect width="235" height="49" y="-49" fill="url(#flute)" />
            <path d="M0 -49H235" strokeWidth="6" stroke="url(#edge)" />
          </g>
        </g>
      </svg>
      <div className="actions">
        <button
          aria-label={playing ? 'Pause demo' : 'Play demo'}
          onClick={() => {
            if (time === 18) seek(0)
            play(!playing)
          }}
        >
          {playing ? <Pause /> : <Play fill="currentColor" />}
        </button>
        0:{Math.floor(time).toString().padStart(2, '0')}
        <input
          aria-label="Assembly position"
          type="range"
          min={0}
          max={18}
          step=".01"
          value={time}
          onChange={(e) => seek(+e.target.value)}
        />
        0:18
        <button
          aria-label={large ? 'Exit full screen' : 'Full screen demo'}
          onClick={() => (large ? document.exitFullscreen() : root.current?.requestFullscreen?.())}
        >
          {large ? <Minimize /> : <Maximize />}
        </button>
      </div>
    </div>
  )
}
