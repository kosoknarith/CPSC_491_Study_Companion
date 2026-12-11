import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TextbookHub from "../../pages/TextbookHub";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function jsonResponse(body, { status = 200 } = {}) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  );
}

describe("TextbookHub", () => {
  it("rejects an unsupported file type before upload", async () => {
    const fetchMock = vi.fn(() => jsonResponse({ documents: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup({ applyAccept: false });
    render(<TextbookHub />);
    await screen.findByText("No documents yet");

    const fileInput = screen.getByLabelText(/add a study document/i);
    await user.upload(
      fileInput,
      new File(["fake image"], "diagram.png", { type: "image/png" })
    );

    expect(screen.getByRole("alert")).toHaveTextContent(/unsupported file type/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows an uploaded item in the Hub after a successful upload", async () => {
    const created = {
      id: "doc-1",
      name: "chapter-1.txt",
      type: "txt",
      mimeType: "text/plain",
      size: 18,
      category: "Study Guide",
      course: "CPSC 491",
      uploadedAt: "2026-09-13T12:00:00.000Z",
      status: "ready",
      extractionError: null,
      textLength: 18,
    };

    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => jsonResponse({ documents: [] }))
      .mockImplementationOnce(() => jsonResponse({ document: created }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<TextbookHub />);
    await screen.findByText("No documents yet");

    const fileInput = screen.getByLabelText(/add a study document/i);
    const file = new File(["Chapter one notes"], "chapter-1.txt", {
      type: "text/plain",
    });

    await user.upload(fileInput, file);

    await user.selectOptions(
      screen.getByLabelText("Category", {
        selector: "#document-category",
      }),
      "Study Guide"
    );

    await user.type(
      screen.getByLabelText("Course", {
        selector: "#document-course",
      }),
      "CPSC 491"
    );
    
    await user.click(screen.getByRole("button", { name: /^upload$/i }));

    const uploadCall = fetchMock.mock.calls[1];

    const requestOptions = uploadCall[1];
    const formData = requestOptions.body;

    await waitFor(() => {
      expect(screen.getByText("chapter-1.txt")).toBeInTheDocument();
    });
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(formData.get("category")).toBe("Study Guide");
    expect(formData.get("course")).toBe("CPSC 491");
  });
});

describe("SCRUM-238: Document Hub regression", () => {
  it("prevents upload when no file is selected", async () => {
    const fetchMock = vi.fn(() =>
      jsonResponse({ documents: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<TextbookHub />);

    await screen.findByText("No documents yet");

    await user.click(
      screen.getByRole("button", { name: /^upload$/i })
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /choose a TXT, PDF, or DOCX file before uploading/i
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects documents exceeding the 10 MB limit", async () => {
    const fetchMock = vi.fn(() =>
      jsonResponse({ documents: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<TextbookHub />);

    await screen.findByText("No documents yet");

    const oversizedFile = new File(
      [new Uint8Array(10 * 1024 * 1024 + 1)],
      "oversized.txt",
      { type: "text/plain" }
    );

    await user.upload(
      screen.getByLabelText(/add a study document/i),
      oversizedFile
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /maximum upload size is 10 MB/i
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("recovers after an invalid file selection", async () => {
    const fetchMock = vi.fn(() =>
      jsonResponse({ documents: [] })
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup({ applyAccept: false });
    render(<TextbookHub />);

    await screen.findByText("No documents yet");

    const input = screen.getByLabelText(/add a study document/i);

    await user.upload(
      input,
      new File(["invalid"], "invalid.png", {
        type: "image/png",
      })
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      /unsupported file type/i
    );

    await user.upload(
      input,
      new File(["Valid study notes"], "recovery.txt", {
        type: "text/plain",
      })
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    expect(
      screen.getByText("Selected: recovery.txt")
    ).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("SCRUM-238: Document organization", () => {
  const documents = [
    {
      id: "doc-101",
      name: "compiler-notes.txt",
      type: "txt",
      size: 100,
      category: "Lecture Notes",
      course: "CPSC 323",
      status: "ready",
      textLength: 100,
      uploadedAt: "2026-12-09T12:00:00.000Z",
    },
    {
      id: "doc-102",
      name: "software-review.txt",
      type: "txt",
      size: 200,
      category: "Study Guide",
      course: "CPSC 491",
      status: "ready",
      textLength: 200,
      uploadedAt: "2026-12-10T12:00:00.000Z",
    },
  ];

  async function setupHub() {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => jsonResponse({ documents }))
    );

    const user = userEvent.setup();

    render(<TextbookHub />);

    await screen.findByText("compiler-notes.txt");
    await screen.findByText("software-review.txt");

    return user;
  }

  it("filters documents by category", async () => {
    const user = await setupHub();

    await user.selectOptions(
      screen.getByDisplayValue("All categories"),
      "Lecture Notes"
    );

    expect(
      screen.getByText("compiler-notes.txt")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("software-review.txt")
    ).not.toBeInTheDocument();
  });

  it("filters documents by course", async () => {
    const user = await setupHub();

    await user.selectOptions(
      screen.getByDisplayValue("All courses"),
      "CPSC 491"
    );

    expect(
      screen.getByText("software-review.txt")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("compiler-notes.txt")
    ).not.toBeInTheDocument();
  });

  it("restores all documents when filters are cleared", async () => {
    const user = await setupHub();

    await user.selectOptions(
      screen.getByDisplayValue("All categories"),
      "Lecture Notes"
    );

    expect(
      screen.queryByText("software-review.txt")
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "Clear filters",
      })
    );

    expect(
      screen.getByText("compiler-notes.txt")
    ).toBeInTheDocument();

    expect(
      screen.getByText("software-review.txt")
    ).toBeInTheDocument();
  });
});
