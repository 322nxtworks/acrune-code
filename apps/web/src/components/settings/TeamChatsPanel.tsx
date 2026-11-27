import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentId,
  ProjectId,
  TeamChatEntry,
  TeamChatsPublishResult,
  ThreadId,
} from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react";
import { MessagesSquareIcon, RefreshCwIcon, Share2Icon } from "lucide-react";
import { useContext, useState } from "react";

import { m as resolveMessage } from "~/i18n/messages";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { useProjects, useThreadShells } from "../../state/entities";
import {
  teamChatsConfig,
  teamChatsContinue,
  teamChatsList,
  teamChatsPublish,
  teamChatsSetConfig,
} from "../../state/teamChats";
import { useAtomCommand } from "../../state/use-atom-command";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { toastManager } from "../ui/toast";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";

const EMPTY_INPUT = {} as const;

/**
 * Settings > Team chats. Teammates publish chosen Claude Code chats to a private git
 * repository; anyone can continue one as their own copy. The author's chat is never changed.
 */
export function TeamChatsPanel() {
  const environmentId = usePrimaryEnvironmentId();
  return (
    <SettingsPageContainer>
      {environmentId === null ? null : <TeamChatsContent environmentId={environmentId} />}
    </SettingsPageContainer>
  );
}

function useFailureToast() {
  const gt = useGT();
  return (result: AtomCommandResult<unknown, unknown>, title: string): boolean => {
    if (result._tag !== "Failure") return false;
    if (isAtomCommandInterrupted(result)) return true;
    const error = squashAtomCommandFailure(result);
    toastManager.add({
      type: "error",
      title,
      description:
        error instanceof Error
          ? (thrownErrorMessage(error, resolveMessage) ?? error.message)
          : gt("An error occurred."),
    });
    return true;
  };
}

