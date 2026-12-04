/**
 * API helper layer. Import in specs as:
 *   import { api } from "../../../support/api";
 */
import * as client from "./client";
import * as assertions from "./assertions";
import * as environment from "./environment";
import * as factories from "./factories";

export const api = { ...client, ...environment, ...factories };
export { assertions };
export type { TestUser, GqlBody } from "./client";
