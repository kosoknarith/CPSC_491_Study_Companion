import { useId } from "react";

// SCRUM-249: Render validated diagram data using React SVG.
// Never execute AI-generated markup.

const WIDTH = 1120;
const HEIGHT = 800;
const NODE_WIDTH = 236;
const NODE_HEIGHT = 114;

function wrapText(text, limit) {
  const words = text.trim().split(/\s+/);
  const lines = [];
  let line = "";

  for (const word of words) {
    const characters = Array.from(word);

    while (characters.length > limit) {
      if (line) {
        lines.push(line);
        line = "";
      }

      lines.push(characters.splice(0, limit).join(""));
    }

    const remaining = characters.join("");

    if (line && line.length + remaining.length + 1 > limit) {
      lines.push(line);
      line = remaining;
    } else {
      line = line ? `${line} ${remaining}` : remaining;
    }
  }

  if (line) lines.push(line);

  return lines;
}

function getBorderPoint(node, target) {
  const dx = target.x - node.x;
  const dy = target.y - node.y;

  const scale = Math.min(
    (NODE_WIDTH / 2 + 5) / (Math.abs(dx) || 0.0001),
    (NODE_HEIGHT / 2 + 5) / (Math.abs(dy) || 0.0001)
  );

  return {
    x: node.x + dx * scale,
    y: node.y + dy * scale,
  };
}

function VisualDiagram({ visual, svgRef }) {
  const diagramId = useId();
  const arrowId = `${diagramId}-arrow`;

  const nodes = visual.nodes.map((node, index) => {
    const angle =
      (2 * Math.PI * index) / visual.nodes.length -
      Math.PI / 2;

    if (visual.nodes.length === 2) {
      return {
        ...node,
        x: index === 0 ? 280 : 840,
        y: 420,
      };
    }

    return {
      ...node,
      x: WIDTH / 2 + 370 * Math.cos(angle),
      y: 440 + 260 * Math.sin(angle),
    };
  });

  const nodeMap = new Map(
    nodes.map((node) => [node.id, node])
  );

  const titleLines = wrapText(visual.title, 40);

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={WIDTH}
      height={HEIGHT}
      className="visual-diagram"
      role="img"
      aria-labelledby={`${diagramId}-title`}
      aria-describedby={`${diagramId}-description`}
      fontFamily="Arial, sans-serif"
    >
      <title id={`${diagramId}-title`}>
        {visual.title}
      </title>

      <desc id={`${diagramId}-description`}>
        {visual.description}
      </desc>

      <defs>
        <marker
          id={arrowId}
          markerWidth="10"
          markerHeight="10"
          refX="9"
          refY="4"
          orient="auto"
        >
          <path
            d="M0,0 L9,4 L0,8 Z"
            fill="#6753b5"
          />
        </marker>
      </defs>

      <rect
        width={WIDTH}
        height={HEIGHT}
        rx="12"
        fill="#ffffff"
      />

      <text
        x={WIDTH / 2}
        y="40"
        textAnchor="middle"
        fontSize="24"
        fontWeight="700"
        fill="#29234e"
      >
        {titleLines.map((line, index) => (
          <tspan
            key={index}
            x={WIDTH / 2}
            dy={index === 0 ? 0 : 28}
          >
            {line}
          </tspan>
        ))}
      </text>

      {/* Directed connections */}
      {visual.edges.map((edge) => {
        const from = nodeMap.get(edge.from);
        const to = nodeMap.get(edge.to);

        if (!from || !to) return null;

        const reverseExists = visual.edges.some(
          (other) =>
            other.from === edge.to &&
            other.to === edge.from
        );

        let control = {
          x: (from.x + to.x) / 2,
          y: (from.y + to.y) / 2,
        };

        if (reverseExists) {
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const distance = Math.hypot(dx, dy) || 1;

          control = {
            x: control.x - (dy / distance) * 75,
            y: control.y + (dx / distance) * 75,
          };
        }

        const start = getBorderPoint(from, control);
        const end = getBorderPoint(to, control);

        return (
          <path
            key={`${edge.from}-${edge.to}`}
            d={
              `M ${start.x} ${start.y} ` +
              `Q ${control.x} ${control.y} ` +
              `${end.x} ${end.y}`
            }
            fill="none"
            stroke="#6753b5"
            strokeWidth="2.5"
            markerEnd={`url(#${arrowId})`}
          />
        );
      })}

      {/* Educational diagram nodes */}
      {nodes.map((node) => {
        let lines = wrapText(node.label, 16);

        if (lines.length > 5) {
          lines = node.label.match(/.{1,16}/gu) || [];
        }

        return (
          <g key={node.id}>
            <rect
              x={node.x - NODE_WIDTH / 2}
              y={node.y - NODE_HEIGHT / 2}
              width={NODE_WIDTH}
              height={NODE_HEIGHT}
              rx="14"
              fill="#ede9fe"
              stroke="#6753b5"
              strokeWidth="2"
            />

            <text
              x={node.x}
              y={node.y - ((lines.length - 1) * 18) / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="14"
              fontWeight="600"
              fill="#312e81"
            >
              {lines.map((line, index) => (
                <tspan
                  key={index}
                  x={node.x}
                  dy={index === 0 ? 0 : 18}
                >
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export default VisualDiagram;