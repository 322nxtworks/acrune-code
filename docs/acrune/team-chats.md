# Team chats

Continue a teammate's Claude Code chat with all of its context, without touching their copy.

## The short version

1. **Once:** Settings > Team chats. Paste the team repository and your name.
2. **Share:** open a chat, click the **Team** button (people icon, bottom of the sidebar), click **Share this chat**, then **Share**.
3. **Continue:** click the **Team** button and click any teammate's chat. It opens as your own copy, in the project with the same folder name (or your newest project). Type and keep going.

## How it works

1. Your team keeps one **private Git repository** for shared chats (for example `acrune/team-chats` on GitHub).
2. In **Settings > Team chats**, each person adds the repository address and their name. Git uses the machine's existing sign-in (`gh auth login` or an SSH key); Acrune Code never stores a token.
3. **Share a chat.** Pick one of your Claude Code chats and press **Share**. Acrune Code copies that chat's transcript into `chats/<session-id>/` in the repository with a small `meta.json` (title, author, date, message count) and pushes it. Only chats you pick are shared.
4. **Continue a chat.** Pick a project, find the chat in the list and press **Continue**.
   - Acrune Code copies the shared transcript into your own Claude Code folder under a **new session id**, points it at your project folder, and opens it as a thread.
   - Your next message resumes that copy, so Claude has the whole conversation.
   - Nothing is written to the teammate's transcript, their thread or the shared copy. They never see your messages.

## What carries over and what does not

- **Carries over:** the full conversation, including tool calls and results, as recorded in the transcript.
- **Does not carry over:** files, keys and tools that only exist on the author's machine. If the chat relied on local files, open it in a project that has them.

## Privacy

A transcript holds everything said in the chat, including tool output such as file contents and command results. Share only chats the whole repository can see, and keep the repository private.

## Limits

- Claude Code chats only.
- Very long chats can exceed the import size limit. The copy is still written to your Claude Code folder and can be resumed with `claude --resume <id>`.
- Each **Share** of the same chat replaces its shared copy with the latest version.

## For developers

- Server: `apps/server/src/teamChats/` (`TeamChats.ts` service, `transcript.ts` pure helpers with tests).
- RPCs: `teamChats.getConfig | setConfig | list | publish | continue` in `packages/contracts/src/teamChats.ts`.
- UI: `apps/web/src/components/settings/TeamChatsPanel.tsx`, route `/settings/team-chats`.
- Config lives in `<state dir>/team-chats.json`; the clone in `<state dir>/team-chats-repo`.
