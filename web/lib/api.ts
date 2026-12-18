import createClient from "openapi-fetch";
import type { paths } from "./schema";

export const api = createClient<paths>({ credentials: "same-origin", headers: { "X-Meritloom": "1" } });
