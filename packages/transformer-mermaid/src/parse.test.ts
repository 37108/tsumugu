import { describe, expect, it } from "vite-plus/test";

import { parseDiagram, type Flowchart, type SequenceDiagram } from "./parse.js";

/**
 * What the subset is, stated as tests.
 *
 * These are below the observable line on purpose: what a reader sees is a
 * figure, tested where the page is built. What is tested here is the boundary of
 * the subset — which constructs are read, and that everything else is refused
 * with a position an author can act on, because that boundary is the whole of
 * ADR 9's negative half.
 */

function flowchart(source: string): Flowchart {
  const result = parseDiagram(source);
  if (!result.ok) {
    throw new Error(`expected a diagram, got: ${result.reason}`);
  }
  if (result.diagram.kind !== "flowchart") {
    throw new Error(`expected a flowchart, got a ${result.diagram.kind}`);
  }
  return result.diagram;
}

describe("a flowchart", () => {
  it("reads a direction, and defaults to top down", () => {
    expect(flowchart("graph LR\n  A --> B\n").direction).toBe("LR");
    expect(flowchart("flowchart BT\n  A --> B\n").direction).toBe("BT");
    expect(flowchart("graph\n  A --> B\n").direction).toBe("TD");
  });

  it("takes a node's label from its declaration, wherever it appears", () => {
    const diagram = flowchart("graph LR\n  A[Scanner] --> B\n  B[Renderer]\n");

    expect(diagram.nodes).toEqual([
      { id: "A", label: "Scanner", shape: "rectangle" },
      { id: "B", label: "Renderer", shape: "rectangle" },
    ]);
  });

  it("labels a node with its own identifier when nothing named it", () => {
    expect(flowchart("graph LR\n  A --> B\n").nodes[0]?.label).toBe("A");
  });

  it("reads every shape in the subset", () => {
    const diagram = flowchart(
      "graph TD\n  A[Rect] --> B(Round)\n  B --> C{Choice}\n  C --> D((Circle))\n",
    );

    expect(diagram.nodes.map((node) => node.shape)).toEqual([
      "rectangle",
      "rounded",
      "diamond",
      "circle",
    ]);
  });

  it("reads every edge in the subset, with and without arrowheads", () => {
    const diagram = flowchart(
      "graph TD\n  A --> B\n  B --- C\n  C -.-> D\n  D ==> E\n",
    );

    expect(
      diagram.edges.map((edge) => `${edge.stroke}${edge.arrow ? "!" : ""}`),
    ).toEqual(["solid!", "solid", "dashed!", "thick!"]);
  });

  it("reads a chain as one statement", () => {
    const diagram = flowchart("graph LR\n  A --> B --> C\n");

    expect(diagram.edges).toEqual([
      { from: "A", to: "B", stroke: "solid", arrow: true },
      { from: "B", to: "C", stroke: "solid", arrow: true },
    ]);
  });

  it("reads an edge label", () => {
    const diagram = flowchart("graph TD\n  A -->|yes| B\n  A -->|no| C\n");

    expect(diagram.edges.map((edge) => edge.label)).toEqual(["yes", "no"]);
  });

  it("reads several statements separated by semicolons", () => {
    expect(flowchart("graph LR\n  A --> B; B --> C;\n").edges.length).toBe(2);
  });

  it("ignores comments and blank lines", () => {
    const diagram = flowchart("graph LR\n\n  %% a note\n  A --> B\n\n");

    expect(diagram.edges.length).toBe(1);
  });

  it("takes the author's accessible name and description", () => {
    const diagram = flowchart(
      "graph LR\n  accTitle: Pipeline stages\n  accDescr: Scanner feeds the renderer.\n  A --> B\n",
    );

    expect(diagram.accessibleTitle).toBe("Pipeline stages");
    expect(diagram.accessibleDescription).toBe("Scanner feeds the renderer.");
  });

  it("keeps a quoted label's spaces and punctuation", () => {
    expect(
      flowchart('graph LR\n  A["Read, then write"] --> B\n').nodes[0]?.label,
    ).toBe("Read, then write");
  });
});

describe("what it refuses", () => {
  it("names the diagram kind it will not draw, with a line", () => {
    const result = parseDiagram("stateDiagram-v2\n  [*] --> Idle\n");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.reason).toContain("a state diagram");
    expect(result.position.line).toBe(1);
  });

  it("refuses a kind it has never heard of rather than guessing", () => {
    const result = parseDiagram("interpretiveDance\n  A --> B\n");

    expect(result.ok).toBe(false);
  });

  it("refuses a direction outside the subset and says which are supported", () => {
    const result = parseDiagram("graph SIDEWAYS\n  A --> B\n");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.reason).toContain("TD");
  });

  it("refuses an unterminated edge label, at the line it is on", () => {
    const result = parseDiagram("graph LR\n  A --> B\n  B -->|oops C\n");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.position.line).toBe(3);
  });

  it("refuses an empty diagram", () => {
    expect(parseDiagram("\n\n").ok).toBe(false);
  });
});

