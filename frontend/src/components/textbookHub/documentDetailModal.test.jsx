import {
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  render,
  screen,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import {
  MemoryRouter,
  useLocation,
} from "react-router-dom";

import DocumentDetailModal
  from "../../components/textbookHub/DocumentDetailModal";


const READY_DOCUMENT = {
  id:
    "11111111-1111-1111-1111-111111111111",

  name:
    "operating-systems.txt",

  category:
    "Lecture Notes",

  course:
    "CPSC 491",

  type:
    "txt",

  status:
    "ready",

  size:
    100,

  textLength:
    50,

  uploadedAt:
    "2026-10-29T12:00:00.000Z",
};


const CATEGORIES = [
  "Textbook",
  "Lecture Notes",
  "Study Guide",
  "Assignment",
  "Reference",
  "Other",
];


function LocationProbe() {
  const location =
    useLocation();

  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}


function renderModal(
  document = READY_DOCUMENT
) {
  render(
    <MemoryRouter
      initialEntries={[
        "/textbooks",
      ]}
    >
      <DocumentDetailModal
        document={document}
        categories={CATEGORIES}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
      />

      <LocationProbe />
    </MemoryRouter>
  );
}


describe(
  "DocumentDetailModal AI study actions",

  () => {
    it(
      "enables AI actions for a ready document",

      () => {
        renderModal();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Notes",
            }
          )
        ).toBeEnabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Quiz",
            }
          )
        ).toBeEnabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Flashcards",
            }
          )
        ).toBeEnabled();
      }
    );


    it(
      "passes the document ID to Summarization",

      async () => {
        const user =
          userEvent.setup();

        renderModal();

        await user.click(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Notes",
            }
          )
        );

        expect(
          screen.getByTestId(
            "location"
          )
        ).toHaveTextContent(
          "/summarization?documentId=11111111-1111-1111-1111-111111111111"
        );
      }
    );


    it(
      "passes the document ID to Quiz",

      async () => {
        const user =
          userEvent.setup();

        renderModal();

        await user.click(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Quiz",
            }
          )
        );

        expect(
          screen.getByTestId(
            "location"
          )
        ).toHaveTextContent(
          "/quiz?documentId=11111111-1111-1111-1111-111111111111"
        );
      }
    );


    it(
      "passes the document ID to Flashcards",

      async () => {
        const user =
          userEvent.setup();

        renderModal();

        await user.click(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Flashcards",
            }
          )
        );

        expect(
          screen.getByTestId(
            "location"
          )
        ).toHaveTextContent(
          "/flashcards?documentId=11111111-1111-1111-1111-111111111111"
        );
      }
    );


    it(
      "disables AI actions while a document is processing",

      () => {
        renderModal({
          ...READY_DOCUMENT,
          status:
            "processing",
        });

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Notes",
            }
          )
        ).toBeDisabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Quiz",
            }
          )
        ).toBeDisabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Flashcards",
            }
          )
        ).toBeDisabled();

        expect(
          screen.getByRole(
            "status"
          )
        ).toHaveTextContent(
          /still being processed/i
        );
      }
    );


    it(
      "disables AI actions when document processing failed",

      () => {
        renderModal({
          ...READY_DOCUMENT,
          status:
            "failed",
        });

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Notes",
            }
          )
        ).toBeDisabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Quiz",
            }
          )
        ).toBeDisabled();

        expect(
          screen.getByRole(
            "button",
            {
              name:
                "Generate Flashcards",
            }
          )
        ).toBeDisabled();
      }
    );
  }
);

describe("SCRUM-238: Document management reliability", () => {
  function renderManagedModal(overrides = {}) {
    const props = {
      document: READY_DOCUMENT,
      categories: CATEGORIES,
      onSave: vi.fn(),
      onDelete: vi.fn(),
      onClose: vi.fn(),
      ...overrides,
    };

    render(
      <MemoryRouter>
        <DocumentDetailModal {...props} />
      </MemoryRouter>
    );

    return props;
  }

  it("submits updated document metadata", async () => {
    const user = userEvent.setup();

    const onSave = vi.fn().mockResolvedValue({
      success: true,
    });

    const { onClose } = renderManagedModal({ onSave });

    const nameInput = screen.getByLabelText("Name");
    const courseInput = screen.getByLabelText("Course");

    await user.clear(nameInput);
    await user.type(nameInput, "review-notes.txt");

    await user.selectOptions(
      screen.getByLabelText("Category"),
      "Study Guide"
    );

    await user.clear(courseInput);
    await user.type(courseInput, "CPSC 323");

    await user.click(
      screen.getByRole("button", { name: "Save", exact: true })
    );

    expect(onSave).toHaveBeenCalledWith(
      READY_DOCUMENT.id,
      {
        name: "review-notes.txt",
        category: "Study Guide",
        course: "CPSC 323",
      }
    );

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the modal open after a failed save and allows retry", async () => {
    const user = userEvent.setup();

    const onSave = vi.fn()
      .mockResolvedValueOnce({
        success: false,
        error: "Unable to save document.",
      })
      .mockResolvedValueOnce({
        success: true,
      });

    const { onClose } = renderManagedModal({ onSave });

    const saveButton = screen.getByRole("button", {
      name: "Save",
      exact: true,
    });

    await user.click(saveButton);

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Unable to save document.");

    expect(onClose).not.toHaveBeenCalled();
    expect(saveButton).toBeEnabled();

    await user.click(saveButton);

    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not delete a document when confirmation is cancelled", async () => {
    const user = userEvent.setup();

    const { onDelete, onClose } = renderManagedModal();

    const confirmMock = vi
      .spyOn(window, "confirm")
      .mockReturnValue(false);

    try {
      await user.click(
        screen.getByRole("button", {
          name: "Delete",
          exact: true,
        })
      );

      expect(confirmMock).toHaveBeenCalledTimes(1);
      expect(onDelete).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      confirmMock.mockRestore();
    }
  });
});