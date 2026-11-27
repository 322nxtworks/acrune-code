import {
  ClaudeSettings,
  ProviderInstanceId,
  ThreadId,
  TeamChatsError,
  type TeamChatEntry,
  type TeamChatsConfig,
  type TeamChatsContinueInput,
  type TeamChatsContinueResult,
  type TeamChatsListResult,
  type TeamChatsPublishInput,
  type TeamChatsPublishResult,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { expandHomePath } from "@t3tools/provider-core/server/pathExpansion";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as SecureRandom from "effect/crypto/SecureRandom";

import * as ServerConfig from "../config.ts";
import * as Orchestrator from "../orchestration-v2/Orchestrator.ts";
import * as ProcessRunner from "../processRunner.ts";
import * as AgentSessionImporter from "../project/AgentSessionImporter.ts";
import * as ProjectService from "../project/ProjectService.ts";
import * as ServerSettings from "../serverSettings.ts";
import {
  claudeProjectFolderName,
  continueTranscript,
  countTranscriptMessages,
  isTeamChatEntryId,
  redactTranscript,
  transcriptCwd,
} from "./transcript.ts";

/**
 * Team chats.
 *
 * Publishing copies one Claude Code transcript, chosen by its author, into a shared private
 * git repository. Continuing copies a published transcript onto this machine under a new
 * session id and imports it as a thread, so the teammate's own transcript, their thread and
 * the shared copy are only ever read. Git uses the machine's existing credentials (for
 * GitHub: `gh auth login` or an SSH key), so the server never holds a token.
 */

const CLAUDE_INSTANCE_ID = ProviderInstanceId.make("claudeAgent");
const CHATS_DIR = "chats";

const ConfigFile = Schema.fromJsonString(
  Schema.Struct({ repositoryUrl: Schema.String, authorName: Schema.String }),
);
const decodeConfig = Schema.decodeUnknownOption(ConfigFile);
const decodeClaudeSettings = Schema.decodeUnknownOption(ClaudeSettings);

const MetaFile = Schema.fromJsonString(
  Schema.Struct({
    id: Schema.String,
    title: Schema.String,
    author: Schema.String,
    publishedAt: Schema.String,
    sourceCwd: Schema.String,
    messageCount: Schema.Number,
  }),
);
const decodeMeta = Schema.decodeUnknownOption(MetaFile);
const encodeMeta = Schema.encodeEffect(MetaFile);
const encodeConfig = Schema.encodeEffect(ConfigFile);

const fail = (operation: TeamChatsError["operation"], detail: string) =>
  new TeamChatsError({ operation, detail });

const make = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const runner = yield* ProcessRunner.ProcessRunner;
  const orchestrator = yield* Orchestrator.OrchestratorV2;
  const projects = yield* ProjectService.ProjectService;
  const importer = yield* AgentSessionImporter.AgentSessionImporter;
  const serverSettings = yield* ServerSettings.ServerSettingsService;
  const homeDir = yield* HostProcess.HomeDirectory;
  const hostEnvironment = yield* HostProcess.Environment;
  const secureRandom = yield* SecureRandom.SecureRandom;
  // One git operation at a time against the local clone.
  const lock = yield* Semaphore.make(1);

  const configPath = path.join(config.stateDir, "team-chats.json");
  const repoDir = path.join(config.stateDir, "team-chats-repo");

  const readConfig: Effect.Effect<TeamChatsConfig> = fs.readFileString(configPath).pipe(
    Effect.map((text) => Option.getOrElse(decodeConfig(text), () => emptyConfig)),
    Effect.orElseSucceed(() => emptyConfig),
  );

  const git = (
    operation: TeamChatsError["operation"],
    args: ReadonlyArray<string>,
    cwd?: string,
  ) => {
    const verb =
      args.find((arg, index) => !arg.startsWith("-") && args[index - 1] !== "-c") ?? "git";
    return runner
      .run({
        command: "git",
        args,
        ...(cwd === undefined ? {} : { cwd }),
        timeout: "2 minutes",
        env: { ...hostEnvironment, GIT_TERMINAL_PROMPT: "0" },
      })
      .pipe(
        Effect.mapError((cause) => fail(operation, `git ${verb} could not run: ${String(cause)}`)),
        Effect.flatMap((result) =>
          result.code === 0
            ? Effect.succeed(result.stdout)
            : Effect.fail(
                fail(
                  operation,
                  `git ${verb} failed: ${(result.stderr || result.stdout).trim().slice(0, 400)}`,
                ),
              ),
        ),
      );
  };

  /** Clones on first use, then fast-forwards to the shared copy. */
  const sync = Effect.fn("TeamChats.sync")(function* (operation: TeamChatsError["operation"]) {
    const settings = yield* readConfig;
    if (settings.repositoryUrl.trim().length === 0) {
      return yield* fail(operation, "Add your team's repository in Settings > Team chats first.");
    }
    const cloned = yield* fs
      .exists(path.join(repoDir, ".git"))
      .pipe(Effect.orElseSucceed(() => false));
    if (!cloned) {
      yield* fs
        .makeDirectory(config.stateDir, { recursive: true })
        .pipe(Effect.mapError((cause) => fail(operation, String(cause))));
      yield* git(operation, ["clone", "--quiet", settings.repositoryUrl.trim(), repoDir]);
      return settings;
    }
    yield* git(operation, ["fetch", "--quiet", "origin"], repoDir);
    // The clone is ours alone; nothing local is kept that is not on the remote.
    const upstream = yield* git(
      operation,
      ["rev-parse", "--abbrev-ref", "origin/HEAD"],
      repoDir,
    ).pipe(
      Effect.map((out) => out.trim()),
      Effect.orElseSucceed(() => ""),
    );
    if (upstream.length > 0)
      yield* git(operation, ["reset", "--quiet", "--hard", upstream], repoDir);
    return settings;
  });

  const claudeHome = Effect.gen(function* () {
    const settings = yield* serverSettings.getSettings.pipe(Effect.option);
    const instance = Option.flatMapNullishOr(
      settings,
      (value) => value.providerInstances?.[CLAUDE_INSTANCE_ID],
    );
    const configured = Option.match(
      Option.flatMap(instance, (value) => decodeClaudeSettings(value.config ?? {})),
      {
        onNone: () => "",
        onSome: (value) => value.homePath.trim(),
      },
    );
    if (configured.length > 0) return path.resolve(expandHomePath(configured, homeDir));
    const fromEnvironment = hostEnvironment["CLAUDE_CONFIG_DIR"]?.trim() ?? "";
    if (fromEnvironment.length > 0) return path.resolve(expandHomePath(fromEnvironment, homeDir));
    return path.join(homeDir, ".claude");
  });

  const findTranscript = Effect.fn("TeamChats.findTranscript")(function* (sessionId: string) {
    const projectsDir = path.join(yield* claudeHome, "projects");
    const folders = yield* fs.readDirectory(projectsDir).pipe(Effect.orElseSucceed(() => []));
    for (const folder of folders) {
      const candidate = path.join(projectsDir, folder, `${sessionId}.jsonl`);
      if (yield* fs.exists(candidate).pipe(Effect.orElseSucceed(() => false)))
        return Option.some(candidate);
    }
    return Option.none<string>();
  });

  const getConfig = readConfig;

  const setConfig = Effect.fn("TeamChats.setConfig")(function* (input: TeamChatsConfig) {
    const next = { repositoryUrl: input.repositoryUrl.trim(), authorName: input.authorName.trim() };
    const previous = yield* readConfig;
    yield* fs
      .makeDirectory(config.stateDir, { recursive: true })
      .pipe(Effect.mapError((cause) => fail("config", String(cause))));
    yield* fs
      .writeFileString(
        configPath,
        `${yield* encodeConfig(next).pipe(Effect.mapError((cause) => fail("config", String(cause))))}\n`,
      )
      .pipe(Effect.mapError((cause) => fail("config", String(cause))));
    // A different repository starts from a fresh clone.
    if (previous.repositoryUrl !== next.repositoryUrl) {
      yield* fs.remove(repoDir, { recursive: true }).pipe(Effect.ignore);
    }
    return next;
  });

  const readEntries = Effect.gen(function* () {
    const root = path.join(repoDir, CHATS_DIR);
    const ids = yield* fs.readDirectory(root).pipe(Effect.orElseSucceed(() => []));
    const entries: Array<TeamChatEntry> = [];
    for (const id of ids) {
      if (!isTeamChatEntryId(id)) continue;
      const meta = yield* fs.readFileString(path.join(root, id, "meta.json")).pipe(Effect.option);
      const decoded = Option.flatMap(meta, decodeMeta);
      if (Option.isNone(decoded)) continue;
      entries.push({
        ...decoded.value,
        id,
        messageCount: Math.max(0, Math.trunc(decoded.value.messageCount)),
      });
    }
    return entries.toSorted((left, right) => right.publishedAt.localeCompare(left.publishedAt));
  });

  const list: Effect.Effect<TeamChatsListResult, TeamChatsError> = lock.withPermits(1)(
    Effect.gen(function* () {
      yield* sync("sync");
      return {
        entries: yield* readEntries,
        syncedAt: DateTime.formatIso(yield* DateTime.now),
      };
    }),
  );

  const publish = (input: TeamChatsPublishInput) =>
    lock.withPermits(1)(
      Effect.gen(function* () {
        const settings = yield* sync("publish");
        if (settings.authorName.length === 0) {
          return yield* fail(
            "publish",
            "Add your name in Settings > Team chats so teammates know whose chat it is.",
          );
        }
        const records = yield* orchestrator
          .getThreadRecords(input.threadId, ["providerThreads"])
          .pipe(Effect.mapError(() => fail("publish", "That thread no longer exists.")));
        const sessionId = records.providerThreads
          .filter((thread) => thread.driver === "claudeAgent")
          .toSorted((left, right) => (right.lastRunOrdinal ?? 0) - (left.lastRunOrdinal ?? 0))
          .map((thread) => thread.nativeThreadRef?.nativeId ?? null)
          .find((id): id is string => id !== null && isTeamChatEntryId(id));
        if (sessionId === undefined) {
          return yield* fail(
            "publish",
            "Only Claude Code threads can be shared. This thread has no Claude session yet.",
          );
        }
        const transcriptPath = yield* findTranscript(sessionId);
        if (Option.isNone(transcriptPath)) {
          return yield* fail(
            "publish",
            "Claude Code's transcript for this thread was not found on this machine.",
          );
        }
        const original = yield* fs
          .readFileString(transcriptPath.value)
          .pipe(Effect.mapError((cause) => fail("publish", String(cause))));
        // Credentials never leave this machine; everything else is shown to the author first.
        const { contents, findings } = redactTranscript(original);
        const entry: TeamChatEntry = {
          id: sessionId,
          title: input.title?.trim() || records.thread.title,
          author: settings.authorName,
          publishedAt: DateTime.formatIso(yield* DateTime.now),
          sourceCwd: transcriptCwd(contents),
          messageCount: countTranscriptMessages(contents),
        };
        if (input.confirm !== true) {
          return { entry, findings, published: false } satisfies TeamChatsPublishResult;
        }
        const folder = path.join(repoDir, CHATS_DIR, sessionId);
        yield* fs
          .makeDirectory(folder, { recursive: true })
          .pipe(Effect.mapError((cause) => fail("publish", String(cause))));
        yield* fs
          .writeFileString(path.join(folder, "transcript.jsonl"), contents)
          .pipe(Effect.mapError((cause) => fail("publish", String(cause))));
        yield* fs
          .writeFileString(
            path.join(folder, "meta.json"),
            `${yield* encodeMeta(entry).pipe(Effect.mapError((cause) => fail("publish", String(cause))))}\n`,
          )
          .pipe(Effect.mapError((cause) => fail("publish", String(cause))));
        yield* git("publish", ["add", "--", path.join(CHATS_DIR, sessionId)], repoDir);
        const staged = yield* git("publish", ["diff", "--cached", "--name-only"], repoDir);
        if (staged.trim().length === 0) {
          return { entry, findings, published: true } satisfies TeamChatsPublishResult;
        }
        // Commit as the author named in Team chats, with this machine's Git email when it has one.
        const email = yield* git("publish", ["config", "--get", "user.email"], repoDir).pipe(
          Effect.map((out) => out.trim()),
          Effect.orElseSucceed(() => ""),
        );
        yield* git(
          "publish",
          [
            "-c",
            `user.name=${entry.author}`,
            "-c",
            `user.email=${email.length > 0 ? email : "team-chats@acrune.local"}`,
            "commit",
            "--quiet",
            "-m",
            `Share "${entry.title}" from ${entry.author}`,
          ],
          repoDir,
        );
        yield* git("publish", ["push", "--quiet", "origin", "HEAD"], repoDir).pipe(
          // Someone else pushed first: replay this one commit on top and try once more.
          Effect.catch(() =>
            git("publish", ["pull", "--quiet", "--rebase", "origin"], repoDir).pipe(
              Effect.andThen(git("publish", ["push", "--quiet", "origin", "HEAD"], repoDir)),
            ),
          ),
        );
        return { entry, findings, published: true } satisfies TeamChatsPublishResult;
      }),
    );

  /** The project whose folder name matches the author's, else the newest one. */
  const pickProject = Effect.fn("TeamChats.pickProject")(function* (sourceCwd: string) {
    const shells = yield* projects
      .listShells()
      .pipe(Effect.mapError(() => fail("continue", "Could not read your projects.")));
    if (shells.length === 0) {
      return yield* fail("continue", "Add a project first, then continue the chat into it.");
    }
    const wanted = path.basename(sourceCwd).toLowerCase();
    const match = shells.find(
      (shell) => path.basename(shell.workspaceRoot).toLowerCase() === wanted,
    );
    return (match ?? shells[shells.length - 1]!).id;
  });

  const continueChat = Effect.fn("TeamChats.continue")(function* (input: TeamChatsContinueInput) {
    if (!isTeamChatEntryId(input.entryId))
      return yield* fail("continue", "That team chat id is not valid.");
    const { contents, meta } = yield* lock.withPermits(1)(
      Effect.gen(function* () {
        yield* sync("continue");
        const folder = path.join(repoDir, CHATS_DIR, input.entryId);
        const transcript = yield* fs
          .readFileString(path.join(folder, "transcript.jsonl"))
          .pipe(
            Effect.mapError(() =>
              fail("continue", "That chat is no longer in the team repository."),
            ),
          );
        const metaText = yield* fs
          .readFileString(path.join(folder, "meta.json"))
          .pipe(Effect.option);
        return { contents: transcript, meta: Option.flatMap(metaText, decodeMeta) };
      }),
    );
    const projectId =
      input.projectId ??
      (yield* pickProject(
        Option.match(meta, { onNone: () => "", onSome: (value) => value.sourceCwd }),
      ));
    const project = yield* projects.getById(projectId).pipe(
      Effect.mapError(() => fail("continue", "Could not read the project.")),
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.fail(fail("continue", "That project no longer exists.")),
          onSome: Effect.succeed,
        }),
      ),
    );
    const newSessionId = yield* secureRandom.uuidV4();
    const title = Option.match(meta, {
      onNone: () => "Team chat",
      onSome: (value) => `${value.author}: ${value.title}`,
    });
    const copy = continueTranscript({
      contents,
      newSessionId,
      workspaceRoot: project.workspaceRoot,
      title,
    });
    const folder = path.join(
      yield* claudeHome,
      "projects",
      claudeProjectFolderName(project.workspaceRoot),
    );
    yield* fs
      .makeDirectory(folder, { recursive: true })
      .pipe(Effect.mapError((cause) => fail("continue", String(cause))));
    yield* fs
      .writeFileString(path.join(folder, `${newSessionId}.jsonl`), copy.contents)
      .pipe(Effect.mapError((cause) => fail("continue", String(cause))));
    const result = yield* importer
      .importRecentAgentThreads(
        { projectId: project.id },
        { onlyProviderSessionIds: new Set([newSessionId]) },
      )
      .pipe(Effect.mapError((cause) => fail("continue", cause.message)));
    if (result.importedCount === 0) {
      return yield* fail(
        "continue",
        "The chat was copied but could not be opened as a thread. It may be too long to import.",
      );
    }
    return {
      threadId: ThreadId.make(`import:${CLAUDE_INSTANCE_ID}:${newSessionId}`),
    } satisfies TeamChatsContinueResult;
  });

  return { getConfig, setConfig, list, publish, continue: continueChat };
});

const emptyConfig: TeamChatsConfig = { repositoryUrl: "", authorName: "" };

export class TeamChats extends Context.Service<TeamChats, Effect.Success<typeof make>>()(
  "t3/teamChats/TeamChats",
) {}

export const layer = Layer.effect(TeamChats, make);
