// @vitest-environment jsdom

import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  within,
  cleanup,
  act,
} from "@testing-library/react";

import "@testing-library/jest-dom/vitest";

import VisualGenerator from "../../pages/VisualGenerator";

// SCRUM-249: Mock visual generation and persistence.
// No live Claude or Supabase requests are made.

const PROMPT = "Explain the water cycle.";

const VISUAL = {
  title: "The Water Cycle",
  description: "Water moves through a continuous cycle.",
  nodes: [
    { id: "n1", label: "Evaporation" },
    { id: "n2", label: "Condensation" },
    { id: "n3", label: "Precipitation" },
    { id: "n4", label: "Collection" },
  ],
  edges: [
    { from: "n1", to: "n2" },
    { from: "n2", to: "n3" },
    { from: "n3", to: "n4" },
    { from: "n4", to: "n1" },
  ],
};

const SECOND_VISUAL = {
  ...VISUAL,
  title: "Water Cycle Revision",
  description: "A revised water cycle diagram.",
};

const CREATED_AT = "2026-12-10T12:00:00Z";

let fetchMock;
let generateMock;
let saveMock;
let historyMock;
let savedVisuals;

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

beforeEach(() => {
  savedVisuals = [];

  generateMock = vi.fn().mockResolvedValue(
    jsonResponse({ visual: VISUAL })
  );

  saveMock = vi.fn(async (payload) => {
    const id = `visual-${savedVisuals.length + 1}`;

    savedVisuals.unshift({
      id,
      prompt: payload.prompt,
      visual: payload.visual,
      createdAt: CREATED_AT,
    });

    return jsonResponse(
      {
        id,
        createdAt: CREATED_AT,
        message: "Visual saved successfully.",
      },
      201
    );
  });

  historyMock = vi.fn(async () =>
    jsonResponse({
      visuals: [...savedVisuals],
    })
  );

  fetchMock = vi.fn(async (url, options = {}) => {
    const method = options.method || "GET";

    if (
      url === "/api/ai/visual" &&
      method === "POST"
    ) {
      return generateMock(
        JSON.parse(options.body)
      );
    }

    if (
      url === "/api/visuals" &&
      method === "POST"
    ) {
      return saveMock(
        JSON.parse(options.body)
      );
    }

    if (
      url === "/api/visuals" &&
      method === "GET"
    ) {
      return historyMock();
    }

    throw new Error(
      `Unexpected request: ${method} ${url}`
    );
  });

  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function renderPage() {
  render(<VisualGenerator />);

  await screen.findByText(
    "No saved visuals yet."
  );
}

async function generateVisual(
  prompt = PROMPT,
  title = VISUAL.title
) {
  fireEvent.change(
    screen.getByLabelText("Study prompt"),
    {
      target: { value: prompt },
    }
  );

  fireEvent.click(
    screen.getByRole("button", {
      name: "Generate Visual",
    })
  );

  return screen.findByRole("img", {
    name: title,
  });
}

describe("SCRUM-249: Visual Generator frontend", () => {
  it("VIS-38: rejects an empty prompt", async () => {
    await renderPage();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    );

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent(
      "Please enter a study topic before generating a visual."
    );

    expect(generateMock).not.toHaveBeenCalled();
  });

  it("VIS-39: generates and renders a valid visual", async () => {
    await renderPage();

    const diagram = await generateVisual();

    expect(diagram).toBeInTheDocument();

    expect(generateMock).toHaveBeenCalledWith({
      prompt: PROMPT,
    });

    expect(
      within(diagram).getByText("Evaporation")
    ).toBeInTheDocument();

    expect(
      within(diagram).getByText("Condensation")
    ).toBeInTheDocument();

    expect(
      within(diagram).getByText("Precipitation")
    ).toBeInTheDocument();

    expect(
      within(diagram).getByText("Collection")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Save Visual",
      })
    ).toBeEnabled();

    expect(
      screen.getByRole("button", {
        name: "Download SVG",
      })
    ).toBeEnabled();
  });

  it("VIS-40: displays generation loading state", async () => {
    await renderPage();

    let resolveGeneration;

    generateMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveGeneration = resolve;
        })
    );

    fireEvent.change(
      screen.getByLabelText("Study prompt"),
      {
        target: { value: PROMPT },
      }
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Generating Visual...",
      })
    ).toBeDisabled();

    expect(
      screen.getByLabelText("Study prompt")
    ).toBeDisabled();

    expect(
      screen.getByRole("status")
    ).toHaveTextContent(
      "Generating your educational diagram..."
    );

    await act(async () => {
      resolveGeneration(
        jsonResponse({ visual: VISUAL })
      );
    });

    expect(
      await screen.findByRole("img", {
        name: VISUAL.title,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Study prompt")
    ).toBeEnabled();
  });

  it("VIS-41: handles generation API failure", async () => {
    await renderPage();

    generateMock.mockResolvedValueOnce(
      jsonResponse(
        { error: "Visual generation failed." },
        502
      )
    );

    fireEvent.change(
      screen.getByLabelText("Study prompt"),
      {
        target: { value: PROMPT },
      }
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Visual generation failed."
    );

    expect(
      screen.queryByRole("img")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    ).toBeEnabled();
  });

  it("VIS-42: rejects malformed visual responses", async () => {
    await renderPage();

    generateMock.mockResolvedValueOnce(
      jsonResponse({
        visual: {
          title: "Invalid diagram",
        },
      })
    );

    fireEvent.change(
      screen.getByLabelText("Study prompt"),
      {
        target: { value: PROMPT },
      }
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "No valid visual was generated."
    );

    expect(
      screen.queryByRole("img")
    ).not.toBeInTheDocument();
  });

  it("VIS-43: saves a visual and refreshes history", async () => {
    await renderPage();
    await generateVisual();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Save Visual",
      })
    );

    expect(
      await screen.findByText(
        "Visual saved successfully."
      )
    ).toBeInTheDocument();

    expect(saveMock).toHaveBeenCalledWith({
      prompt: PROMPT,
      visual: VISUAL,
    });

    expect(
      screen.getByRole("button", {
        name: "Visual Saved",
      })
    ).toBeDisabled();

    const history = screen.getByRole("region", {
      name: "Saved visuals",
    });

    expect(
      await within(history).findByRole(
        "button",
        {
          name: /The Water Cycle/,
        }
      )
    ).toBeInTheDocument();

    expect(historyMock).toHaveBeenCalledTimes(2);
  });

  it("VIS-44: handles save failure and retry", async () => {
    await renderPage();
    await generateVisual();

    saveMock.mockResolvedValueOnce(
      jsonResponse(
        { error: "Unable to save visual." },
        500
      )
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Save Visual",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Unable to save visual."
    );

    expect(
      screen.getByRole("img", {
        name: VISUAL.title,
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Retry Save",
      })
    );

    expect(
      await screen.findByText(
        "Visual saved successfully."
      )
    ).toBeInTheDocument();

    expect(saveMock).toHaveBeenCalledTimes(2);

    expect(savedVisuals).toHaveLength(1);
  });

  it("VIS-45: prevents duplicate save requests", async () => {
    await renderPage();
    await generateVisual();

    let resolveSave;

    saveMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        })
    );

    const saveButton = screen.getByRole(
      "button",
      { name: "Save Visual" }
    );

    fireEvent.click(saveButton);

    expect(
      screen.getByRole("button", {
        name: "Saving Visual...",
      })
    ).toBeDisabled();

    expect(
      screen.getByLabelText("Study prompt")
    ).toBeDisabled();

    fireEvent.click(saveButton);

    expect(saveMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveSave(
        jsonResponse(
          {
            id: "visual-1",
            createdAt: CREATED_AT,
          },
          201
        )
      );
    });

    const savedButton =
      await screen.findByRole("button", {
        name: "Visual Saved",
      });

    expect(savedButton).toBeDisabled();

    fireEvent.click(savedButton);

    expect(saveMock).toHaveBeenCalledTimes(1);
  });

  it("VIS-46: saves consecutive generated visuals", async () => {
    await renderPage();
    await generateVisual();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Save Visual",
      })
    );

    await screen.findByText(
      "Visual saved successfully."
    );

    generateMock.mockResolvedValueOnce(
      jsonResponse({
        visual: SECOND_VISUAL,
      })
    );

    // Generate again using the same prompt.
    // Verify the previous saved state is reset.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Generate Visual",
      })
    );

    await screen.findByRole("img", {
      name: SECOND_VISUAL.title,
    });

    const secondSaveButton =
      screen.getByRole("button", {
        name: "Save Visual",
      });

    expect(secondSaveButton).toBeEnabled();

    fireEvent.click(secondSaveButton);

    await screen.findByText(
      "Visual saved successfully."
    );

    expect(saveMock).toHaveBeenCalledTimes(2);

    expect(saveMock).toHaveBeenNthCalledWith(
      1,
      {
        prompt: PROMPT,
        visual: VISUAL,
      }
    );

    expect(saveMock).toHaveBeenNthCalledWith(
      2,
      {
        prompt: PROMPT,
        visual: SECOND_VISUAL,
      }
    );

    expect(savedVisuals).toHaveLength(2);

    const history = screen.getByRole("region", {
      name: "Saved visuals",
    });

    expect(
      await within(history).findByRole(
        "button",
        { name: /Water Cycle Revision/ }
      )
    ).toBeInTheDocument();
  });

  it("VIS-47: retrieves and expands saved visuals", async () => {
    savedVisuals.push({
      id: "saved-visual-1",
      prompt: PROMPT,
      visual: VISUAL,
      createdAt: CREATED_AT,
    });

    render(<VisualGenerator />);

    const history = screen.getByRole("region", {
      name: "Saved visuals",
    });

    const toggle =
      await within(history).findByRole(
        "button",
        {
          name: /The Water Cycle/,
        }
      );

    expect(toggle).toHaveAttribute(
      "aria-expanded",
      "false"
    );

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute(
      "aria-expanded",
      "true"
    );

    expect(
      within(history).getByText(PROMPT)
    ).toBeInTheDocument();

    expect(
      within(history).getByRole("img", {
        name: VISUAL.title,
      })
    ).toBeInTheDocument();

    expect(
      within(history).getByText(
        VISUAL.description,
        { selector: "p"}
      )
    ).toBeVisible();
  });

  it("VIS-48: handles saved history retrieval failure", async () => {
    historyMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: "Unable to retrieve visuals.",
        },
        500
      )
    );

    render(<VisualGenerator />);

    const history = screen.getByRole("region", {
      name: "Saved visuals",
    });

    expect(
      await within(history).findByRole("alert")
    ).toHaveTextContent(
      "Unable to retrieve visuals."
    );

    // History failure must not prevent generation.
    await generateVisual();

    expect(
      screen.getByRole("img", {
        name: VISUAL.title,
      })
    ).toBeInTheDocument();
  });

  it("VIS-49: downloads the generated SVG", async () => {
    await renderPage();
    await generateVisual();

    const createObjectURL = vi.fn(
      () => "blob:visual-test"
    );

    const revokeObjectURL = vi.fn();

    class MockURL extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    }

    vi.stubGlobal("URL", MockURL);

    let downloadedFilename;
    let downloadedHref;

    const clickMock = vi
      .spyOn(
        HTMLAnchorElement.prototype,
        "click"
      )
      .mockImplementation(function () {
        downloadedFilename = this.download;
        downloadedHref = this.getAttribute("href");
      });

    vi.useFakeTimers();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Download SVG",
      })
    );

    expect(createObjectURL)
      .toHaveBeenCalledTimes(1);

    const blob =
      createObjectURL.mock.calls[0][0];

    expect(blob).toBeInstanceOf(Blob);

    expect(blob.type).toBe(
      "image/svg+xml;charset=utf-8"
    );

    expect(blob.size).toBeGreaterThan(0);

    expect(clickMock).toHaveBeenCalledTimes(1);

    expect(downloadedFilename).toBe(
      "the-water-cycle.svg"
    );

    expect(downloadedHref).toBe(
      "blob:visual-test"
    );

    vi.advanceTimersByTime(1000);

    expect(revokeObjectURL)
      .toHaveBeenCalledWith(
        "blob:visual-test"
      );

    vi.useRealTimers();
  });
});