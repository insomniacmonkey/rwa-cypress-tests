// @ts-check
import "@cypress/code-coverage/support";
import "./commands";
import "./ui";
import "cypress-axe";
import { isMobile } from "./utils";

// Tag filtering (@cypress/grep). Loaded with require: see cypress/grep-tags.d.ts for why.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require("@cypress/grep").register();

beforeEach(() => {
  // cy.intercept middleware to remove 'if-none-match' headers from all requests
  // to prevent the server from returning cached responses of API requests
  cy.intercept(
    { url: "http://localhost:3001/**", middleware: true },
    (req) => delete req.headers["if-none-match"]
  );

  // Throttle API responses for mobile testing to simulate real world condition
  if (isMobile()) {
    cy.intercept({ url: "http://localhost:3001/**", middleware: true }, (req) => {
      req.on("response", (res) => {
        // Throttle the response to 1 Mbps to simulate a mobile 3G connection
        res.setThrottle(1000);
      });
    });
  }
});
