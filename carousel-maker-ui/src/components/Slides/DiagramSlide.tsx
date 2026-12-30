import { useId } from 'react';
import SlideWrapper from './SlideWrapper';
import { FONT_PAIR_OPTIONS } from '../../utils/brandKitStore';
import type { BaseSlideProps, DiagramEdge, DiagramNode, DiagramSlideData } from '../../types/carousel';

export type DiagramSlideProps = BaseSlideProps<DiagramSlideData>;

interface PositionedNode {
  node: DiagramNode;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

const SVG_WIDTH = 920;
const NODE_HEIGHT = 124;

const resolveNodeStroke = (kind: string | undefined, accent: string, secondary: string): string => {
  switch ((kind ?? '').toLowerCase()) {
    case 'db':
    case 'database':
    case 'storage':
      return '#34D399';
    case 'queue':
    case 'broker':
    case 'bus':
      return secondary;
    case 'client':
    case 'ui':
    case 'user':
      return '#FBBF24';
    default:
      return accent;
  }
};

const truncateLabel = (text: string, maxChars: number): string =>
  text.length > maxChars ? `${text.slice(0, Math.max(1, maxChars - 1))}…` : text;

const computeLayout = (nodes: DiagramNode[]): { positioned: PositionedNode[]; svgHeight: number } => {
  if (nodes.length === 0) {
    return { positioned: [], svgHeight: 260 };
  }

  // Use a spacious 2x2 grid for 4 nodes and up to 3 columns otherwise so labels never cramp.
  const maxPerRow = nodes.length <= 3 ? nodes.length : nodes.length === 4 ? 2 : 3;
  const rows = Math.ceil(nodes.length / maxPerRow);
  const gapX = 72;
  const gapY = 76;
  const paddingX = 32;
  const paddingY = 52;
  const availableW = SVG_WIDTH - paddingX * 2 - gapX * (maxPerRow - 1);
  const nodeW = Math.min(280, Math.max(190, Math.floor(availableW / maxPerRow)));

  const positioned: PositionedNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const row = Math.floor(i / maxPerRow);
    const col = i % maxPerRow;
    const colsInRow = row === rows - 1 ? nodes.length - row * maxPerRow : maxPerRow;
    const rowTotalW = colsInRow * nodeW + (colsInRow - 1) * gapX;
    const startX = Math.round((SVG_WIDTH - rowTotalW) / 2);
    const x = startX + col * (nodeW + gapX);
    const y = paddingY + row * (NODE_HEIGHT + gapY);
    positioned.push({
      node: nodes[i],
      x,
      y,
      w: nodeW,
      h: NODE_HEIGHT,
      cx: x + nodeW / 2,
      cy: y + NODE_HEIGHT / 2,
    });
  }

  const svgHeight = paddingY * 2 + rows * NODE_HEIGHT + (rows - 1) * gapY;
  return { positioned, svgHeight };
};

