import { startDev, type DevResult } from "tsumugu";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  withTemporaryDirectory,
  writeFiles,
} from "./helpers/temporary-directory.js";

/**
 * The vertical slice, end to end.
 *
 * A directory with a Markdown file in it, served over HTTP through the real
 * scanner, document model, renderer, AST, theme, Virtual Tree, serializer and
 * router. Nothing is stubbed. If any of those abstractions were wrong, this is
 * where composing them would stop working.
 *
 * Port 0 lets the operating system pick a free port, so the suite never
 * collides with a developer's own server or with a parallel run.
 */

let running: DevResult | undefined;

afterEach(async () => {
  // Closed here rather than in each test, so a failing assertion still
  // releases the port instead of leaving the suite hanging.
  await running?.server.close();
  running = undefined;
});

async function serveFixture(
  files: Readonly<Record<string, string>>,
  // Synchronous callbacks are accepted, so an assertion-only case need not be
  // written async with nothing to await.
  run: (result: DevResult) => void | Promise<void>,
): Promise<void> {
  await withTemporaryDirectory(async (root) => {
    await writeFiles(root, files);
    running = await startDev({ root, port: 0 });

    try {
      await run(running);
    } finally {
      // Inside the directory's lifetime, deliberately: on Windows, deleting a
      // directory that is still being watched crashes the process inside
      // libuv, so the watcher must die before the directory does — even when
      // the assertion above already failed. `afterEach` stays as a backstop.
      await running.server.close();
      running = undefined;
    }
  });
}

const page =
  "---\ntitle: Getting started\n---\n\n# Getting started\n\nRun `npx tsumugu dev`.\n";

describe("a directory with one Markdown file", () => {
  it("is served at / with a successful status and HTML content type", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const response = await fetch(server.url);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "text/html; charset=utf-8",
      );
    });
  });

  it("returns a complete page containing the title and the content", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const html = await (await fetch(server.url)).text();

      expect(html.startsWith("<!doctype html>")).toBe(true);
      // The title came from front matter through the shared precedence rules.
      // The home page names the site, so the tab says the page's title once
      // rather than repeating it either side of a separator.
      expect(html).toContain("<title>Getting started</title>");
      expect(html).toContain('<h1 id="getting-started">Getting started');
      // Inline code survived the AST, the theme and the serializer.
      expect(html).toContain("<code>npx tsumugu dev</code>");
    });
  });

  it("escapes document text on the way out", async () => {
    await serveFixture(
      { "index.md": "# Title\n\nA <script>alert(1)</script> tag.\n" },
      async ({ server }) => {
        const html = await (await fetch(server.url)).text();

        // The last boundary did its job: nothing an author wrote becomes
        // markup the browser executes.
        expect(html).not.toContain("<script>alert(1)</script>");
        expect(html).toContain("&lt;script&gt;");
      },
    );
  });

  it("forbids scripts at the browser level, not only in the markup", async () => {
    await withTemporaryDirectory(async (root) => {
      await writeFiles(root, { "index.md": page });
      running = await startDev({ root, port: 0, watch: false });

      const response = await fetch(running.server.url);
      const policy = response.headers.get("content-security-policy") ?? "";

      // The security model stated as something the browser enforces rather
      // than something Tsumugu promises.
      expect(policy).toContain("default-src 'none'");
      // Only hashes, never a wildcard and never `unsafe-inline`: an author's
      // script and an injected one are both still refused.
      expect(policy).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/u);
      expect(policy).not.toMatch(/script-src[^;]*(unsafe-inline|'self'|\*)/u);
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    });
  });

  it("allows exactly one script, by its hash, when live reload is on", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const response = await fetch(server.url);
      const policy = response.headers.get("content-security-policy") ?? "";

      // A hash cannot be forged into matching different content, so an author's
      // script and an injected one are both still refused.
      expect(policy).toMatch(/script-src 'sha256-[A-Za-z0-9+/=]+'/u);
      // Styles are inline; scripts are not, and must never become so here.
      expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/u);
      expect(policy).toContain("connect-src 'self'");
    });
  });

  it("reports no diagnostics for a well-formed project", async () => {
    await serveFixture({ "index.md": page }, (result) => {
      expect(result.diagnostics).toEqual([]);
      expect(result.pageCount).toBe(1);
    });
  });
});

