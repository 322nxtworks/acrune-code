import { WS_METHODS } from "@t3tools/contracts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@t3tools/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";

export const teamChatsConfig = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:team-chats:config",
  tag: WS_METHODS.teamChatsGetConfig,
  staleTimeMs: 60_000,
  idleTtlMs: 5 * 60_000,
});

export const teamChatsList = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:team-chats:list",
  tag: WS_METHODS.teamChatsList,
  staleTimeMs: 30_000,
  idleTtlMs: 5 * 60_000,
});

export const teamChatsSetConfig = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:team-chats:set-config",
  tag: WS_METHODS.teamChatsSetConfig,
});

export const teamChatsPublish = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:team-chats:publish",
  tag: WS_METHODS.teamChatsPublish,
});

export const teamChatsContinue = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:team-chats:continue",
  tag: WS_METHODS.teamChatsContinue,
});