const computeEdgePoints = (src: PositionedNode, dst: PositionedNode) => {
  const dx = dst.cx - src.cx;
  const dy = dst.cy - src.cy;

  if (Math.abs(dy) < 20) {
    if (dx >= 0) {
      return { x1: src.x + src.w, y1: src.cy, x2: dst.x - 4, y2: dst.cy };
    }
    return { x1: src.x, y1: src.cy, x2: dst.x + dst.w + 4, y2: dst.cy };
  }

  if (dy > 0) {
    return { x1: src.cx, y1: src.y + src.h, x2: dst.cx, y2: dst.y - 4 };
  }
  return { x1: src.cx, y1: src.y, x2: dst.cx, y2: dst.y + dst.h + 4 };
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
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/background.png';

  const accent = brandTokens?.accent ?? '#00ADD8';
  const secondaryAccent = brandTokens?.secondaryAccent ?? '#8B5CF6';
  const surfaceHex = brandTokens?.surfaceHex ?? '#1E293B';
  const pillFill = brandTokens?.bgHex ?? '#0B0F19';
  const fontMeta =
    FONT_PAIR_OPTIONS.find((item) => item.value === brandTokens?.fontPair) ?? FONT_PAIR_OPTIONS[0];

  const { positioned, svgHeight } = computeLayout(nodes);
  const byId = new Map<string, PositionedNode>();
  for (const item of positioned) {
    if (!byId.has(item.node.id)) {
      byId.set(item.node.id, item);
    }
  }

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
              viewBox={`0 0 ${SVG_WIDTH} ${svgHeight}`}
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

              {edges.map((edge, idx) => {
                const src = byId.get(edge.from);
                const dst = byId.get(edge.to);
                if (!src || !dst) return null;

                const isSelfLoop = src === dst;
                const edgeLabel = typeof edge.label === 'string' ? edge.label : '';

                if (isSelfLoop) {
                  const loopPath = `M ${src.cx - 28} ${src.y} C ${src.cx - 48} ${src.y - 44}, ${src.cx + 48} ${src.y - 44}, ${src.cx + 28} ${src.y - 4}`;
                  const midX = src.cx;
                  const midY = src.y - 36;
                  return (
                    <g key={`${edge.from}-${edge.to}-${idx}`}>
                      <path
                        d={loopPath}
                        fill="none"
                        stroke={accent}
                        strokeWidth="3"
                        markerEnd={`url(#${markerId})`}
                      />
                      {edgeLabel && (
                        <g>
                          <rect
                            x={midX - Math.max(32, edgeLabel.length * 5.2 + 10)}
                            y={midY - 14}
                            width={Math.max(64, edgeLabel.length * 10.4 + 20)}
                            height="26"
                            rx="13"
                            fill={pillFill}
                            stroke={accent}
                            strokeWidth="1.2"
                          />
                          <text
                            x={midX}
                            y={midY + 4}
                            textAnchor="middle"
                            fill="#E2E8F0"
                            fontSize="13"
                            fontWeight="600"
                            fontFamily={fontMeta.monoFamily}
                          >
                            {truncateLabel(edgeLabel, 14)}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                }

                const { x1, y1, x2, y2 } = computeEdgePoints(src, dst);
                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;
                return (
                  <g key={`${edge.from}-${edge.to}-${idx}`}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={accent}
                      strokeWidth="3"
                      markerEnd={`url(#${markerId})`}
                    />
                    {edgeLabel && (
                      <g>
                        <rect
                          x={midX - Math.max(32, edgeLabel.length * 5.2 + 10)}
                          y={midY - 14}
                          width={Math.max(64, edgeLabel.length * 10.4 + 20)}
                          height="28"
                          rx="14"
                          fill={pillFill}
                          stroke={accent}
                          strokeWidth="1.2"
                        />
                        <text
                          x={midX}
                          y={midY + 5}
                          textAnchor="middle"
                          fill="#E2E8F0"
                          fontSize="14"
                          fontWeight="600"
                          fontFamily={fontMeta.monoFamily}
                        >
                          {truncateLabel(edgeLabel, 16)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {positioned.map((item, idx) => {
                const stroke = resolveNodeStroke(item.node.kind, accent, secondaryAccent);
                const kindLabel = (typeof item.node.kind === 'string' && item.node.kind.trim()
                  ? item.node.kind
                  : 'service'
                ).toUpperCase();
                const maxTitleChars = Math.max(12, Math.floor((item.w - 28) / 11.5));
                const maxSubChars = Math.max(14, Math.floor((item.w - 24) / 8.8));
                return (
                  <g key={`${item.node.id}-${idx}`}>
                    <rect
                      x={item.x}
                      y={item.y}
                      width={item.w}
                      height={item.h}
                      rx="14"
                      fill={surfaceHex}
                      stroke={stroke}
                      strokeWidth="2.5"
                    />
                    <text
                      x={item.cx}
                      y={item.y + 30}
                      textAnchor="middle"
                      fill={stroke}
                      fontSize="12"
                      fontWeight="700"
                      letterSpacing="1.2"
                      fontFamily={fontMeta.monoFamily}
                    >
                      {truncateLabel(kindLabel, 14)}
                    </text>
                    <text
                      x={item.cx}
                      y={item.y + 66}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="22"
                      fontWeight="700"
                      fontFamily={fontMeta.headingFamily}
                    >
                      {truncateLabel(item.node.label, maxTitleChars)}
                    </text>
                    {typeof item.node.sublabel === 'string' && item.node.sublabel && (
                      <text
                        x={item.cx}
                        y={item.y + 96}
                        textAnchor="middle"
                        fill="#94A3B8"
                        fontSize="15"
                        fontFamily={fontMeta.monoFamily}
                      >
                        {truncateLabel(item.node.sublabel, maxSubChars)}
                      </text>
                    )}
                  </g>
                );
              })}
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
