import * as Schema from "effect/Schema";
import {
  IsoDateTime,
  NonNegativeInt,
  ProjectId,
  ThreadId,
  TrimmedNonEmptyString,
} from "./baseSchemas.ts";

/**
 * Team chats: teammates publish Claude Code conversations to a shared private git
 * repository, and anyone on the team can continue one. Continuing copies the
 * transcript under a new session id on this machine, so the author's transcript,
 * their thread and the shared copy are never written to.
 */
export const TeamChatsConfig = Schema.Struct({
  /** Clone URL of the private repository that holds the team's chats. */
  repositoryUrl: Schema.String,
  /** Shown as the author on chats you publish. */
  authorName: Schema.String,
});
export type TeamChatsConfig = typeof TeamChatsConfig.Type;

export const TeamChatEntry = Schema.Struct({
  /** The author's Claude Code session id. Also the folder name in the repository. */
  id: TrimmedNonEmptyString,
  title: Schema.String,
  author: Schema.String,
  publishedAt: IsoDateTime,
  /** Absolute project folder on the author's machine, for display only. */
  sourceCwd: Schema.String,
  messageCount: NonNegativeInt,
});
export type TeamChatEntry = typeof TeamChatEntry.Type;

export const TeamChatsGetConfigInput = Schema.Struct({});
export type TeamChatsGetConfigInput = typeof TeamChatsGetConfigInput.Type;

export const TeamChatsSetConfigInput = TeamChatsConfig;
export type TeamChatsSetConfigInput = typeof TeamChatsSetConfigInput.Type;

export const TeamChatsListInput = Schema.Struct({});
export type TeamChatsListInput = typeof TeamChatsListInput.Type;

export const TeamChatsListResult = Schema.Struct({
  entries: Schema.Array(TeamChatEntry),
  syncedAt: IsoDateTime,
});
export type TeamChatsListResult = typeof TeamChatsListResult.Type;

export const TeamChatsPublishInput = Schema.Struct({
  threadId: ThreadId,
  /** Optional title override; defaults to the thread's title. */
  title: Schema.optional(Schema.String),
  /** False (the default) only previews what would be uploaded; true uploads it. */
  confirm: Schema.optional(Schema.Boolean),
});
export type TeamChatsPublishInput = typeof TeamChatsPublishInput.Type;

export const TeamChatShareFindings = Schema.Struct({
  /** Likely credentials replaced with [REDACTED] before upload. */
  secretsRedacted: NonNegativeInt,
  /** Kept in the upload, counted so the author can decide. */
  emails: NonNegativeInt,
  phoneNumbers: NonNegativeInt,
});
export type TeamChatShareFindings = typeof TeamChatShareFindings.Type;

export const TeamChatsPublishResult = Schema.Struct({
  entry: TeamChatEntry,
  findings: TeamChatShareFindings,
  published: Schema.Boolean,
});
export type TeamChatsPublishResult = typeof TeamChatsPublishResult.Type;

export const TeamChatsContinueInput = Schema.Struct({
  entryId: TrimmedNonEmptyString,
  /**
   * The local project the continued chat belongs to. Left out, the project whose folder has the
   * same name as the author's is used, then the most recently created one.
   */
  projectId: Schema.optional(ProjectId),
});
export type TeamChatsContinueInput = typeof TeamChatsContinueInput.Type;

export const TeamChatsContinueResult = Schema.Struct({
  threadId: ThreadId,
});
export type TeamChatsContinueResult = typeof TeamChatsContinueResult.Type;

export class TeamChatsError extends Schema.TaggedError<TeamChatsError>()("TeamChatsError", {
  operation: Schema.Literals(["config", "sync", "publish", "continue"]),
  detail: Schema.String,
}) {
  override get message(): string {
    return this.detail;
  }
}
