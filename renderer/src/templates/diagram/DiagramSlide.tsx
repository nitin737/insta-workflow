import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import type { BgStyle } from '../../themes';

export interface DiagramNode {
  id: string;
  label: string;
  sublabel?: string;
  kind?: 'primary' | 'accent' | 'neutral';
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
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  isCustomBrandKit?: boolean;
}

export default function DiagramSlide({
  slideNumber = 4,
  totalSlides = 5,
  headline = 'Architecture Overview',
  nodes = [],
  edges = [],
  caption = '',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  isCustomBrandKit = false,
}: DiagramSlideProps) {
  const safeNodes = nodes.length > 0 ? nodes.slice(0, 6) : [
    { id: 'n1', label: 'Input', kind: 'neutral' as const },
    { id: 'n2', label: 'Core Engine', kind: 'primary' as const },
    { id: 'n3', label: 'Output', kind: 'accent' as const },
  ];

  // Arrange nodes cleanly in a 2-column or horizontal flow SVG (viewBox 860 x 380)
  const cols = safeNodes.length <= 3 ? safeNodes.length : Math.ceil(safeNodes.length / 2);
  const rows = safeNodes.length <= 3 ? 1 : 2;
  const boxW = cols === 1 ? 360 : cols === 2 ? 320 : 230;
  const boxH = 92;
  const gapX = cols > 1 ? (860 - cols * boxW) / (cols + 1) : (860 - boxW) / 2;
  const gapY = rows === 1 ? (380 - boxH) / 2 : 76;

  const positions = new Map<string, { x: number; y: number; cx: number; cy: number }>();
  safeNodes.forEach((node, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const x = gapX + col * (boxW + gapX);
    const y = (rows === 1 ? gapY : 38 + row * (boxH + gapY));
    positions.set(node.id, { x, y, cx: x + boxW / 2, cy: y + boxH / 2 });
  });

  const clipToBoxEdge = (
    from: { cx: number; cy: number },
    to: { cx: number; cy: number },
    pad = 6
  ) => {
    const dx = to.cx - from.cx;
    const dy = to.cy - from.cy;
    if (dx === 0 && dy === 0) return { x: from.cx, y: from.cy };
    const hw = boxW / 2 + pad;
    const hh = boxH / 2 + pad;
    const scaleX = dx !== 0 ? hw / Math.abs(dx) : Infinity;
    const scaleY = dy !== 0 ? hh / Math.abs(dy) : Infinity;
    const t = Math.min(scaleX, scaleY);
    return { x: from.cx + dx * t, y: from.cy + dy * t };
  };

  const fillFor = (kind?: string) => {
    if (kind === 'primary') return 'rgba(0, 173, 216, 0.16)';
    if (kind === 'accent') return 'rgba(139, 92, 246, 0.18)';
    return 'rgba(30, 41, 59, 0.85)';
  };

  const strokeFor = (kind?: string) => {
    if (kind === 'primary') return 'var(--color-tertiary, #00ADD8)';
    if (kind === 'accent') return 'var(--color-neon-ai, #8B5CF6)';
    return '#475569';
  };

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
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="diagram-content">
        <div className="diagram-header">
          <div className="accent-line"></div>
          <h2 className="diagram-title">{headline}</h2>
        </div>

        <div className="diagram-canvas">
          <svg viewBox="0 0 860 380" width="100%" height="380" role="img" aria-label={headline}>
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--color-tertiary, #00ADD8)" />
              </marker>
            </defs>

            {(() => {
              const safeEdges = edges.slice(0, 12);
              const renderedEdges = safeEdges
                .map((edge, i) => {
                  const from = positions.get(edge.from);
                  const to = positions.get(edge.to);
                  if (!from || !to) return null;
                  const start = clipToBoxEdge(from, to, 4);
                  const end = clipToBoxEdge(to, from, 8);
                  const dx = end.x - start.x;
                  const dy = end.y - start.y;
                  const edgeLength = Math.hypot(dx, dy);
                  const midX = (start.x + end.x) / 2;
                  const midY = (start.y + end.y) / 2;
                  const labelText = edge.label?.trim();
                  const labelW = labelText ? Math.max(48, labelText.length * 7.2 + 14) : 0;
                  const isShortHorizontal = labelText && Math.abs(dy) < 20 && edgeLength < labelW + 12;
                  const pillY = isShortHorizontal ? midY - 26 : midY;
                  return { i, start, end, midX, pillY, labelText, labelW };
                })
                .filter((e): e is NonNullable<typeof e> => e !== null);

              return (
                <>
                  {renderedEdges.map(({ i, start, end }) => (
                    <line
                      key={`edge-line-${i}`}
                      x1={start.x}
                      y1={start.y}
                      x2={end.x}
                      y2={end.y}
                      stroke="var(--color-tertiary, #00ADD8)"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                      markerEnd="url(#arrow)"
                    />
                  ))}

                  {safeNodes.map((node) => {
                    const pos = positions.get(node.id)!;
                    return (
                      <g key={node.id}>
                        <rect
                          x={pos.x}
                          y={pos.y}
                          width={boxW}
                          height={boxH}
                          rx="14"
                          fill={fillFor(node.kind)}
                          stroke={strokeFor(node.kind)}
                          strokeWidth="2"
                        />
                        <text
                          x={pos.cx}
                          y={node.sublabel ? pos.cy - 6 : pos.cy + 6}
                          textAnchor="middle"
                          fill="#F8FAFC"
                          fontSize="20"
                          fontWeight="700"
                          fontFamily="var(--font-headings, sans-serif)"
                        >
                          {node.label}
                        </text>
                        {node.sublabel && (
                          <text
                            x={pos.cx}
                            y={pos.cy + 20}
                            textAnchor="middle"
                            fill="#94A3B8"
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
                  {renderedEdges.map(({ i, midX, pillY, labelText, labelW }) =>
                    labelText ? (
                      <g key={`edge-label-${i}`} className="diagram-edge-label">
                        <rect
                          x={midX - labelW / 2}
                          y={pillY - 11}
                          width={labelW}
                          height={22}
                          rx="6"
                          fill="#0B0F19"
                          stroke="rgba(56, 189, 248, 0.35)"
                          strokeWidth="1"
                        />
                        <text
                          x={midX}
                          y={pillY + 4}
                          textAnchor="middle"
                          fill="#CBD5E1"
                          fontSize="12"
                          fontFamily="var(--font-mono, monospace)"
                        >
                          {labelText}
                        </text>
                      </g>
                    ) : null
                  )}
                </>
              );
            })()}
          </svg>
        </div>

        {caption && (
          <div className="diagram-caption">{caption}</div>
        )}
      </div>
    </SlideWrapper>
  );
}
