const test = require("node:test");
const assert = require("node:assert/strict");
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const {
  StdioClientTransport,
} = require("@modelcontextprotocol/sdk/client/stdio.js");
const { dbOpen } = require("../desktop/store.cjs");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
test(
  "MCP clients share job state but must opt in to access documents",
  { timeout: 20000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scout-mcp-"));
    const s = dbOpen(dir, false);
    s.write("initialized", true);
    s.write("masters", { resume: "Private test details", letter: "Dear team" });
    const b = s.add("https://example.com/jobs");
    const id = "123456789012345678901234";
    s.ingest(b, [
      {
        id,
        title: "IT engineer",
        location: "London",
        company: "Example",
        description: "Go and Python. No experience required.",
      },
    ]);
    s.ingest(b, [
      {
        id: "b".repeat(24),
        title: "Senior Python Developer",
        company: "Example",
        location: "Lund",
        description: "5 years of experience",
      },
      {
        id: "c".repeat(24),
        title: "Python Developer",
        company: "Example",
        location: "Lund",
        description: "Our team has diverse experience.",
      },
    ]);
    t.after(() => s.db.close());
    s.ingest(b, [
      {
        id: "d".repeat(24),
        title: "Software Developer",
        company: "Example",
        location: "Umeå",
        description: "This could be your first job after graduation.",
      },
    ]);
    const reviewClient = new Client({ name: "review-test", version: "1.0" });
    try {
      await reviewClient.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [
            process.env.SCOUT_TEST_BRIDGE ||
              path.resolve(__dirname, "../desktop/mcp.cjs"),
          ],
          env: {
            ...process.env,
            SCOUT_HOME: dir,
            SCOUT_REVIEW_ONLY: "1",
            SCOUT_SHARE_DOCUMENTS: "1",
          },
        }),
      );
      assert.deepEqual(
        (await reviewClient.listTools()).tools.map((x) => x.name).sort(),
        ["get_experience_batch", "submit_experience_reviews"],
      );
      const read = async () =>
        JSON.parse(
          (
            await reviewClient.callTool({
              name: "get_experience_batch",
              arguments: {},
            })
          ).content[0].text,
        );
      const batch = await read();
      assert.equal(batch.pending, 2);
      const entry = batch.jobs.find((j) => j.title === "Software Developer");
      const saved = await reviewClient.callTool({
        name: "submit_experience_reviews",
        arguments: {
          results: [
            {
              key: entry.key,
              kind: "entry",
              years: 0,
              evidence: entry.description,
            },
          ],
        },
      });
      assert.deepEqual(JSON.parse(saved.content[0].text), {
        saved: 1,
        matching: 1,
        skipped: [],
      });
      assert.equal((await read()).pending, 1);
      assert.ok(s.list().some((j) => j.experience.reviewed && j.matched));
      s.update("d".repeat(24), { hidden: true });
    } finally {
      await reviewClient.close();
    }
    for (const shared of [false, true]) {
      const packaged = process.env.SCOUT_TEST_BRIDGE;
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [packaged || path.resolve(__dirname, "../desktop/mcp.cjs")],
        env: {
          ...process.env,
          SCOUT_HOME: dir,
          SCOUT_SHARE_DOCUMENTS: shared ? "1" : "0",
        },
      });
      const cli = new Client({ name: "scout-test", version: "1.0" });
      try {
        await cli.connect(transport);
        const tools = (await cli.listTools()).tools.map((t) => t.name);
        assert.equal(tools.includes("get_master_documents"), shared);
        const call = async (name, args = {}) => {
          const r = await cli.callTool({ name, arguments: args });
          assert.ok(!r.isError, r.content[0].text);
          return JSON.parse(r.content[0].text);
        };
        assert.equal((await call("search_jobs", { query: "python" })).total, 1);
        assert.equal(
          (await call("search_jobs", { view: "unknown" })).jobs[0].experience
            .kind,
          "unknown",
        );
        await call("track_job", { id, saved: true, stage: "Preparing" });
        assert.equal((await call("search_jobs", { view: "saved" })).total, 1);
        assert.equal((await call("search_jobs", { view: "feed" })).total, 1);
        for (const stage of [
          "Applied",
          "Interview",
          "Offer",
          "Rejected",
          "Withdrawn",
        ]) {
          await call("track_job", { id, stage });
          assert.equal(s.job(id).stage, stage);
          for (const view of ["feed", "saved", "all"])
            assert.ok(
              !(await call("search_jobs", { view })).jobs.some(
                (j) => j.id === id,
              ),
            );
          assert.equal(
            (await call("search_jobs", { view: "applications" })).jobs[0].stage,
            stage,
          );
        }
        await call("track_job", { id, stage: "Not applied" });
        assert.equal(
          (await call("search_jobs", { view: "applications" })).total,
          0,
        );
        assert.equal(
          (await call("search_jobs", { view: "saved" })).jobs[0].id,
          id,
        );
        await call("save_drafts", { id, resume: "one", letter: "two" });
        assert.equal(!!(await call("get_job", { id })).drafts, shared);
        if (shared)
          assert.match(
            await call("tailoring_context", { id }),
            /Private test details/,
          );
      } finally {
        await cli.close();
      }
    }
  },
);
