import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, test } from "vitest";
import { Feedback } from "./Feedback";
test("failure replaces progress", () => {
  expect(render(<Feedback busy error="" />)).toContain("status");
  expect(render(<Feedback busy error="Retry" />)).toContain("alert");
});