describe("routing through the real rules", () => {
  const files = {
    "index.md": "# Home\n",
    "guide/setup.md": "# Setup\n",
    "guide/index.md": "# Guide\n",
  };

  it("maps files to the routes the routing rules define", async () => {
    await serveFixture(files, async ({ server, pageCount }) => {
      expect(pageCount).toBe(3);

      for (const [route, heading] of [
        ["", '<h1 id="home">Home'],
        ["guide", '<h1 id="guide">Guide'],
        ["guide/setup", '<h1 id="setup">Setup'],
      ] as const) {
        const response = await fetch(`${server.url}${route}`);

        expect(response.status, `/${route}`).toBe(200);
        expect(await response.text()).toContain(heading);
      }
    });
  });

  it("serves a page whose path needs encoding", async () => {
    await serveFixture(
      { "getting started.md": "# Spaced\n" },
      async ({ server }) => {
        const response = await fetch(`${server.url}getting%20started`);

        expect(response.status).toBe(200);
        expect(await response.text()).toContain('<h1 id="spaced">Spaced');
      },
    );
  });
});

describe("machine-readable outputs", () => {
  const files = {
    "index.md": "---\ndescription: The handbook\n---\n\n# Handbook\n",
    "guide/setup.md": "# Setup\n\n## Install\n",
    "draft.md": "---\nhidden: true\n---\n\n# Draft\n",
  };

  it("serves a JSON corpus derived from the same documents as the pages", async () => {
    await serveFixture(files, async ({ server }) => {
      const response = await fetch(`${server.url}documents.json`);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/json; charset=utf-8",
      );

      const body = (await response.json()) as {
        readonly schemaVersion: number;
        readonly documents: readonly {
          readonly route: string;
          readonly hidden: boolean;
          readonly headings: readonly { readonly text: string }[];
        }[];
      };

      expect(body.schemaVersion).toBe(1);
      expect(body.documents.map((entry) => entry.route)).toEqual([
        "/",
        "/draft",
        "/guide/setup",
      ]);
      expect(
        body.documents.find((entry) => entry.route === "/draft")?.hidden,
      ).toBe(true);
      expect(
        body.documents
          .find((entry) => entry.route === "/guide/setup")
          ?.headings.map((heading) => heading.text),
      ).toEqual(["Setup", "Install"]);
    });
  });

  it("serves llms.txt without the pages an author hid", async () => {
    await serveFixture(files, async ({ server }) => {
      const response = await fetch(`${server.url}llms.txt`);
      const text = await response.text();

      expect(response.headers.get("content-type")).toBe(
        "text/plain; charset=utf-8",
      );
      expect(text).toContain("# Handbook");
      expect(text).toContain("- [Setup](/guide/setup)");
      expect(text).not.toContain("Draft");
    });
  });

  it("serves a search index split by heading", async () => {
    await serveFixture(files, async ({ server }) => {
      const response = await fetch(`${server.url}search.json`);

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe(
        "application/json; charset=utf-8",
      );

      const body = (await response.json()) as {
        readonly entries: readonly {
          readonly url: string;
          readonly document: string;
        }[];
      };

      expect(body.entries.map((entry) => entry.url)).toContain(
        "/guide/setup#install",
      );
      // A page an author hid is not found by searching either.
      expect(body.entries.some((entry) => entry.document === "Draft")).toBe(
        false,
      );
    });
  });

  it("serves a search page that works without JavaScript", async () => {
    await serveFixture(files, async ({ server }) => {
      const response = await fetch(`${server.url}search?q=install`);
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(html).toContain("Search");
      expect(html).toContain('href="/guide/setup"');
    });
  });

  it("serves a sitemap under the address it answered on", async () => {
    await serveFixture(files, async ({ server }) => {
      const response = await fetch(`${server.url}sitemap.xml`);
      const xml = await response.text();

      expect(response.headers.get("content-type")).toBe(
        "application/xml; charset=utf-8",
      );
      expect(xml).toContain(`<loc>${server.url}guide/setup</loc>`);
      expect(xml).not.toContain("/draft");
    });
  });

  it("lets an authored file win over the generated one", async () => {
    await serveFixture(
      { ...files, "llms.txt": "written by hand\n" },
      async ({ server }) => {
        // Somebody who committed their own file meant it.
        expect(await (await fetch(`${server.url}llms.txt`)).text()).toBe(
          "written by hand\n",
        );
      },
    );
  });
});

