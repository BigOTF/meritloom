import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Page from "./page";

test("home exposes a main landmark", () => {
  expect(renderToStaticMarkup(<Page />)).toContain("<main");
});
