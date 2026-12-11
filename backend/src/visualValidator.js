// SCRUM-249: Validate structured AI-generated diagrams.

const NODE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,20}$/;

function validText(value, maxLength) {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength
  );
}

export function validateVisual(visual) {
  if (
    !visual ||
    !validText(visual.title, 100) ||
    !validText(visual.description, 240) ||
    !Array.isArray(visual.nodes) ||
    !Array.isArray(visual.edges) ||
    visual.nodes.length < 2 ||
    visual.nodes.length > 8 ||
    visual.edges.length < 1 ||
    visual.edges.length > 12
  ) {
    return null;
  }

  const nodeIds = new Set();
  const nodes = [];

  for (const node of visual.nodes) {
    if (
      !node ||
      typeof node.id !== "string" ||
      !NODE_ID_PATTERN.test(node.id) ||
      nodeIds.has(node.id) ||
      !validText(node.label, 64)
    ) {
      return null;
    }

    nodeIds.add(node.id);

    nodes.push({
      id: node.id,
      label: node.label.trim(),
    });
  }

  const edgeIds = new Set();
  const edges = [];

  for (const edge of visual.edges) {
    if (
      !edge ||
      typeof edge.from !== "string" ||
      typeof edge.to !== "string" ||
      !nodeIds.has(edge.from) ||
      !nodeIds.has(edge.to) ||
      edge.from === edge.to
    ) {
      return null;
    }

    const edgeId = `${edge.from}:${edge.to}`;

    if (edgeIds.has(edgeId)) {
      return null;
    }

    edgeIds.add(edgeId);

    edges.push({
      from: edge.from,
      to: edge.to,
    });
  }

  return {
    title: visual.title.trim(),
    description: visual.description.trim(),
    nodes,
    edges,
  };
}

export function parseVisualResponse(response) {
  if (
    typeof response !== "string" ||
    !response.trim() ||
    response.length > 16000
  ) {
    return null;
  }

  try {
    let cleaned = response.trim();

    const fenced = cleaned.match(
      /^```(?:json)?\s*([\s\S]*?)\s*```$/i
    );

    if (fenced) {
      cleaned = fenced[1].trim();
    }

    return validateVisual(JSON.parse(cleaned));
  } catch {
    return null;
  }
}