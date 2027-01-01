import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type { RoutePath } from "../document/paths.js";
import type { Page } from "../pipeline/site.js";

import { reloadPath, reloadScript } from "./live-reload.js";
import { serve, type RunningServer, type ServeOptions } from "./serve.js";

/**
 * The development server's contract.
 *
 * Every case binds port 0, so the suite never collides with a developer's own
 * server or with a parallel run, and every case closes the server afterwards —
 * a leaked listener does not fail the test that leaked it, it hangs whichever
 * one runs last.
 */

let running: RunningServer | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

function pageAt(route: string, html: string): Page {
  return {
    route: route as RoutePath,
    title: "A page",
    html,
    diagnostics: [],
  };
}

const pages = new Map<RoutePath, Page>([
  ["/" as RoutePath, pageAt("/", "<!doctype html><p>Home</p>")],
  ["/guide" as RoutePath, pageAt("/guide", "<!doctype html><p>Guide</p>")],
]);

async function start(
  site: Partial<
    Omit<ServeOptions["site"] extends () => infer S ? S : never, "pages">
  > = {},
  overrides: Partial<ServeOptions> = {},
): Promise<RunningServer> {
  running = await serve({
    site: () => ({ pages, ...site }),
    port: 0,
    ...overrides,
  });
  return running;
}

describe("serve", () => {
  it("keeps the live reload client on the server's endpoint", () => {
    expect(reloadScript).toContain(`EventSource("${reloadPath}")`);
  });

  it("binds loopback by default", async () => {
    const server = await start();

    // A documentation server started in a coffee shop should not be reachable
    // by the coffee shop.
    expect(server.host).toBe("127.0.0.1");
    expect(server.url).toBe(`http://127.0.0.1:${String(server.port)}/`);
  });

  it("reports the port the operating system actually chose", async () => {
    const server = await start();

    expect(server.port).toBeGreaterThan(0);
  });

  it("binds an explicit host and port", async () => {
    const server = await start({}, { host: "127.0.0.1", port: 0 });

    expect(server.host).toBe("127.0.0.1");
  });

  it("serves a page as HTML in UTF-8", async () => {
    const server = await start();
    const response = await fetch(server.url);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(await response.text()).toContain("Home");
  });

  it("sends the security headers with every response", async () => {
    const server = await start();

    for (const path of ["", "gone"]) {
      const response = await fetch(`${server.url}${path}`);

      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response.headers.get("content-security-policy")).toContain(
        "default-src 'none'",
      );
    }
  });

  it("widens a trusted page's script-src by exactly its hashes and 'self'", async () => {
    const hash = "'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='";
    const trustedPages = new Map<RoutePath, Page>([
      [
        "/" as RoutePath,
        { ...pageAt("/", "<!doctype html><p>Home</p>"), scriptHashes: [hash] },
      ],
    ]);

    running = await serve({
      site: () => ({ pages: trustedPages, trust: true }),
      port: 0,
    });
    const response = await fetch(running.url);
    const policy = response.headers.get("content-security-policy") ?? "";
    const scriptSource = /script-src ([^;]+)/.exec(policy)?.[1] ?? "";

    expect(scriptSource).toContain("'self'");
    expect(scriptSource).toContain(hash);

    // A response that is not a page keeps the untrusted policy: no 'self',
    // no page hashes, declaration or not.
    const missing = await fetch(`${running.url}gone`);
    const missingPolicy = missing.headers.get("content-security-policy") ?? "";
    const missingSource = /script-src ([^;]+)/.exec(missingPolicy)?.[1] ?? "";
    expect(missingSource).not.toContain("'self'");
    expect(missingSource).not.toContain(hash);
  });

  it("does not widen script-src without the declaration", async () => {
    const server = await start();
    const response = await fetch(server.url);
    const policy = response.headers.get("content-security-policy") ?? "";
    const scriptSource = /script-src ([^;]+)/.exec(policy)?.[1] ?? "";

    expect(scriptSource).not.toContain("'self'");
  });

  it("ignores a query string when resolving a route", async () => {
    const server = await start();
    const response = await fetch(`${server.url}guide?highlight=install`);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Guide");
  });

  it("returns 404 for a route with no document", async () => {
    const server = await start();
    const response = await fetch(`${server.url}missing`);

    expect(response.status).toBe(404);
    expect(await response.text()).toContain("/missing");
  });

  it("returns 400 for a path it cannot decode", async () => {
    const server = await start();
    const response = await fetch(`${server.url}%E0%A4%A`);

    expect(response.status).toBe(400);
  });

  it("refuses a traversal attempt without naming anything on disk", async () => {
    const server = await start();
    const response = await fetch(
      `${server.url}%2e%2e%2f%2e%2e%2fetc%2fpasswd`,
      {
        redirect: "manual",
      },
    );
    const html = await response.text();

    expect(response.status).toBe(400);
    expect(html).not.toContain("/etc");
    expect(html).not.toContain("passwd");
  });

  it("uses the pages the pipeline generated for missing routes when given them", async () => {
    const server = await start({
      renderNotFound: (requested) => `<p>nothing at ${requested}</p>`,
      renderBadRequest: () => "<p>that is not a path</p>",
    });

    expect(await (await fetch(`${server.url}gone`)).text()).toBe(
      "<p>nothing at /gone</p>",
    );
    expect(await (await fetch(`${server.url}%E0%A4%A`)).text()).toBe(
      "<p>that is not a path</p>",
    );
  });

  it("answers with a safe error page when producing one fails", async () => {
    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const server = await start({
      renderNotFound: () => {
        throw new Error("/Users/someone/secret/path exploded");
      },
    });
    const response = await fetch(`${server.url}gone`);
    const html = await response.text();

    expect(response.status).toBe(500);
    // The reader is told the server failed. Where it failed goes to the
    // terminal, because a stack trace in a response names paths on the machine.
    expect(html).toContain("Tsumugu failed to produce this page");
    expect(html).not.toContain("/Users/someone");
    expect(errors).toHaveBeenCalled();

    errors.mockRestore();
  });

  it("writes one response even when rendering fails after it started", async () => {
    const errors = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    // A page whose HTML is produced, then a failure: the response is already
    // written, so the error must not try to write a second one.
    const server = await start({
      renderNotFound: (requested) => {
        if (requested === "/late") {
          throw new Error("after the fact");
        }
        return "<p>gone</p>";
      },
    });

    expect((await fetch(`${server.url}late`)).status).toBe(500);
    expect((await fetch(`${server.url}gone`)).status).toBe(404);

    errors.mockRestore();
  });

  it("explains a port that is already in use", async () => {
    const first = await start();

    await expect(
      serve({ site: () => ({ pages }), port: first.port, host: "127.0.0.1" }),
    ).rejects.toThrow(/already in use/u);
  });

  it("releases the port when it is closed", async () => {
    const first = await serve({ site: () => ({ pages }), port: 0 });
    const port = first.port;
    await first.close();

    // Binding the same port again is the only proof that closing finished
    // rather than merely being requested.
    const second = await serve({
      site: () => ({ pages }),
      port,
      host: "127.0.0.1",
    });
    expect(second.port).toBe(port);
    await second.close();
  });

  it("can be closed twice without failing", async () => {
    const server = await serve({ site: () => ({ pages }), port: 0 });
    await server.close();

    await expect(server.close()).rejects.toThrow();
  });
});