function TeamChatsContent({ environmentId }: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const registry = useContext(RegistryContext);
  const navigate = useNavigate();
  const toastFailure = useFailureToast();

  const configAtom = teamChatsConfig({ environmentId, input: EMPTY_INPUT });
  const listAtom = teamChatsList({ environmentId, input: EMPTY_INPUT });
  const configResult = useAtomValue(configAtom);
  const config = AsyncResult.getOrElse(configResult, () => null);
  const configured = (config?.repositoryUrl ?? "").length > 0;

  const saveConfig = useAtomCommand(teamChatsSetConfig, { reportFailure: false });
  const publish = useAtomCommand(teamChatsPublish, { reportFailure: false });
  const continueChat = useAtomCommand(teamChatsContinue, { reportFailure: false });

  const [repositoryUrl, setRepositoryUrl] = useState<string | null>(null);
  const [authorName, setAuthorName] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const projects = useProjects().filter(
    (project) => project.environmentId === environmentId && project.isScratch !== true,
  );
  const [projectId, setProjectId] = useState<ProjectId | null>(null);
  const targetProjectId = projectId ?? projects[0]?.id ?? null;

  // Only Claude Code threads have a transcript to share.
  const shareable = useThreadShells()
    .filter(
      (thread) =>
        thread.environmentId === environmentId && thread.providerInstanceId.startsWith("claude"),
    )
    .toSorted((left, right) =>
      (right.latestUserMessageAt ?? "").localeCompare(left.latestUserMessageAt ?? ""),
    )
    .slice(0, 50);
  const [shareThreadId, setShareThreadId] = useState<ThreadId | null>(null);
  // A share always previews first; nothing is uploaded until the author confirms.
  const [preview, setPreview] = useState<TeamChatsPublishResult | null>(null);

  const repoValue = repositoryUrl ?? config?.repositoryUrl ?? "";
  const nameValue = authorName ?? config?.authorName ?? "";

  const onSave = async () => {
    setBusy("save");
    const result = await saveConfig({
      environmentId,
      input: { repositoryUrl: repoValue, authorName: nameValue },
    });
    setBusy(null);
    if (toastFailure(result, gt("Could not save Team chats settings"))) return;
    registry.refresh(configAtom);
    registry.refresh(listAtom);
    toastManager.add({ type: "success", title: gt("Team chats settings saved") });
  };

  const onShare = async (confirm: boolean) => {
    if (shareThreadId === null) return;
    setBusy("share");
    const result = await publish({ environmentId, input: { threadId: shareThreadId, confirm } });
    setBusy(null);
    if (toastFailure(result, gt("Could not share the chat"))) return;
    if (result._tag !== "Success") return;
    if (!result.value.published) {
      setPreview(result.value);
      return;
    }
    setPreview(null);
    registry.refresh(listAtom);
    toastManager.add({ type: "success", title: gt("Shared with your team") });
  };

  const onContinue = async (entry: TeamChatEntry) => {
    if (targetProjectId === null) return;
    setBusy(entry.id);
    const result = await continueChat({
      environmentId,
      input: { entryId: entry.id, projectId: targetProjectId },
    });
    setBusy(null);
    if (toastFailure(result, gt("Could not continue the chat"))) return;
    if (result._tag !== "Success") return;
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId, threadId: result.value.threadId },
    });
  };

  return (
    <>
      <SettingsSection
        title={gt("Team repository")}
        icon={<MessagesSquareIcon className="size-4" />}
      >
        <SettingsRow
          title={gt("Repository")}
          description={gt(
            "A private Git repository your team can push to, such as git@github.com:acrune/team-chats.git. Uses this machine's Git sign-in.",
          )}
          control={
            <Input
              id="team-chats-repository"
              className="w-80 max-w-full"
              value={repoValue}
              placeholder="git@github.com:org/team-chats.git"
              onChange={(event) => setRepositoryUrl(event.target.value)}
            />
          }
        />
        <SettingsRow
          title={gt("Your name")}
          description={gt("Shown on the chats you share.")}
          control={
            <div className="flex items-center gap-2">
              <Input
                id="team-chats-author"
                className="w-48"
                value={nameValue}
                placeholder={gt("Name")}
                onChange={(event) => setAuthorName(event.target.value)}
              />
              <Button size="sm" disabled={busy !== null} onClick={() => void onSave()}>
                {gt("Save")}
              </Button>
            </div>
          }
        />
      </SettingsSection>

      <SettingsSection title={gt("Share a chat")} icon={<Share2Icon className="size-4" />}>
        <SettingsRow
          title={gt("Chat")}
          description={gt(
            "Everything in the chat is shared with the repository, including tool output. Share only chats your team should see.",
          )}
          control={
            <div className="flex items-center gap-2">
              <Select
                value={shareThreadId}
                onValueChange={(value) => {
                  setShareThreadId(value as ThreadId);
                  setPreview(null);
                }}
              >
                <SelectTrigger size="sm" className="w-64" aria-label={gt("Chat to share")}>
                  <SelectValue>
                    {(value: ThreadId | null) =>
                      shareable.find((thread) => thread.id === value)?.title ??
                      gt("Pick a Claude chat")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {shareable.map((thread) => (
                    <SelectItem key={thread.id} value={thread.id}>
                      {thread.title}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
              <Button
                size="sm"
                disabled={!configured || shareThreadId === null || busy !== null}
                onClick={() => void onShare(false)}
              >
                {busy === "share" && preview === null ? gt("Checking…") : gt("Review")}
              </Button>
            </div>
          }
        />
        {preview === null ? null : (
          <SettingsRow
            title={gt('Ready to share "{title}"', { title: preview.entry.title })}
            description={
              <span className="text-muted-foreground">
                {gt(
                  "{messages} messages. {secrets} likely keys or tokens will be replaced with [REDACTED]. Kept as written: {emails} email addresses and {phones} phone numbers.",
                  {
                    messages: preview.entry.messageCount,
                    secrets: preview.findings.secretsRedacted,
                    emails: preview.findings.emails,
                    phones: preview.findings.phoneNumbers,
                  },
                )}
              </span>
            }
            control={
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
                  {gt("Cancel")}
                </Button>
                <Button size="sm" disabled={busy !== null} onClick={() => void onShare(true)}>
                  {busy === "share" ? gt("Sharing…") : gt("Share with team")}
                </Button>
              </div>
            }
          />
        )}
      </SettingsSection>

      <SettingsSection
        title={gt("Team chats")}
        icon={<MessagesSquareIcon className="size-4" />}
        headerAction={
          <Button
            size="sm"
            variant="ghost"
            disabled={!configured}
            onClick={() => registry.refresh(listAtom)}
            aria-label={gt("Refresh team chats")}
          >
            <RefreshCwIcon className="size-3.5" />
          </Button>
        }
      >
        <SettingsRow
          title={gt("Continue in")}
          description={gt(
            "Continuing makes your own copy in this project. The teammate's chat is never changed and never sees your messages.",
          )}
          control={
            <Select
              value={targetProjectId}
              onValueChange={(value) => setProjectId(value as ProjectId)}
            >
              <SelectTrigger size="sm" className="w-56" aria-label={gt("Project")}>
                <SelectValue>
                  {(value: ProjectId | null) =>
                    projects.find((project) => project.id === value)?.title ?? gt("Pick a project")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {projects.map((project) => (
                  <SelectItem key={project.id} value={project.id}>
                    {project.title}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          }
        />
        {configured ? (
          <TeamChatList
            environmentId={environmentId}
            busy={busy}
            canContinue={targetProjectId !== null}
            onContinue={(entry) => void onContinue(entry)}
          />
        ) : (
          <p className="px-4 py-3 text-muted-foreground text-sm">
            {gt("Add your team's repository above to see shared chats.")}
          </p>
        )}
      </SettingsSection>
    </>
  );
}

function TeamChatList(props: {
  readonly environmentId: EnvironmentId;
  readonly busy: string | null;
  readonly canContinue: boolean;
  readonly onContinue: (entry: TeamChatEntry) => void;
}) {
  const gt = useGT();
  const result = useAtomValue(
    teamChatsList({ environmentId: props.environmentId, input: EMPTY_INPUT }),
  );
  if (result._tag === "Initial" || (result.waiting && result._tag !== "Success")) {
    return <p className="px-4 py-3 text-muted-foreground text-sm">{gt("Syncing…")}</p>;
  }
  if (result._tag === "Failure") {
    return (
      <p className="px-4 py-3 text-destructive-foreground text-sm">
        {gt(
          "Could not sync the team repository. Check the address and this machine's Git sign-in.",
        )}
      </p>
    );
  }
  const entries = result.value.entries;
  if (entries.length === 0) {
    return <p className="px-4 py-3 text-muted-foreground text-sm">{gt("No shared chats yet.")}</p>;
  }
  return (
    <div className="*:not-first:border-t *:not-first:border-border/50">
      {entries.map((entry) => (
        <SettingsRow
          key={entry.id}
          title={entry.title}
          description={
            <span className="text-muted-foreground">
              {entry.author} · {gt("{count} messages", { count: entry.messageCount })} ·{" "}
              <RelativeTime timestamp={entry.publishedAt} />
            </span>
          }
          control={
            <Button
              size="sm"
              variant="outline"
              disabled={!props.canContinue || props.busy !== null}
              onClick={() => props.onContinue(entry)}
            >
              {props.busy === entry.id ? gt("Opening…") : gt("Continue")}
            </Button>
          }
        />
      ))}
    </div>
  );
}
