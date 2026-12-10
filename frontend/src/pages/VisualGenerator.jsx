import { useRef, useState } from "react";
import VisualDiagram from "../components/VisualDiagram/VisualDiagram";
import RecentVisuals from "../components/RecentVisuals/RecentVisuals";
import "./VisualGenerator.css";

const MAX_PROMPT_LENGTH = 2000;

function isValidVisual(visual) {
  if (
    !visual ||
    typeof visual.title !== "string" ||
    typeof visual.description !== "string" ||
    !Array.isArray(visual.nodes) ||
    !Array.isArray(visual.edges) ||
    visual.nodes.length < 2 ||
    visual.nodes.length > 8 ||
    visual.edges.length < 1 ||
    visual.edges.length > 12
  ) {
    return false;
  }

  const validNodes = visual.nodes.every(
    (node) =>
      node &&
      typeof node.id === "string" &&
      typeof node.label === "string" &&
      node.label.trim().length > 0
  );

  if (!validNodes) return false;

  const ids = new Set(
    visual.nodes.map((node) => node.id)
  );

  return (
    ids.size === visual.nodes.length &&
    visual.edges.every(
      (edge) =>
        edge &&
        ids.has(edge.from) &&
        ids.has(edge.to) &&
        edge.from !== edge.to
    )
  );
}

function VisualGenerator() {
  const [prompt, setPrompt] = useState("");
  const [visual, setVisual] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  // SCRUM-249: Visual persistence state.
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  const svgRef = useRef(null);
  const generatingRef = useRef(false);
  const savingRef = useRef(false);
  const savedRef = useRef(false);

  // SCRUM-249: Generate an educational diagram.
  const handleGenerate = async (event) => {
    event.preventDefault();

    if (generatingRef.current || savingRef.current) {
      return;
    }

    const cleanPrompt = prompt.trim();

    if (!cleanPrompt) {
      setError(
        "Please enter a study topic before generating a visual."
      );
      return;
    }

    if (cleanPrompt.length > MAX_PROMPT_LENGTH) {
      setError(
        "Prompt cannot exceed 2,000 characters."
      );
      return;
    }

    generatingRef.current = true;
    savedRef.current = false;

    setIsLoading(true);
    setError("");
    setVisual(null);
    setIsSaved(false);
    setSaveError("");

    try {
      const response = await fetch("/api/ai/visual", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: cleanPrompt,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : "Unable to generate a visual. Please try again."
        );
      }

      if (!isValidVisual(data?.visual)) {
        throw new Error(
          "No valid visual was generated."
        );
      }

      setVisual(data.visual);
    } catch (requestError) {
      setError(
        requestError.message ||
          "Unable to generate a visual. Please try again."
      );
    } finally {
      generatingRef.current = false;
      setIsLoading(false);
    }
  };

  // SCRUM-249: Save the current generated diagram.
  const handleSave = async () => {
    if (
      !visual ||
      generatingRef.current ||
      savingRef.current ||
      savedRef.current
    ) {
      return;
    }

    savingRef.current = true;
    setIsSaving(true);
    setSaveError("");

    try {
      const response = await fetch("/api/visuals", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          visual,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : "Unable to save visual."
        );
      }

      if (typeof data?.id !== "string" || !data.id) {
        throw new Error("Invalid save response.");
      }

      savedRef.current = true;
      setIsSaved(true);

      // Refresh saved history after a successful save.
      setHistoryRefreshKey((value) => value + 1);
    } catch (requestError) {
      setSaveError(
        requestError.message ||
          "Unable to save visual."
      );
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  // Download the application-rendered SVG.
  const handleDownload = () => {
    if (!svgRef.current || !visual) return;

    const source = new XMLSerializer().serializeToString(
      svgRef.current
    );

    const blob = new Blob([source], {
      type: "image/svg+xml;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);

    const filename =
      visual.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || "study-visual";

    const link = document.createElement("a");

    link.href = url;
    link.download = `${filename}.svg`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);
  };

  return (
    <div className="visual-generator-page">
      <h1>Visual Generator</h1>

      <p className="visual-generator-description">
        Generate educational diagrams from your study topics
        to help you understand and remember key concepts.
      </p>

      <form
        className="visual-generator-form"
        onSubmit={handleGenerate}
      >
        <label
          className="visual-generator-label"
          htmlFor="visual-prompt"
        >
          Study prompt
        </label>

        <textarea
          id="visual-prompt"
          className="visual-generator-input"
          value={prompt}
          placeholder="Describe a topic, process, or concept you want to visualize..."
          maxLength={MAX_PROMPT_LENGTH}
          rows={6}
          disabled={isLoading || isSaving}
          onChange={(event) => {
            if (
              generatingRef.current ||
              savingRef.current
            ) {
              return;
            }

            setPrompt(event.target.value);
            setError("");
            setVisual(null);
            setIsSaved(false);
            setSaveError("");

            savedRef.current = false;
          }}
        />

        <p className="visual-generator-counter">
          {prompt.length.toLocaleString()} / 2,000 characters
        </p>

        {error && (
          <p
            className="visual-generator-error"
            role="alert"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          className="visual-generator-button"
          disabled={isLoading || isSaving}
        >
          {isLoading
            ? "Generating Visual..."
            : "Generate Visual"}
        </button>

        {isLoading && (
          <p
            className="visual-generator-status"
            role="status"
          >
            Generating your educational diagram...
          </p>
        )}
      </form>

      {visual && (
        <section
          className="visual-generator-result"
          aria-label="Generated visual"
        >
          <h2>Generated Visual</h2>

          <div className="visual-generator-preview">
            <VisualDiagram
              visual={visual}
              svgRef={svgRef}
            />
          </div>

          <p className="visual-generator-result-description">
            {visual.description}
          </p>

          <div className="visual-generator-actions">
            <button
              type="button"
              className="visual-generator-button"
              onClick={handleSave}
              disabled={isSaving || isSaved || isLoading}
            >
              {isSaving
                ? "Saving Visual..."
                : isSaved
                  ? "Visual Saved"
                  : saveError
                    ? "Retry Save"
                    : "Save Visual"}
            </button>

            <button
              type="button"
              className="visual-generator-button visual-generator-download"
              onClick={handleDownload}
            >
              Download SVG
            </button>
          </div>

          {isSaved && (
            <p
              className="visual-generator-status"
              role="status"
            >
              Visual saved successfully.
            </p>
          )}

          {saveError && (
            <p
              className="visual-generator-error"
              role="alert"
            >
              {saveError}
            </p>
          )}
        </section>
      )}

      <section
        className="visual-generator-result"
        aria-label="Saved visuals"
      >
        <h2>Saved Visuals</h2>

        <RecentVisuals
          key={historyRefreshKey}
          isValidVisual={isValidVisual}
        />
      </section>
    </div>
  );
}

export default VisualGenerator;