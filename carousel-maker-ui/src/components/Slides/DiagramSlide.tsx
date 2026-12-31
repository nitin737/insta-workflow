import { useId } from 'react';
import SlideWrapper from './SlideWrapper';
import { FONT_PAIR_OPTIONS } from '../../utils/brandKitStore';
import {
  clipEdgeToBoxEdge,
  computeLayeredDiagramLayout,
  type DiagramRole,
} from '../../utils/diagramLayout';
import type { BaseSlideProps, DiagramEdge, DiagramNode, DiagramSlideData } from '../../types/carousel';

export type DiagramSlideProps = BaseSlideProps<DiagramSlideData>;

const truncateLabel = (text: string, maxChars: number): string =>
  text.length > maxChars ? `${text.slice(0, Math.max(1, maxChars - 1))}…` : text;

const renderRoleIcon = (role: DiagramRole | null, x: number, y: number, color: string) => {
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
};

export default function DiagramSlide({
  slideData,
  slideNumber = 5,
  totalSlides = 6,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: DiagramSlideProps) {
  const rawMarkerId = useId();
  const markerId = `diagram-arrow-${rawMarkerId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const headline = typeof slideData?.headline === 'string' && slideData.headline
    ? slideData.headline
    : 'Architecture Flow';
  const nodes: DiagramNode[] = Array.isArray(slideData?.nodes) ? slideData.nodes : [];
  const edges: DiagramEdge[] = Array.isArray(slideData?.edges) ? slideData.edges : [];
  const caption = typeof slideData?.caption === 'string' ? slideData.caption : '';
  const direction = slideData?.direction ?? 'LR';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/background.png';

  const isPaper = brandTokens?.themePreset === 'editorial-paper';
  const accent = brandTokens?.accent ?? '#00ADD8';
  const secondaryAccent = brandTokens?.secondaryAccent ?? '#8B5CF6';
  const nodeFill = brandTokens?.surfaceHex ?? (isPaper ? '#FFFFFF' : '#111827');
  const pillFill = brandTokens?.bgHex ?? (isPaper ? '#F5F3EE' : '#0B0F19');
  const inkColor = isPaper ? '#111318' : '#F8FAFC';
  const mutedColor = isPaper ? '#4B5563' : '#94A3B8';
  const fontMeta =
    FONT_PAIR_OPTIONS.find((item) => item.value === brandTokens?.fontPair) ?? FONT_PAIR_OPTIONS[0];

  const layout = computeLayeredDiagramLayout(nodes, edges, direction, 920, 380);
  const { positioned, byId, viewBoxWidth, viewBoxHeight } = layout;

  const resolveStroke = (kind?: string): string => {
    switch ((kind ?? '').toLowerCase()) {
      case 'db':
      case 'database':
      case 'storage':
        return isPaper ? '#0F766E' : '#34D399';
      case 'queue':
      case 'broker':
      case 'bus':
        return secondaryAccent;
      case 'client':
      case 'ui':
      case 'user':
        return isPaper ? '#B45309' : '#FBBF24';
      default:
        return accent;
    }
  };

  const renderedEdges = edges
    .map((edge, idx) => {
      const src = byId.get(edge.from);
      const dst = byId.get(edge.to);
      if (!src || !dst) return null;
      const isSelfLoop = src === dst;
      const edgeLabel = typeof edge.label === 'string' ? edge.label.trim() : '';
      const fontSize = edgeLabel.length <= 8 ? 19 : 18;
      const labelW = edgeLabel ? Math.max(82, Math.ceil(edgeLabel.length * fontSize * 0.62 + 26)) : 0;
      if (isSelfLoop) {
        return {
          idx,
          isSelfLoop: true,
          path: `M ${src.cx - 28} ${src.y} C ${src.cx - 48} ${src.y - 44}, ${src.cx + 48} ${src.y - 44}, ${src.cx + 28} ${src.y - 4}`,
          x1: 0, y1: 0, x2: 0, y2: 0,
          midX: src.cx,
          pillY: src.y - 38,
          edgeLabel,
          labelW,
          fontSize,
        };
      }
      const start = clipEdgeToBoxEdge(src, dst, 4);
      const end = clipEdgeToBoxEdge(dst, src, 8);
      const edgeLength = Math.hypot(end.x - start.x, end.y - start.y);
      const midX = (start.x + end.x) / 2;
      const midY = (start.y + end.y) / 2;
      const isShortHorizontal = edgeLabel && Math.abs(end.y - start.y) < 20 && edgeLength < labelW + 14;
      return {
        idx,
        isSelfLoop: false,
        path: '',
        x1: start.x, y1: start.y, x2: end.x, y2: end.y,
        midX,
        pillY: isShortHorizontal ? midY - 32 : midY,
        edgeLabel,
        labelW,
        fontSize,
      };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      isScalingActive={isScalingActive}
      aspectRatio={aspectRatio}
      showSafeZone={showSafeZone}
      brandTokens={brandTokens}
      isCustomBrandKit={isCustomBrandKit}
      exportSingleSlide={exportSingleSlide}
      onOverflowChange={onOverflowChange}
      backgroundImage={backgroundImage}
      badgeText="ARCHITECTURE"
      badgeClass="badge-ai"
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
    >
      <div className="glow-accent-1" />
      <div className="glow-accent-2" />

      <div className="slide-content diagram-content">
        <h2 className="s3-heading-title">{headline}</h2>

        <div className="diagram-stage">
          {positioned.length === 0 ? (
            <div className="diagram-empty-box" aria-hidden="true" />
          ) : (
            <svg
              className="diagram-svg"
              viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
              data-direction={layout.direction}
              data-lane-count={layout.laneCount}
              role="img"
              aria-label={`${headline} architecture diagram`}
            >
              <defs>
                <marker
                  id={markerId}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={accent} />
                </marker>
              </defs>

              {renderedEdges.map((edge) =>
                edge.isSelfLoop ? (
                  <path
                    key={`line-${edge.idx}`}
                    d={edge.path}
                    fill="none"
                    stroke={accent}
                    strokeWidth="2.8"
                    markerEnd={`url(#${markerId})`}
                  />
                ) : (
                  <line
                    key={`line-${edge.idx}`}
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke={accent}
                    strokeWidth="2.8"
                    markerEnd={`url(#${markerId})`}
                  />
                ),
              )}

              {positioned.map((item, idx) => {
                const stroke = resolveStroke(item.node.kind);
                const roleLabel = (item.role ?? item.node.kind ?? 'service').toUpperCase();
                const maxTitleChars = Math.max(11, Math.floor((item.w - 28) / 11.5));
                const maxSubChars = Math.max(13, Math.floor((item.w - 24) / 8.8));
                return (
                  <g key={`${item.node.id}-${idx}`} data-layer={item.layer} data-role={item.role ?? undefined}>
                    <rect
                      x={item.x}
                      y={item.y}
                      width={item.w}
                      height={item.h}
                      rx="14"
                      fill={nodeFill}
                      stroke={stroke}
                      strokeWidth="2.2"
                    />
                    {renderRoleIcon(item.role, item.x + 14, item.y + 14, stroke)}
                    <text
                      x={item.role ? item.x + 40 : item.cx}
                      y={item.y + 29}
                      textAnchor={item.role ? 'start' : 'middle'}
                      fill={stroke}
                      fontSize="11"
                      fontWeight="700"
                      letterSpacing="1.1"
                      fontFamily={fontMeta.monoFamily}
                    >
                      {truncateLabel(roleLabel, 14)}
                    </text>
                    <text
                      x={item.cx}
                      y={item.y + 64}
                      textAnchor="middle"
                      fill={inkColor}
                      fontSize="21"
                      fontWeight="700"
                      fontFamily={fontMeta.headingFamily}
                    >
                      {truncateLabel(item.node.label, maxTitleChars)}
                    </text>
                    {typeof item.node.sublabel === 'string' && item.node.sublabel && (
                      <text
                        x={item.cx}
                        y={item.y + 92}
                        textAnchor="middle"
                        fill={mutedColor}
                        fontSize="14"
                        fontFamily={fontMeta.monoFamily}
                      >
                        {truncateLabel(item.node.sublabel, maxSubChars)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Render edge label pills on top of nodes so labels are never occluded */}
              {renderedEdges.map((edge) =>
                edge.edgeLabel ? (
                  <g key={`pill-${edge.idx}`} className="diagram-edge-label">
                    <rect
                      x={edge.midX - edge.labelW / 2}
                      y={edge.pillY - 17}
                      width={edge.labelW}
                      height="34"
                      rx="8"
                      fill={pillFill}
                      stroke={accent}
                      strokeWidth="1.5"
                    />
                    <text
                      x={edge.midX}
                      y={edge.pillY + 6}
                      textAnchor="middle"
                      fill={inkColor}
                      fontSize={String(edge.fontSize)}
                      fontWeight="600"
                      fontFamily={fontMeta.monoFamily}
                    >
                      {truncateLabel(edge.edgeLabel, 16)}
                    </text>
                  </g>
                ) : null,
              )}
            </svg>
          )}
        </div>

        {caption && (
          <div className="diagram-caption-card">
            <span className="diagram-caption-icon" aria-hidden="true">→</span>
            <span>{caption}</span>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
