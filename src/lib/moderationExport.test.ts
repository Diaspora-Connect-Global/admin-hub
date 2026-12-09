import { describe, it, expect } from "vitest";
import { buildModerationCsv, moderationExportFilename } from "./moderationExport";

const headers = {
  type: "Type", status: "Status", reason: "Reason", description: "Description",
  reportedBy: "Reported by", target: "Target", reportedAt: "Reported at",
};

describe("moderation export", () => {
  it("writes the translated headers and one line per report", () => {
    const csv = buildModerationCsv(
      [{ type: "Post", status: "Open", reason: "Spam", description: "a, b", reportedBy: "Ama", target: "Post", reportedAt: "x" }],
      headers,
    );
    const lines = csv.replace("﻿", "").split("\r\n");
    expect(lines[0]).toBe("Type,Status,Reason,Description,Reported by,Target,Reported at");
    expect(lines[1]).toBe('Post,Open,Spam,"a, b",Ama,Post,x');
  });

  it("neutralises formula-looking cells", () => {
    const csv = buildModerationCsv(
      [{ type: "Post", status: "Open", reason: "=HYPERLINK(1)", description: "@x", reportedBy: "+1", target: "-2", reportedAt: "x" }],
      headers,
    );
    expect(csv).toContain("'=HYPERLINK(1),'@x,'+1,'-2");
  });

  it("names the file by local date", () => {
    expect(moderationExportFilename(new Date(2026, 11, 9))).toBe("moderation-reports-2026-12-09.csv");
  });
});
