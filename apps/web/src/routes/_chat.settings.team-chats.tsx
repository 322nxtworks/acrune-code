import { createFileRoute } from "@tanstack/react-router";

import { TeamChatsPanel } from "../components/settings/TeamChatsPanel";

export const Route = createFileRoute("/_chat/settings/team-chats")({
  component: TeamChatsPanel,
});
