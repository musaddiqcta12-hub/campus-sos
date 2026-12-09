import type { Zone } from '../types';

export function FloorPlan({
  zones,
  highlightCode,
  floor,
  buildingName,
}: {
  zones: Pick<Zone, 'code' | 'name' | 'mapX' | 'mapY' | 'floor'>[];
  highlightCode?: string;
  floor: number;
  buildingName?: string;
}) {
  const rooms = zones.filter((z) => z.floor === floor);

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-[#0c0c10]">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
          Indoor plan · Floor {floor}
        </span>
        {buildingName && <span className="truncate text-[10px] text-zinc-500">{buildingName}</span>}
      </div>
      <svg viewBox="0 0 100 70" className="h-auto w-full" role="img" aria-label="Indoor floor plan">
        <defs>
          <pattern id="grid" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#1f1f25" strokeWidth="0.25" />
          </pattern>
        </defs>
        <rect width="100" height="70" fill="url(#grid)" />
        <rect x="4" y="5" width="92" height="60" rx="2" fill="none" stroke="#3a3a44" strokeWidth="0.7" />
        <rect x="42" y="30" width="16" height="10" rx="1.5" fill="#18181d" stroke="#3a3a44" strokeWidth="0.5" />
        <text x="50" y="36.5" textAnchor="middle" fill="#71717a" fontSize="3.2" fontWeight="700">
          STAIRS
        </text>
        {rooms.map((room) => {
          const x = room.mapX * 100 - 18;
          const y = room.mapY * 70 - 12;
          const active = room.code === highlightCode;
          return (
            <g key={room.code}>
              <rect
                x={x}
                y={y}
                width="36"
                height="24"
                rx="2"
                fill={active ? 'rgba(225,29,46,.19)' : '#141418'}
                stroke={active ? '#e11d2e' : '#2f2f38'}
                strokeWidth={active ? 1.2 : 0.5}
                className={active ? 'animate-pulse' : undefined}
              />
              <text
                x={room.mapX * 100}
                y={room.mapY * 70 - 1}
                textAnchor="middle"
                fill={active ? '#fca5a5' : '#a1a1aa'}
                fontSize="3"
                fontWeight="700"
              >
                {room.name.replace(/^\d\w\w Floor · /, '')}
              </text>
              <text
                x={room.mapX * 100}
                y={room.mapY * 70 + 4}
                textAnchor="middle"
                fill={active ? '#e11d2e' : '#52525b'}
                fontSize="2.4"
              >
                {room.code}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
