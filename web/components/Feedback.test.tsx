import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test } from "vitest";
import { Feedback } from "./Feedback";
test("failure replaces progress", () => {
  expect(render(<Feedback label="Loading job…" busy error="" />)).toContain(
    "Loading job…",
  );
  expect(
    render(<Feedback label="Loading job…" busy error="Retry" />),
  ).toContain("alert");
});
test("idle progress takes no space", () => {
  expect(render(<Feedback label="Loading job…" busy={false} error="" />)).toBe(
    "",
  );
});
