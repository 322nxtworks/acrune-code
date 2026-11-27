/**
 * Pure helpers for Team chats. A Claude Code transcript is JSON Lines; every record
 * carries the session id and most carry the working directory. Continuing a teammate's
 * chat writes a rewritten copy (new session id, local project folder) and never the
 * original, so nothing here takes a path to write to.
 */

/** Claude Code names a project's transcript folder after its path with every non-alphanumeric replaced by "-". */
export function claudeProjectFolderName(workspaceRoot: string): string {
  return workspaceRoot.replace(/[^a-zA-Z0-9]/g, "-");
}

export interface ContinuedTranscript {
  readonly contents: string;
  readonly messageCount: number;
}

/**
 * Rewrites a transcript for this machine: every `sessionId` becomes `newSessionId` and every
 * `cwd` becomes `workspaceRoot`. Appends a custom title record so the thread is named after its
 * author. Lines that are not JSON objects pass through untouched.
 */
export function continueTranscript(input: {
  readonly contents: string;
  readonly newSessionId: string;
  readonly workspaceRoot: string;
  readonly title: string;
}): ContinuedTranscript {
  const out: Array<string> = [];
  let messageCount = 0;
  for (const line of input.contents.split("\n")) {
    if (line.trim().length === 0) continue;
    let record: unknown;
    try {
      record = JSON.parse(line);
    } catch {
      out.push(line);
      continue;
    }
    if (record === null || typeof record !== "object" || Array.isArray(record)) {
      out.push(line);
      continue;
    }
    const next: Record<string, unknown> = { ...(record as Record<string, unknown>) };
    if ("sessionId" in next) next["sessionId"] = input.newSessionId;
    if (typeof next["cwd"] === "string") next["cwd"] = input.workspaceRoot;
    if (next["type"] === "user" || next["type"] === "assistant") messageCount += 1;
    out.push(JSON.stringify(next));
  }
  out.push(
    JSON.stringify({
      type: "custom-title",
      customTitle: input.title,
      sessionId: input.newSessionId,
    }),
  );
  return { contents: `${out.join("\n")}\n`, messageCount };
}

/** Counts user and assistant records, which is what a reader thinks of as messages. */
export function countTranscriptMessages(contents: string): number {
  let count = 0;
  for (const line of contents.split("\n")) {
    if (!line.includes('"type"')) continue;
    try {
      const record = JSON.parse(line) as { type?: unknown };
      if (record.type === "user" || record.type === "assistant") count += 1;
    } catch {
      // A torn trailing line is normal while Claude Code is writing.
    }
  }
  return count;
}

/** The first `cwd` in a transcript, which is where the author ran it. */
export function transcriptCwd(contents: string): string {
  for (const line of contents.split("\n")) {
    if (!line.includes('"cwd"')) continue;
    try {
      const record = JSON.parse(line) as { cwd?: unknown };
      if (typeof record.cwd === "string" && record.cwd.length > 0) return record.cwd;
    } catch {
      // Ignore unreadable lines.
    }
  }
  return "";
}

const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Entry ids name folders in the shared repository, so only Claude session UUIDs are accepted. */
export function isTeamChatEntryId(value: string): boolean {
  return SESSION_ID.test(value);
}

/** What a share would upload, so the author can confirm it first. */
export interface ShareFindings {
  /** Likely credentials found and replaced with [REDACTED]. */
  readonly secretsRedacted: number;
  /** Email addresses and phone numbers are kept (they are often the point of a chat) but counted. */
  readonly emails: number;
  readonly phoneNumbers: number;
}

// Credential shapes from common secret scanners. Each match is replaced, never uploaded.
const SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\b(?:sk|rk|pk)-(?:live|test|proj|ant|ant-api\d\d)?[-_]?[A-Za-z0-9_-]{20,}\b/g,
  /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{35}\b/g,
  /\b(?:crk|ntn|secret|token)_(?:live|test)?_?[A-Za-z0-9]{12,}_[A-Za-z0-9]{20,}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
  // A keyword assigned with ":" or "=" (quotes, escaped quotes and spaces allowed around it), or "Bearer <value>".
  /((?:api[_-]?key|secret|password|passwd|token|authorization)["'\\]*\s*[:=]\s*["'\\]*(?:bearer\s+)?)([A-Za-z0-9_\-./+=]{16,})/gi,
  /(\bbearer\s+)([A-Za-z0-9_\-./+=]{20,})/gi,
];
const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE = /(?<![\w.])\+\d[\d\s().-]{7,}\d(?![\w.])/g;

/** Replaces likely credentials with [REDACTED] and counts personal details. */
export function redactTranscript(contents: string): { contents: string; findings: ShareFindings } {
  let secretsRedacted = 0;
  let redacted = contents;
  for (const pattern of SECRET_PATTERNS) {
    redacted = redacted.replace(pattern, (match, prefix?: unknown) => {
      secretsRedacted += 1;
      return typeof prefix === "string" && match.startsWith(prefix) && prefix !== match
        ? `${prefix}[REDACTED]`
        : "[REDACTED]";
    });
  }
  return {
    contents: redacted,
    findings: {
      secretsRedacted,
      emails: new Set(redacted.match(EMAIL) ?? []).size,
      phoneNumbers: new Set(redacted.match(PHONE) ?? []).size,
    },
  };
}
