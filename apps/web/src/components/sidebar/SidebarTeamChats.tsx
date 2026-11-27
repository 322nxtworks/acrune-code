import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentId,
  TeamChatEntry,
  TeamChatsPublishResult,
  ThreadId,
} from "@t3tools/contracts";
import { useNavigate, useParams } from "@tanstack/react-router";
import { AsyncResult } from "effect/reactivity";
import { useGT } from "gt-react";
import { Share2Icon, UsersIcon } from "lucide-react";
import { useContext, useState } from "react";

import { m as resolveMessage } from "~/i18n/messages";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { useThreadShells } from "../../state/entities";
import {
  teamChatsConfig,
  teamChatsContinue,
  teamChatsList,
  teamChatsPublish,
} from "../../state/teamChats";
import { useAtomCommand } from "../../state/use-atom-command";
import { RelativeTime } from "../RelativeTime";
import { Button } from "../ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { toastManager } from "../ui/toast";

const EMPTY_INPUT = {} as const;

/**
 * The Team button in the sidebar footer: share the open chat with one click, or click a
 * teammate's chat to continue it as your own copy. Their chat is never changed.
 */
export function SidebarTeamChats() {
  const gt = useGT();
  const environmentId = usePrimaryEnvironmentId();
  const [open, setOpen] = useState(false);
  if (environmentId === null) return null;
  return (
    <SidebarMenuItem className="shrink-0">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <SidebarMenuButton aria-label={gt("Team chats")} size="icon">
              <UsersIcon />
            </SidebarMenuButton>
          }
        />
        <PopoverPopup side="top" align="start" width="md" padding="compact">
          {open ? (
            <TeamChatsPanelBody environmentId={environmentId} onDone={() => setOpen(false)} />
          ) : null}
        </PopoverPopup>
      </Popover>
    </SidebarMenuItem>
  );
}

function failureText(result: AtomCommandResult<unknown, unknown>, fallback: string): string | null {
  if (result._tag !== "Failure" || isAtomCommandInterrupted(result)) return null;
  const error = squashAtomCommandFailure(result);
  return error instanceof Error
    ? (thrownErrorMessage(error, resolveMessage) ?? error.message)
    : fallback;
}

function TeamChatsPanelBody(props: {
  readonly environmentId: EnvironmentId;
  readonly onDone: () => void;
}) {
  const { environmentId } = props;
  const gt = useGT();
  const navigate = useNavigate();
  const registry = useContext(RegistryContext);
  const config = AsyncResult.getOrElse(
    useAtomValue(teamChatsConfig({ environmentId, input: EMPTY_INPUT })),
    () => null,
  );
  const listAtom = teamChatsList({ environmentId, input: EMPTY_INPUT });
  const publish = useAtomCommand(teamChatsPublish, { reportFailure: false });
  const continueChat = useAtomCommand(teamChatsContinue, { reportFailure: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<TeamChatsPublishResult | null>(null);

  // The chat on screen, if it is a Claude chat, is the one "Share" sends.
  const params = useParams({ strict: false }) as { threadId?: string };
  const openThread = useThreadShells().find(
    (thread) =>
      thread.environmentId === environmentId &&
      thread.id === params.threadId &&
      thread.providerInstanceId.startsWith("claude"),
  );

  if (config !== null && (config.repositoryUrl === "" || config.authorName === "")) {
    return (
      <div className="flex flex-col gap-3 p-1">
        <p className="font-medium text-sm">{gt("Team chats")}</p>
        <p className="text-muted-foreground text-sm">
          {gt(
            "Add your team's repository and your name once, then share and continue chats from here.",
          )}
        </p>
        <Button
          size="sm"
          onClick={() => {
            props.onDone();
            void navigate({ to: "/settings/team-chats" });
          }}
        >
          {gt("Set up Team chats")}
        </Button>
      </div>
    );
  }

  const share = async (confirm: boolean) => {
    if (!openThread) return;
    setBusy("share");
    const result = await publish({
      environmentId,
      input: { threadId: openThread.id as ThreadId, confirm },
    });
    setBusy(null);
    const error = failureText(result, gt("Could not share the chat"));
    if (error) {
      toastManager.add({
        type: "error",
        title: gt("Could not share the chat"),
        description: error,
      });
      return;
    }
    if (result._tag !== "Success") return;
    if (!result.value.published) {
      setPreview(result.value);
      return;
    }
    setPreview(null);
    registry.refresh(listAtom);
    toastManager.add({ type: "success", title: gt("Shared with your team") });
  };

  const open = async (entry: TeamChatEntry) => {
    setBusy(entry.id);
    const result = await continueChat({ environmentId, input: { entryId: entry.id } });
    setBusy(null);
    const error = failureText(result, gt("Could not open the chat"));
    if (error) {
      toastManager.add({ type: "error", title: gt("Could not open the chat"), description: error });
      return;
    }
    if (result._tag !== "Success") return;
    props.onDone();
    void navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId, threadId: result.value.threadId },
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between px-1">
        <p className="acrune-display text-base">{gt("Team chats")}</p>
      </div>

      {openThread ? (
        <div className="rounded-lg bg-muted p-2">
          {preview === null ? (
            <Button
              size="sm"
              className="w-full"
              disabled={busy !== null}
              onClick={() => void share(false)}
            >
              <Share2Icon className="size-3.5" />
              {busy === "share" ? gt("Checking…") : gt("Share this chat")}
            </Button>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground text-xs">
                {gt(
                  "{secrets} keys or tokens will be removed. {emails} emails and {phones} phone numbers stay in.",
                  {
                    secrets: preview.findings.secretsRedacted,
                    emails: preview.findings.emails,
                    phones: preview.findings.phoneNumbers,
                  },
                )}
              </p>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  className="flex-1"
                  onClick={() => setPreview(null)}
                >
                  {gt("Cancel")}
                </Button>
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={busy !== null}
                  onClick={() => void share(true)}
                >
                  {busy === "share" ? gt("Sharing…") : gt("Share")}
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <TeamChatRows
        environmentId={environmentId}
        busy={busy}
        onOpen={(entry) => void open(entry)}
      />
    </div>
  );
}

function TeamChatRows(props: {
  readonly environmentId: EnvironmentId;
  readonly busy: string | null;
  readonly onOpen: (entry: TeamChatEntry) => void;
}) {
  const gt = useGT();
  const result = useAtomValue(
    teamChatsList({ environmentId: props.environmentId, input: EMPTY_INPUT }),
  );
  if (result._tag !== "Success") {
    return (
      <p className="px-1 py-2 text-muted-foreground text-sm">
        {result._tag === "Failure" ? gt("Could not reach the team repository.") : gt("Syncing…")}
      </p>
    );
  }
  if (result.value.entries.length === 0) {
    return <p className="px-1 py-2 text-muted-foreground text-sm">{gt("No shared chats yet.")}</p>;
  }
  return (
    <div className="flex max-h-80 flex-col overflow-y-auto">
      {result.value.entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          disabled={props.busy !== null}
          onClick={() => props.onOpen(entry)}
          className="flex flex-col items-start gap-0.5 rounded-md px-2 py-1.5 text-left hover:bg-accent disabled:opacity-60"
        >
          <span className="w-full truncate text-sm">{entry.title}</span>
          <span className="text-muted-foreground text-xs">
            {props.busy === entry.id ? (
              gt("Opening…")
            ) : (
              <>
                {entry.author} · <RelativeTime timestamp={entry.publishedAt} />
              </>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
