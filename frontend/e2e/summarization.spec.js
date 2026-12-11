import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { login } from "./fixtures/auth.js";

// SCRUM-255: Critical Summarization E2E workflow.
// AI responses are controlled, but authentication and
// successful summary persistence use the real backend.

const GENERATE_API = "**/api/ai/summarize";
const SAVE_API = "**/api/summaries";

const NOTES_PLACEHOLDER =
  "Paste your notes or study material here...";

function createNotes() {
  return `Binary search repeatedly halves a sorted array. E2E run: ${randomUUID()}`;
}

function generateButton(page) {
  return page.getByRole("button", {
    name: "Generate Summary",
    exact: true,
  });
}

function savedHistory(page) {
  return page.getByRole("region", {
    name: "Recent saved summaries",
  });
}

function isResponse(response, path, method) {
  return (
    new URL(response.url()).pathname === path &&
    response.request().method() === method
  );
}

// Intercept AI generation without calling live Claude.
async function mockGeneration(page, replies) {
  const requests = [];

  await page.route(GENERATE_API, async (route) => {
    const request = route.request();

    requests.push(request.postDataJSON());

    const reply = replies[requests.length - 1] || {
      status: 500,
      body: { error: "Unexpected generation request." },
    };

    await route.fulfill({
      status: reply.status,
      json: reply.body,
    });
  });

  return requests;
}

// Wait for history to include the expected saved content.
function waitForHistory(page, notes, summary) {
  return page.waitForResponse(async (response) => {
    if (
      !isResponse(response, "/api/summaries", "GET") ||
      response.status() !== 200
    ) {
      return false;
    }

    const data = await response.json().catch(() => null);

    return data?.summaries?.some(
      (item) =>
        item.sourceText === notes &&
        item.summary === summary
    ) ?? false;
  });
}

// Retrieve a specific saved record through the actual UI.
async function verifySavedRecord(page, records, savedId) {
  const index = records.findIndex(
    (item) => item.id === savedId
  );

  expect(index).toBeGreaterThanOrEqual(0);

  const record = records[index];
  const history = savedHistory(page);

  const entry = history
    .getByRole("button", { name: /^Summary from / })
    .nth(index);

  await expect(entry).toBeVisible();
  await entry.click();

  await expect(entry).toHaveAttribute(
    "aria-expanded",
    "true"
  );

  await expect(
    history.getByText(record.summary, { exact: true })
  ).toBeVisible();

  await expect(
    history.getByText(record.sourceText, { exact: true })
  ).toBeVisible();
}

