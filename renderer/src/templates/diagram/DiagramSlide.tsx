import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import {
  clipEdgeToBoxEdge,
  computeLayeredDiagramLayout,
  type DiagramDirection,
  type DiagramRole,
} from './layout';
import type { BgStyle, ThemePreset } from '../../themes';

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  kind?: 'primary' | 'accent' | 'neutral' | string;
  role?: DiagramRole | string;
  layer?: number;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label?: string;
}

export interface DiagramSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  nodes?: DiagramNode[];
  edges?: DiagramEdge[];
  caption?: string;
  direction?: DiagramDirection | string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
}

function renderRoleIcon(role: DiagramRole | null, x: number, y: number, color: string) {
  if (!role) return null;
  const gProps = {
    transform: `translate(${x}, ${y})`,
    fill: 'none',
    stroke: color,
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (role) {
    case 'db':
      return (
        <g {...gProps} data-role-icon="db">
          <ellipse cx="10" cy="4.5" rx="7.5" ry="3" />
          <path d="M2.5 4.5v11c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3v-11" />
          <path d="M2.5 10c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3" />
        </g>
      );
    case 'cache':
      return (
        <g {...gProps} data-role-icon="cache">
          <polygon points="11 2 4 11 10 11 9 18 16 9 10 9 11 2" />
        </g>
      );
    case 'queue':
      return (
        <g {...gProps} data-role-icon="queue">
          <rect x="2.5" y="4" width="15" height="3.5" rx="1" />
          <rect x="2.5" y="9" width="15" height="3.5" rx="1" />
          <rect x="2.5" y="14" width="15" height="3.5" rx="1" />
        </g>
      );
    case 'api':
      return (
        <g {...gProps} data-role-icon="api">
          <path d="M7 5L2.5 10 7 15" />
          <path d="M13 5l4.5 5L13 15" />
          <line x1="11.2" y1="4" x2="8.8" y2="16" />
        </g>
      );
    case 'client':
      return (
        <g {...gProps} data-role-icon="client">
          <rect x="2.5" y="3.5" width="15" height="10.5" rx="1.8" />
          <line x1="7" y1="17" x2="13" y2="17" />
          <line x1="10" y1="14" x2="10" y2="17" />
        </g>
      );
  }
}

export default function DiagramSlide({
  slideNumber = 4,
  totalSlides = 5,
  headline = 'Architecture Overview',
  nodes = [],
  edges = [],
  caption = '',
  direction = 'LR',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
}: DiagramSlideProps) {
  const safeNodes = nodes.length > 0 ? nodes.slice(0, 6) : [
    { id: 'n1', label: 'Client', role: 'client', kind: 'neutral' as const },
    { id: 'n2', label: 'API Gateway', role: 'api', kind: 'primary' as const },
    { id: 'n3', label: 'Postgres', role: 'db', kind: 'accent' as const },
  ];
  const safeEdges = edges.slice(0, 12);

  const layout = computeLayeredDiagramLayout(safeNodes, safeEdges, direction, 860, 380);
  const { positioned, byId, viewBoxWidth, viewBoxHeight } = layout;

  const fillFor = (kind?: string) => {
    if (kind === 'primary') return 'var(--surface-card-accent, rgba(0, 173, 216, 0.14))';
    if (kind === 'accent') return 'var(--badge-ai-bg, rgba(139, 92, 246, 0.16))';
    return 'var(--diagram-node-fill, #111827)';
  };

  const strokeFor = (kind?: string) => {
    if (kind === 'primary') return 'var(--color-tertiary, #00ADD8)';
    if (kind === 'accent') return 'var(--color-neon-ai, #8B5CF6)';
    return 'var(--diagram-node-stroke, #475569)';
  };

  const renderedEdges = safeEdges
    .map((edge, i) => {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      if (!from || !to) return null;
      const start = clipEdgeToBoxEdge(from, to, 4);
      const end = clipEdgeToBoxEdge(to, from, 8);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const edgeLength = Math.hypot(dx, dy);
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const labelText = typeof edge.label === 'string' ? edge.label.trim() : '';
      const fontSize = labelText.length <= 8 ? 19 : 18;
      const charW = fontSize * 0.62;
      const labelW = labelText ? Math.max(82, Math.ceil(labelText.length * charW + 26)) : 0;
      const isShortHorizontal = labelText && Math.abs(dy) < 20 && edgeLength < labelW + 14;
      const pillY = isShortHorizontal ? midY - 32 : midY;
      return { i, start, end, midX, pillY, labelText, labelW, fontSize };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="ARCHITECTURE"
      badgeClass="badge-ai"
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="diagram-content">
        <div className="diagram-header">
          <div className="accent-line"></div>
          <h2 className="diagram-title">{headline}</h2>
        </div>

        <div className="diagram-canvas">
          <svg
            viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
            width="100%"
            height={viewBoxHeight}
            data-direction={layout.direction}
            data-lane-count={layout.laneCount}
            role="img"
            aria-label={headline}
          >
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--diagram-edge, var(--color-tertiary, #00ADD8))" />
              </marker>
            </defs>

            {renderedEdges.map(({ i, start, end }) => (
              <line
                key={`edge-line-${i}`}
                x1={start.x}
                y1={start.y}
                x2={end.x}
                y2={end.y}
                stroke="var(--diagram-edge, var(--color-tertiary, #00ADD8))"
                strokeWidth="2.5"
                strokeDasharray="6 4"
                markerEnd="url(#arrow)"
              />
            ))}

            {positioned.map((pos) => {
              const { node, role } = pos;
              const stroke = strokeFor(node.kind);
              const iconColor = stroke === 'var(--diagram-node-stroke, #475569)'
                ? 'var(--color-tertiary, #00ADD8)'
                : stroke;
              const hasRoleIcon = Boolean(role);
              const textOffsetY = node.sublabel ? -4 : 7;

              return (
                <g key={node.id} data-layer={pos.layer} data-role={role ?? undefined}>
                  <rect
                    x={pos.x}
                    y={pos.y}
                    width={pos.w}
                    height={pos.h}
                    rx="14"
                    fill={fillFor(node.kind)}
                    stroke={stroke}
                    strokeWidth="2"
                  />
                  {hasRoleIcon && renderRoleIcon(role, pos.x + 16, pos.y + 16, iconColor)}
                  {hasRoleIcon && (
                    <text
                      x={pos.x + 42}
                      y={pos.y + 30}
                      textAnchor="start"
                      fill="var(--diagram-muted, #94A3B8)"
                      fontSize="11"
                      fontWeight="700"
                      letterSpacing="0.08em"
                      fontFamily="var(--font-mono, monospace)"
                    >
                      {role!.toUpperCase()}
                    </text>
                  )}
                  <text
                    x={pos.cx}
                    y={hasRoleIcon ? (node.sublabel ? pos.cy + 8 : pos.cy + 14) : pos.cy + textOffsetY}
                    textAnchor="middle"
                    fill="var(--diagram-ink, #F8FAFC)"
                    fontSize="20"
                    fontWeight="700"
                    fontFamily="var(--font-headings, sans-serif)"
                  >
                    {node.label}
                  </text>
                  {node.sublabel && (
                    <text
                      x={pos.cx}
                      y={hasRoleIcon ? pos.cy + 32 : pos.cy + 22}
                      textAnchor="middle"
                      fill="var(--diagram-muted, #94A3B8)"
                      fontSize="14"
                      fontFamily="var(--font-mono, monospace)"
                    >
                      {node.sublabel}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Render edge label pills on top of nodes so labels are never occluded */}
            {renderedEdges.map(({ i, midX, pillY, labelText, labelW, fontSize }) =>
              labelText ? (
                <g key={`edge-label-${i}`} className="diagram-edge-label">
                  <rect
                    x={midX - labelW / 2}
                    y={pillY - 17}
                    width={labelW}
                    height={34}
                    rx="8"
                    fill="var(--diagram-pill-bg, #0B0F19)"
                    stroke="var(--diagram-edge, rgba(34, 211, 238, 0.42))"
                    strokeWidth="1.5"
                  />
                  <text
                    x={midX}
                    y={pillY + 6}
                    textAnchor="middle"
                    fill="var(--diagram-ink, #E2E8F0)"
                    fontSize={String(fontSize)}
                    fontWeight="600"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {labelText}
                  </text>
                </g>
              ) : null
            )}
          </svg>
        </div>

        {caption && (
          <div className="diagram-caption">{caption}</div>
        )}
      </div>
    </SlideWrapper>
  );
}
