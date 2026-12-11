# Document Hub User Guide

**Application:** AI Study Companion  
**Use Case:** KV-1.0 — Upload, Organize, and Reuse Study Documents  
**Jira Issue:** SCRUM-168  
**Sprint:** 6  
**Author:** Luis E. Aldana Jr.  
**Last Updated:** December 10, 2026  

---

## 1. Overview

The Document Hub provides a centralized location for students to upload, organize, manage, and reuse academic study materials.

Uploaded documents can be processed and used with the application's AI-powered study tools, reducing the need to manually enter study material multiple times.

The Document Hub was previously labeled Textbook Hub. Its user-facing name was updated during Sprint 6 to better reflect its supported functionality.

## 2. Getting Started

1. Log in to your AI Study Companion account.
2. Navigate to the Dashboard.
3. Select Document Hub.
4. The Document Hub displays the upload form and your existing document library.

## 3. Supported File Formats

| File Format | Extension | Supported |
|---|---|---|
| Plain text | .txt | Yes |
| Digital-text PDF | .pdf | Yes |
| Microsoft Word | .docx | Yes |
| Images | .png, .jpg | No |
| Legacy Word | .doc | No |

### Upload Limitations

- Maximum file size: 10 MB per document.
- PDF documents should contain extractable digital text.
- Scanned or image-only PDFs may fail text extraction.
- Unsupported file types are rejected.
- A document must be successfully processed before AI study actions become available.

## 4. Uploading a Document

1. Locate the Add a study document section.
2. Click the file selection control.
3. Select a supported document from your device.
4. Choose a category.
5. Enter the associated course, if applicable.
6. Click Upload.
7. Locate the uploaded document in your library.
8. Confirm that its processing status is Ready.

### Available Categories

- Textbook
- Lecture Notes
- Study Guide
- Assignment
- Reference
- Other

### Example

| Field | Example |
|---|---|
| File | compiler-notes.pdf |
| Category | Lecture Notes |
| Course | CPSC 323 |
| Expected Status | Ready |

## 5. Document Processing Status

| Status | Description |
|---|---|
| Ready | Text processing has completed successfully. |
| Processing | The document is still being processed. |
| Failed | The application could not successfully process the document. |

AI study actions are available only when the document status is Ready.

If processing fails, open the document details and select Retry Processing.

## 6. Organizing Your Documents

### Filter by Category

1. Locate the Category filter in the document library.
2. Select the desired category.
3. Only documents matching that category will be displayed.

### Filter by Course

1. Locate the Course filter.
2. Select the desired course.
3. Only documents associated with that course will be displayed.

Category and course filters can be used together.

### Sort Documents

The Document Hub provides the following sorting options:

- Newest first
- Oldest first
- Name A–Z
- Name Z–A

### Clear Filters

Select Clear filters to remove active category and course filters and display all documents.

### Refresh Documents

Select Refresh to retrieve the latest document library information.

## 7. Viewing Document Details

Select a document card to open the Document details window.

The window displays document information including:

- Document name
- Category
- Course
- File type
- Processing status
- File size
- Extracted text length
- Upload date

Select Close to return to the document library.

## 8. Editing Document Information

1. Select the document you want to edit.
2. Modify the Name, Category, or Course fields.
3. Select Save.
4. Verify that the updated information appears in your document library.

If saving fails, an error message will appear. The document details window remains open so that the operation can be retried.

## 9. Reusing Documents with AI Study Tools

Documents with a Ready status can be reused with the application's AI-powered study features.

### Generate Notes

1. Open a Ready document.
2. Select Generate Notes.
3. The application navigates to Summarization.
4. Extracted document content becomes available as study material.
5. Use the summarization controls to generate study notes.

### Generate Quiz

1. Open a Ready document.
2. Select Generate Quiz.
3. The application navigates to the Quiz Generator.
4. Use the available quiz generation controls to create practice questions from the document.

### Generate Flashcards

1. Open a Ready document.
2. Select Generate Flashcards.
3. The application navigates to the Flashcards feature.
4. Use the available generation controls to create study flashcards from the document.

## 10. Deleting a Document

1. Select the document you want to remove.
2. Select Delete in the document details window.
3. Review the confirmation message.
4. Confirm the deletion to remove the document.

Select Cancel if you do not want to delete the document.

**Warning:** Confirmed document deletion cannot be undone.

## 11. Troubleshooting

| Problem | Possible Cause | Recommended Action |
|---|---|---|
| Upload rejected | Unsupported file format | Select a TXT, PDF, or DOCX file. |
| File is too large | File exceeds 10 MB | Reduce the file size or split the document. |
| No file selected | Upload attempted without a document | Select a supported file before uploading. |
| Processing failed | Text extraction or processing error | Open document details and select Retry Processing. |
| AI study buttons unavailable | Document is not Ready | Wait for processing or retry a failed document. |
| Metadata changes fail to save | Network or server error | Retry saving the changes. |
| No matching documents | Active category or course filters | Select Clear filters. |
| Document library fails to load | Connection or server error | Select Refresh and verify connectivity. |
| AI generation fails | AI provider or service error | Retry the generation operation. |

## 12. Document Privacy and Security

The Document Hub requires an authenticated user account.

Document ownership protections restrict access to documents belonging to other users. Supabase row-level security policies were validated during Sprint 6 integration testing.

Users should avoid uploading unnecessary sensitive or confidential information.

## 13. Sprint 6 Verification

The Document Hub was reviewed and validated during the Sprint 6 project handoff.

Verification included:

- Document upload and processing.
- Metadata editing.
- Document retrieval after refreshing.
- Document-to-Summarization integration.
- Upload validation and error recovery.
- Category and course filtering.
- Deletion cancellation.
- Document ownership and row-level security tests.
- Successful CI pipeline execution.
- Post-merge regression testing.

### Related Work

- SCRUM-168: User Documentation
- SCRUM-238: Final Document Hub Regression & Release Verification
- Pull Request #91: Document Hub Regression and Release Verification

[View Pull Request #91](https://github.com/kosoknarith/CPSC_491_Study_Companion/pull/91)

---

AI Study Companion | CPSC 491-10 | Group 5 | Sprint 6
