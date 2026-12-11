import { useEffect, useState } from "react";
import VisualDiagram from "../VisualDiagram/VisualDiagram";

// SCRUM-249: Retrieve and display user-owned saved visuals.
function RecentVisuals({ isValidVisual }) {
  const [visuals, setVisuals] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadVisuals() {
      try {
        const response = await fetch("/api/visuals", {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data?.error || "Unable to load saved visuals."
          );
        }

        if (
          !Array.isArray(data?.visuals) ||
          !data.visuals.every(
            (item) =>
              item &&
              typeof item.id === "string" &&
              typeof item.prompt === "string" &&
              isValidVisual(item.visual)
          )
        ) {
          throw new Error("Invalid saved visuals response.");
        }

        if (!controller.signal.aborted) {
          setVisuals(data.visuals);
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setError(
            requestError.message ||
              "Unable to load saved visuals."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadVisuals();

    return () => controller.abort();
  }, [isValidVisual]);

  if (loading) {
    return <p role="status">Loading saved visuals...</p>;
  }

  if (error) {
    return (
      <p className="visual-generator-error" role="alert">
        {error}
      </p>
    );
  }

  if (visuals.length === 0) {
    return <p>No saved visuals yet.</p>;
  }

  return (
    <div className="recent-visuals">
      {visuals.map((item) => (
        <article
          key={item.id}
          className="recent-visual-item"
        >
          <button
            type="button"
            className="recent-visual-toggle"
            aria-expanded={selectedId === item.id}
            onClick={() =>
              setSelectedId((current) =>
                current === item.id ? null : item.id
              )
            }
          >
            <strong>{item.visual.title}</strong>

            <span>
              {new Date(item.createdAt).toLocaleString()}
            </span>
          </button>

          {selectedId === item.id && (
            <div className="recent-visual-detail">
              <h3>Original Study Prompt</h3>
              <p>{item.prompt}</p>

              <div className="visual-generator-preview">
                <VisualDiagram visual={item.visual} />
              </div>

              <p>{item.visual.description}</p>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

export default RecentVisuals;