describe("problems a user will actually hit", () => {
  it("explains an empty documentation root instead of failing", async () => {
    await serveFixture({}, async ({ server, pageCount, diagnostics }) => {
      expect(pageCount).toBe(0);
      expect(diagnostics).toEqual([]);

      const response = await fetch(server.url);

      // A project with no documents is a project someone just started, not an
      // error condition — so it gets a page saying what to do next.
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("no documents yet");
    });
  });

  it("generates a landing page when the root has no index document", async () => {
    await serveFixture(
      {
        "guide/setup.md": "# Setup\n",
        "secret.md": "---\nhidden: true\n---\n\n# Secret\n",
      },
      async ({ server, pageCount }) => {
        const response = await fetch(server.url);
        const html = await response.text();

        expect(response.status).toBe(200);
        // Generated, so it does not count as a document the author wrote.
        expect(pageCount).toBe(2);
        expect(html).toContain('href="/guide/setup"');
        // A hidden document keeps its route and stays off every listing.
        expect(html).not.toContain("Secret");
        expect((await fetch(`${server.url}secret`)).status).toBe(200);
      },
    );
  });

  it("lets an authored index document replace the generated landing page", async () => {
    await serveFixture(
      { "index.md": page, "guide/setup.md": "# Setup\n" },
      async ({ server }) => {
        const html = await (await fetch(server.url)).text();

        expect(html).toContain("Getting started");
        expect(html).not.toContain("to write your own");
      },
    );
  });

  it("lists the routes that do exist when one is not found", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const response = await fetch(`${server.url}nope`);
      const html = await response.text();

      expect(response.status).toBe(404);
      // Turning "not found" into something actionable is the difference
      // between a 404 and a dead end. It is the same page as every other,
      // through the same theme and shell.
      expect(html).toContain("/nope");
      expect(html).toContain("Page not found");
      expect(html).toContain('href="/"');
      expect(html).toContain("tsumugu-doc");
    });
  });

  it("rewrites accepted relative document links to served routes", async () => {
    await serveFixture(
      {
        "index.md": "# Home\n\n[Guide](./guide.md)\n",
        "guide/index.md": "# Guide\n\n[Home](../index.md)\n",
      },
      async ({ server }) => {
        const home = await (await fetch(server.url)).text();
        const guide = await (await fetch(`${server.url}guide`)).text();

        expect(home).toContain('href="/guide"');
        expect(home).not.toContain('href="./guide.md"');
        expect(guide).toContain('href="/"');
        expect(guide).not.toContain('href="../index.md"');
      },
    );
  });

  it("serves an image next to the document that references it", async () => {
    await serveFixture(
      {
        "index.md": "# With a picture\n\n![A diagram](/images/diagram.png)\n",
        "images/diagram.png": "pretend this is a png",
      },
      async ({ server }) => {
        const response = await fetch(`${server.url}images/diagram.png`);

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe("image/png");
        // Development: an edited file shows up on reload rather than being
        // explained away as a cache.
        expect(response.headers.get("cache-control")).toBe("no-store");
      },
    );
  });

  it("does not serve a document's own source as a file", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const response = await fetch(`${server.url}index.md`);

      expect(response.status).toBe(404);
    });
  });

  it("reports a link to a page that does not exist, on the page that links it", async () => {
    await serveFixture(
      {
        "index.md": "# Home\n\n[Gone](/gone) and [fine](/guide/setup).\n",
        "guide/setup.md": "# Setup\n",
      },
      async ({ server, diagnostics }) => {
        const html = await (await fetch(server.url)).text();

        // On the page, where the person editing it will see it, and not only
        // in the terminal they may have scrolled past.
        expect(html).toContain("link/unknown-document");
        expect(html).toContain("/gone");
        expect(html).toContain(
          '<code class="tsumugu-location">index.md:3:1</code>',
        );
        expect(
          diagnostics.filter((entry) => entry.code === "link/unknown-document"),
        ).toHaveLength(1);
      },
    );
  });

  it("reports a link to a heading that is not there", async () => {
    await serveFixture(
      {
        "index.md": "# Home\n\n[Install](/guide/setup#install)\n",
        "guide/setup.md": "# Setup\n\n## Configure\n",
      },
      async ({ server }) => {
        expect(await (await fetch(server.url)).text()).toContain(
          "link/unknown-fragment",
        );
      },
    );
  });

  it("shows a file-level location for a front-matter typo", async () => {
    await serveFixture(
      { "index.md": "---\nhiden: true\n---\n\n# Home\n" },
      async ({ server }) => {
        const html = await (await fetch(server.url)).text();

        expect(html).toContain("metadata/unknown-key-typo");
        expect(html).toContain(
          '<code class="tsumugu-location">index.md</code>',
        );
      },
    );
  });

  it("says nothing about links that work", async () => {
    await serveFixture(
      {
        "index.md":
          "# Home\n\n[Setup](/guide/setup#configure), [site](https://example.com), [mail](mailto:a@example.com), [picture](/img/a.png)\n",
        "guide/setup.md": "# Setup\n\n## Configure\n",
        "img/a.png": "not really a png",
      },
      ({ diagnostics }) => {
        expect(diagnostics).toEqual([]);
      },
    );
  });

  it("rejects a traversal attempt as a bad request", async () => {
    await serveFixture({ "index.md": page }, async ({ server }) => {
      const response = await fetch(`${server.url}%2e%2e%2fetc%2fpasswd`, {
        redirect: "manual",
      });

      expect(response.status).toBe(400);
    });
  });

  it("still serves every other page when one document is unrepresentable", async () => {
    await serveFixture(
      {
        "index.md": "# Fine\n",
        "broken.md": "---\ntitle: [unclosed\n---\n\n# Still served\n",
      },
      async ({ server, diagnostics }) => {
        // A stray colon in one file must not cost a reader the whole site.
        expect(await (await fetch(server.url)).text()).toContain(
          '<h1 id="fine">Fine',
        );
        expect(await (await fetch(`${server.url}broken`)).text()).toContain(
          '<h1 id="still-served">Still served',
        );
        expect(diagnostics.some((d) => d.severity === "warning")).toBe(true);
      },
    );
  });

  it("reports a route collision rather than picking a page at random", async () => {
    await serveFixture(
      { "guide.md": "# One\n", "guide/index.md": "# Two\n" },
      ({ diagnostics }) => {
        expect(diagnostics.some((d) => d.code === "routing/collision")).toBe(
          true,
        );
      },
    );
  });
});