describe("a sequence diagram", () => {
  function sequence(source: string): SequenceDiagram {
    const result = parseDiagram(source);
    if (!result.ok || result.diagram.kind !== "sequence") {
      throw new Error(
        `expected a sequence diagram, got: ${result.ok ? result.diagram.kind : result.reason}`,
      );
    }
    return result.diagram;
  }

  it("keeps declared participants in declaration order", () => {
    const diagram = sequence(
      "sequenceDiagram\n  participant B as Bob\n  participant A as Alice\n  A->>B: Hello\n",
    );

    expect(
      diagram.participants.map((participant) => participant.label),
    ).toEqual(["Bob", "Alice"]);
  });

  it("takes an undeclared participant from its first message", () => {
    const diagram = sequence(
      "sequenceDiagram\n  Reader->>Server: GET /guide\n",
    );

    expect(diagram.participants.map((participant) => participant.id)).toEqual([
      "Reader",
      "Server",
    ]);
  });

  it("remembers that a participant was written as an actor", () => {
    const diagram = sequence(
      "sequenceDiagram\n  actor R as Reader\n  participant S as Server\n  R->>S: GET\n",
    );

    expect(diagram.participants[0]?.isActor).toBe(true);
    expect(diagram.participants[1]?.isActor).toBe(false);
  });

  it("reads solid and dashed messages, with and without arrowheads", () => {
    const diagram = sequence(
      "sequenceDiagram\n  A->>B: one\n  B-->>A: two\n  A->B: three\n  B-->A: four\n",
    );

    expect(
      diagram.steps.map((step) =>
        step.kind === "message" ? `${step.stroke}${step.arrow ? "!" : ""}` : "",
      ),
    ).toEqual(["solid!", "dashed!", "solid", "dashed"]);
  });

  it("reads a note over one participant and over two", () => {
    const diagram = sequence(
      "sequenceDiagram\n  A->>B: hi\n  Note over A: thinking\n  Note over A,B: agreed\n",
    );

    const notes = diagram.steps.filter((step) => step.kind === "note");
    expect(notes[0]).toMatchObject({ over: ["A"], text: "thinking" });
    expect(notes[1]).toMatchObject({ over: ["A", "B"], text: "agreed" });
  });

  it("takes the author's accessible name and description", () => {
    const diagram = sequence(
      "sequenceDiagram\n  accTitle: A request\n  accDescr: The reader asks for a page.\n  A->>B: GET\n",
    );

    expect(diagram.accessibleTitle).toBe("A request");
    expect(diagram.accessibleDescription).toBe("The reader asks for a page.");
  });

  it("refuses a block construct by name, at its line", () => {
    const result = parseDiagram(
      "sequenceDiagram\n  A->>B: hi\n  loop every minute\n    B->>A: tick\n  end\n",
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.reason).toContain("a loop block");
    expect(result.position.line).toBe(3);
  });

  it("refuses a message with no text", () => {
    expect(parseDiagram("sequenceDiagram\n  A->>B\n").ok).toBe(false);
  });
});

describe("a diagram written to be slow", () => {
  /**
   * Documentation is content, and content is not trusted (ADR 7), so a
   * diagram somebody else wrote must not be able to stop a build. These inputs
   * are the shapes a backtracking parser degrades on: a keyword, then padding
   * that never reaches the character the parser is looking for.
   *
   * The budget is loose on purpose. What is being caught is quadratic time,
   * which turns milliseconds into minutes at this size; a slow machine moving
   * 30ms to 300ms is not what this test is about.
   */
  const budgetMs = 2000;
  // Trailing whitespace is trimmed off every line, so the padding has to be
  // followed by something for the parser to still see it.
  const padded = (prefix: string): string => `${prefix}${" ".repeat(120_000)}x`;

  it.each([
    [
      "an accessible title that never reaches its colon",
      `graph LR\n  ${padded("accTitle")}`,
    ],
    [
      "a participant that is never named",
      `sequenceDiagram\n  ${padded("actor A")}`,
    ],
    [
      "a note that never reaches its colon",
      `sequenceDiagram\n  ${padded("Note over A")}`,
    ],
    ["a header that is only separators", padded("-".repeat(60_000))],
    ["a message that never ends", `sequenceDiagram\n  ${padded("A->>B")}`],
  ])("reads %s without hanging", (_name, source) => {
    const started = performance.now();
    parseDiagram(source);
    expect(performance.now() - started).toBeLessThan(budgetMs);
  });
});
