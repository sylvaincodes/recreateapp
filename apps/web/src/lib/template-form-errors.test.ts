import { describe, expect, it } from "vitest"
import {
  fieldPathForServerIssue,
  flattenFieldErrors,
  groupIssuesByStep,
  stepForField,
  summarizeIssues,
} from "./template-form-errors"

describe("template form errors", () => {
  it("maps fields to their step", () => {
    expect(stepForField("name")).toBe(1)
    expect(stepForField("previewAssetId")).toBe(1)
    expect(stepForField("posterAssetId")).toBe(1)
    expect(stepForField("referenceVideoDurationSec")).toBe(1)
    expect(stepForField("modelId")).toBe(2)
    expect(stepForField("promptTemplate")).toBe(3)
    expect(stepForField("inputs.0.key")).toBe(3)
  })

  it("flattens nested react-hook-form errors", () => {
    const issues = flattenFieldErrors({
      name: { type: "required", message: "Name is required" },
      inputs: [
        { key: { type: "pattern", message: "Invalid key" } },
        { label: { message: "Label is required" } },
      ],
    })

    expect(issues).toEqual([
      { path: "name", message: "Name is required" },
      { path: "inputs.0.key", message: "Invalid key" },
      { path: "inputs.1.label", message: "Label is required" },
    ])
  })

  it("groups summaries by step in order", () => {
    const groups = groupIssuesByStep(
      summarizeIssues([
        { path: "promptTemplate", message: "Missing input" },
        { path: "name", message: "Name is required" },
      ]),
    )

    expect(groups.map((group) => group.step)).toEqual([1, 3])
  })

  it("maps server input keys back to the form row", () => {
    expect(
      fieldPathForServerIssue("inputs.hero", [{ key: "hero" }, { key: "other" }]),
    ).toBe("inputs.0.key")
    expect(fieldPathForServerIssue("inputs.ghost", [])).toBe("promptTemplate")
    expect(fieldPathForServerIssue("slug", [])).toBe("slug")
  })
})