describe("the server itself", () => {
  it("binds loopback by default", async () => {
    await serveFixture({ "index.md": page }, ({ server }) => {
      // A documentation server started in a coffee shop should not be
      // reachable by the coffee shop.
      expect(server.host).toBe("127.0.0.1");
      expect(server.url.startsWith("http://127.0.0.1:")).toBe(true);
    });
  });

  it("chooses a free port when asked for 0", async () => {
    await serveFixture({ "index.md": page }, ({ server }) => {
      expect(server.port).toBeGreaterThan(0);
    });
  });

  it("releases the port on close, so nothing is left holding it", async () => {
    await withTemporaryDirectory(async (root) => {
      await writeFiles(root, { "index.md": page });
      const first = await startDev({ root, port: 0 });
      const { port } = first.server;
      await first.server.close();

      // Rebinding the same port is the only honest proof that it was released.
      const second = await startDev({ root, port });
      expect(second.server.port).toBe(port);
      await second.server.close();
    });
  });

  it("reports a port already in use as a sentence", async () => {
    await withTemporaryDirectory(async (root) => {
      await writeFiles(root, { "index.md": page });
      const held = await startDev({ root, port: 0 });

      try {
        await expect(
          startDev({ root, port: held.server.port }),
        ).rejects.toThrow(/already in use/);
      } finally {
        await held.server.close();
      }
    });
  });
});