test.describe("SCRUM-255 Summarization E2E", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);

    await page.goto("/summarization");

    await expect(page).toHaveURL(/\/summarization\/?$/);

    await expect(
      page.getByRole("heading", {
        name: "Summarization",
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByPlaceholder(NOTES_PLACEHOLDER)
    ).toBeEnabled();
  });

  // SUM-01 through SUM-06
  test("generates, saves and retrieves consecutive summaries", async ({
    page,
  }) => {
    test.setTimeout(60_000);

    const notes = createNotes();

    const firstSummary =
      "Binary search efficiently searches sorted arrays.";

    const secondSummary =
      "Binary search halves the remaining search interval.";

    const generationRequests = await mockGeneration(
      page,
      [
        {
          status: 200,
          body: { summary: firstSummary },
        },
        {
          status: 200,
          body: { summary: secondSummary },
        },
      ]
    );

    const textarea =
      page.getByPlaceholder(NOTES_PLACEHOLDER);

    await textarea.fill(notes);

    const savedIds = [];

    // Generate twice without modifying the notes.
    for (const summary of [firstSummary, secondSummary]) {
      await expect(textarea).toHaveValue(notes);

      const [saveResponse, historyResponse] =
        await Promise.all([
          page.waitForResponse((response) =>
            isResponse(
              response,
              "/api/summaries",
              "POST"
            )
          ),
          waitForHistory(page, notes, summary),
          generateButton(page).click(),
        ]);

      expect(saveResponse.status()).toBe(201);

      expect(
        saveResponse.request().postDataJSON()
      ).toEqual({
        sourceText: notes,
        summary,
      });

      const saved = await saveResponse.json();

      expect(saved.id).toBeTruthy();

      savedIds.push(saved.id);

      await expect(
        page.getByRole("heading", {
          name: "Generated Summary",
          exact: true,
          level: 2,
        })
      ).toBeVisible();

      await expect(
        page.getByText(summary, { exact: true }).first()
      ).toBeVisible();

      await expect(generateButton(page)).toBeEnabled();

      const historyData = await historyResponse.json();

      expect(historyData.summaries).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: saved.id,
            sourceText: notes,
            summary,
          }),
        ])
      );
    }

    expect(generationRequests).toEqual([
      { notes },
      { notes },
    ]);

    expect(new Set(savedIds).size).toBe(2);

    // Refresh and retrieve both persisted records.
    const [historyResponse] = await Promise.all([
      waitForHistory(page, notes, secondSummary),
      page.reload(),
    ]);

    const historyData = await historyResponse.json();

    expect(historyData.summaries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: savedIds[0],
          sourceText: notes,
          summary: firstSummary,
        }),
        expect.objectContaining({
          id: savedIds[1],
          sourceText: notes,
          summary: secondSummary,
        }),
      ])
    );

    await verifySavedRecord(
      page,
      historyData.summaries,
      savedIds[1]
    );

    await verifySavedRecord(
      page,
      historyData.summaries,
      savedIds[0]
    );

    expect(generationRequests).toHaveLength(2);
  });

  // SUM-07: Empty input validation.
  test("rejects empty study material", async ({ page }) => {
    const generationRequests =
      await mockGeneration(page, []);

    await page
      .getByPlaceholder(NOTES_PLACEHOLDER)
      .fill("");

    await generateButton(page).click();

    await expect(
      page.getByText(
        "Please enter study material before generating a summary."
      )
    ).toBeVisible();

    expect(generationRequests).toHaveLength(0);
  });

  // SUM-08: AI provider failure.
  test("handles AI generation failure", async ({ page }) => {
    const generationRequests = await mockGeneration(
      page,
      [
        {
          status: 503,
          body: { error: "AI provider unavailable." },
        },
      ]
    );

    const saveRequests = [];

    await page.route(SAVE_API, async (route) => {
      if (route.request().method() === "POST") {
        saveRequests.push(
          route.request().postDataJSON()
        );

        await route.fulfill({
          status: 500,
          json: { error: "Unexpected save request." },
        });

        return;
      }

      await route.continue();
    });

    const notes = createNotes();

    await page
      .getByPlaceholder(NOTES_PLACEHOLDER)
      .fill(notes);

    await generateButton(page).click();

    await expect(
      page.getByText("AI provider unavailable.", {
        exact: true,
      })
    ).toBeVisible();

    await expect(
      page.getByRole("heading", {
        name: "Generated Summary",
        exact: true,
        level: 2,
      })
    ).toHaveCount(0);

    await expect(generateButton(page)).toBeEnabled();

    expect(generationRequests).toEqual([{ notes }]);
    expect(saveRequests).toHaveLength(0);
  });

  // SUM-09: Save failure and retry.
  test("retries a failed summary save without regenerating", async ({
    page,
  }) => {
    const notes = createNotes();

    const summary =
      "Binary search reduces the search space efficiently.";

    const generationRequests = await mockGeneration(
      page,
      [
        {
          status: 200,
          body: { summary },
        },
      ]
    );

    const saveRequests = [];

    await page.route(SAVE_API, async (route) => {
      if (route.request().method() === "POST") {
        saveRequests.push(
          route.request().postDataJSON()
        );

        // Fail only the first save attempt.
        if (saveRequests.length === 1) {
          await route.fulfill({
            status: 500,
            json: {
              error: "Test summary save unavailable.",
            },
          });

          return;
        }
      }

      // Allow the retry to reach the real backend.
      await route.continue();
    });

    await page
      .getByPlaceholder(NOTES_PLACEHOLDER)
      .fill(notes);

    await generateButton(page).click();

    await expect(
      page.getByText(summary, { exact: true })
    ).toBeVisible();

    await expect(
      page.getByText("Test summary save unavailable.", {
        exact: true,
      })
    ).toBeVisible();

    const retryButton = page.getByRole("button", {
      name: "Retry Save",
      exact: true,
    });

    await expect(retryButton).toBeEnabled();

    expect(saveRequests).toHaveLength(1);

    const [retryResponse, historyResponse] =
      await Promise.all([
        page.waitForResponse((response) =>
          isResponse(
            response,
            "/api/summaries",
            "POST"
          )
        ),
        waitForHistory(page, notes, summary),
        retryButton.click(),
      ]);

    expect(retryResponse.status()).toBe(201);

    const saved = await retryResponse.json();
    const historyData = await historyResponse.json();

    expect(historyData.summaries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: saved.id,
          sourceText: notes,
          summary,
        }),
      ])
    );

    await expect(retryButton).toHaveCount(0);

    expect(generationRequests).toEqual([{ notes }]);

    expect(saveRequests).toEqual([
      { sourceText: notes, summary },
      { sourceText: notes, summary },
    ]);
  });
});