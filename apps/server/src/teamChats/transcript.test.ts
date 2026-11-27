import { describe, expect, it } from "@effect/vitest";

import {
  claudeProjectFolderName,
  continueTranscript,
  countTranscriptMessages,
  isTeamChatEntryId,
  redactTranscript,
  transcriptCwd,
} from "./transcript.ts";

const ORIGINAL = [
  JSON.stringify({
    type: "user",
    sessionId: "aaa",
    cwd: "/Users/ali/app",
    message: { content: "hi" },
  }),
  JSON.stringify({
    type: "assistant",
    sessionId: "aaa",
    cwd: "/Users/ali/app",
    message: { content: "hello" },
  }),
  JSON.stringify({ type: "summary", summary: "greeting" }),
  "",
].join("\n");

describe("continueTranscript", () => {
  it("moves the copy to a new session and local folder without changing the input", () => {
    const before = ORIGINAL;
    const result = continueTranscript({
      contents: ORIGINAL,
      newSessionId: "bbb",
      workspaceRoot: "/Users/matt/app",
      title: "Ali: greeting",
    });
    expect(ORIGINAL).toBe(before);
    const records = result.contents
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(records[0]).toMatchObject({ sessionId: "bbb", cwd: "/Users/matt/app" });
    expect(records[1]).toMatchObject({ sessionId: "bbb", cwd: "/Users/matt/app" });
    expect(records[2]).toEqual({ type: "summary", summary: "greeting" });
    expect(records.at(-1)).toEqual({
      type: "custom-title",
      customTitle: "Ali: greeting",
      sessionId: "bbb",
    });
    expect(result.messageCount).toBe(2);
  });

  it("keeps unreadable lines as they are", () => {
    const result = continueTranscript({
      contents: "{not json\n",
      newSessionId: "bbb",
      workspaceRoot: "/x",
      title: "t",
    });
    expect(result.contents.split("\n")[0]).toBe("{not json");
  });
});

describe("transcript helpers", () => {
  it("names the Claude project folder like Claude Code does", () => {
    expect(claudeProjectFolderName("/Users/nxtworks/Desktop")).toBe("-Users-nxtworks-Desktop");
  });

  it("counts messages and finds the author's folder", () => {
    expect(countTranscriptMessages(ORIGINAL)).toBe(2);
    expect(transcriptCwd(ORIGINAL)).toBe("/Users/ali/app");
  });

  it("accepts only session UUIDs as entry ids", () => {
    expect(isTeamChatEntryId("06d06cea-1198-49f9-95fa-5195c9f7c7fc")).toBe(true);
    expect(isTeamChatEntryId("../../etc")).toBe(false);
  });
});

describe("redactTranscript", () => {
  it("removes credentials and counts personal details without changing them", () => {
    const input = [
      '{"text":"key crk_live_abcdefghijkl_abcdefghijklmnopqrstuvwxyz0123456789ab"}',
      '{"text":"token ghp_abcdefghijklmnopqrstuvwxyz0123456789"}',
      '{"text":"api_key=\\"Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2\\""}',
      '{"text":"mail matt@example.com or +1 (305) 510-5340"}',
    ].join("\n");
    const result = redactTranscript(input);
    expect(result.contents).not.toContain("crk_live_");
    expect(result.contents).not.toContain("ghp_");
    expect(result.contents).not.toContain("Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2");
    expect(result.contents).toContain("matt@example.com");
    expect(result.findings).toEqual({ secretsRedacted: 3, emails: 1, phoneNumbers: 1 });
  });
});

describe("redactTranscript false positives", () => {
  it("leaves prose and escaped newlines after the word secret alone", () => {
    const input = '{"text":"keep it secret\\nmcp__t3-code__send_to_user and the password policy"}';
    expect(redactTranscript(input).findings.secretsRedacted).toBe(0);
  });
});
