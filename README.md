<p align="center">
  <img src="./assets/prod/logo.svg" width="80" height="80" alt="Acrune Code logo" />
</p>

<h1 align="center">Acrune Code</h1>

<p align="center">Acrune's team build of an open-source control plane for coding agents.</p>

<p align="center"><em>An unofficial fork based on the <a href="https://github.com/pingdotgg/t3code">Acrune Code</a> source code. Not affiliated with or endorsed by T3 Tools Inc.</em></p>

## Install on a Mac

1. Download the DMG from [Releases](https://github.com/322nxtworks/acrune-code/releases/latest): `Acrune-Code-1.0.0-arm64.dmg` for Apple Silicon (M1 to M4), `Acrune-Code-1.0.0-x64.dmg` for Intel Macs. (Apple menu > About This Mac shows which chip you have.)
2. Open the DMG and drag **Acrune Code** into Applications.
3. The app is not notarized by Apple yet, so the first time: right-click **Acrune Code** in Applications, choose **Open**, then **Open** again. (Or open it once, then go to System Settings > Privacy & Security and click **Open Anyway**.) If macOS asks for your password to use the keychain, enter your Mac login password and click **Always Allow**. After that it opens normally.
4. Install at least one agent you already pay for, such as [Claude Code](https://docs.anthropic.com/en/docs/claude-code), Codex or the [Grok CLI](https://x.ai/cli), and sign in to it. Acrune Code finds it automatically.
5. For Team chats: Settings > Team chats, paste the team repository (ask Matt for access) and your name.

## What this fork adds

- **Acrune branding.** Acrune name, mark and monochrome palette. Its own app ID and data folder (`~/.acrune-code`), so it runs next to an installed Acrune Code without sharing state.
- **Team chats.** Share a Claude Code chat with your team through a private Git repository, and continue a teammate's chat as your own copy. Their transcript, their thread and the shared copy are only ever read. See [docs/acrune/team-chats.md](./docs/acrune/team-chats.md).

The original Acrune Code README follows. Download, mobile and Cloud Connect links below point to upstream T3 services, which are not part of this fork.

<p align="center">
  <a href="https://t3.codes">
    <img src="./assets/prod/t3-black-web-icon-192x192.png" width="80" height="80" alt="Acrune Code logo" />
  </a>
</p>

<h1 align="center">Acrune Code</h1>

<p align="center">The open-source control plane for coding agents.</p>

<p align="center">
  <a href="https://t3.codes/download"><strong>Download</strong></a> ·
  <a href="https://apps.apple.com/us/app/t3-code-remote-claude-more/id6787819824">iOS</a> ·
  <a href="https://play.google.com/store/apps/details?id=com.acrune.code">Android</a> ·
  <a href="https://app.t3.codes">Web</a> ·
  <a href="./docs/README.md">Docs</a> ·
  <a href="https://discord.gg/jn4EGJjrvv">Discord</a>
</p>

<p align="center">
  <a href="https://t3.codes">
    <img src="./.github/readme/hero.webp" width="100%" alt="Acrune Code on desktop with a finished Claude thread, next to the phone app asking to approve a command from Codex" />
  </a>
</p>

Acrune Code runs the coding agents on your machine and gives them one fast interface. Start a thread at your desk, then approve the next step from your phone.

It works with Claude Code, Codex, Cursor, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx, and any [ACP](./docs/user/providers-acp.md) agent. If an agent is set up on your computer, Acrune Code can control it.

## What you get

- **Your subscriptions.** Acrune Code does not resell tokens. It drives the agents you are already signed in to.
- **Every agent in one place.** Change models in the middle of a thread. Let Claude hand a task to Codex.
- **Desktop, web, and phone.** One server, and every client shows the same threads. There are apps for iOS and Android.
- **Remote ready.** Run agents on any machine. Connect over your local network, Tailscale, or [Cloud Connect](./docs/user/remote-access.md).
- **Git built in.** Each thread can work in its own worktree. Review the diff, then commit, push, and open a pull request with one button.
- **Fast.** Performance is a feature here. We measure it, and we treat a dropped frame as a bug.
- **Open.** Source code is MIT licensed. If you don't like something, fork it under your own branding (see [Trademarks and forks](#trademarks-and-forks)).

## Install

### Desktop app

[Download Acrune Code](https://t3.codes/download) for macOS, Windows, or Linux. You can also use a package manager:

| Platform       | Command                                                              |
| -------------- | -------------------------------------------------------------------- |
| macOS          | `brew install --cask t3-code`                                        |
| Windows        | `winget install T3Tools.T3Code` or `scoop install extras/t3code`     |
| Arch Linux     | `yay -S t3code-bin`                                                  |
| Nix            | `nix profile add github:NixOS/nixpkgs/nixos-unstable#t3code`         |
| Debian, Ubuntu | `.deb` from [Releases](https://github.com/pingdotgg/t3code/releases) |

### Command line

This installs the `t3` command. Run `t3` to start the server and open the web app.

```bash
curl -fsSL https://t3.codes/install.sh | sh
```

On Windows, in PowerShell:

```powershell
irm https://t3.codes/install.ps1 | iex
```

To try it once without an install, run `npx t3@latest`.

### Phone

Get the app from the [App Store](https://apps.apple.com/us/app/t3-code-remote-claude-more/id6787819824) or [Google Play](https://play.google.com/store/apps/details?id=com.acrune.code). Then follow [remote access](./docs/user/remote-access.md) to connect it to your computer.

### Sign in to an agent

Acrune Code needs one agent that is installed and signed in. For example, install [Claude Code](https://claude.com/product/claude-code) and run `claude auth login`, or install [Codex CLI](https://developers.openai.com/codex/cli) and run `codex login`.

[Provider setup](./docs/user/install.md#providers) has the steps for each agent. [Install Acrune Code](./docs/user/install.md) covers nightly builds, AppImage, WSL, and NixOS.

## "Wait, what are you selling me?"

Nothing. We built Acrune Code because we wanted the best possible development experience with agents. We were inspired by existing solutions like the Codex desktop app, Conductor, Claude Desktop and Cursor Glass, but none met our bar.

We wanted something performant, remote-ready, and truly open. If we ever go the wrong direction, we want you to have everything you need to fork the source code and build the tool that you want, under your own name and branding.

## Documentation

- [Install and first run](./docs/user/install.md)
- [Remote access from a phone or another machine](./docs/user/remote-access.md)
- [Permission modes](./docs/user/permission-modes.md)
- [Source control](./docs/user/source-control.md)
- [Connect outside agents over MCP](./docs/user/outside-agents.md)
- [FAQ](./docs/user/faq.md)

[All docs](./docs/README.md) has the full list.

## Contributing

We have limited review capacity. Small, focused fixes are the most likely to be merged. Features need an approved discussion first.

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) before you report a bug or open a pull request.
- Put feature requests in [Ideas](https://github.com/pingdotgg/t3code/discussions/categories/ideas).
- Build from source with the [development runbook](./docs/operations/00_development.md#first-checkout). The [architecture overview](./docs/internals/01_architecture.md) explains how it works.
- Get help in [Discord](https://discord.gg/jn4EGJjrvv).

## License

The source code in this repository is licensed under the [MIT License](./LICENSE).

## Trademarks and forks

The MIT license applies **only to the source code**. It does not grant any rights to T3 Tools, Inc.'s trademarks, branding, or trade dress, including the **Acrune Code** name, wordmark, logos, and application icons.

If you fork, redistribute, or build on Acrune Code's source code:

- **Use your own branding.** Replace the Acrune Code name, wordmark, logos, and application icons in any public fork, redistributed build, website, package, or app store listing.
- **Be explicitly clear that your project is unofficial.** Do not use the Acrune Code name, wordmark, logo, or branding in your own projects without making it unmistakably clear that your project is unofficial and not affiliated with or endorsed by T3 Tools, Inc.

Using our name, wordmark, logo, or branding in a way that suggests official status or affiliation is trademark infringement and unlawful. **Any project indicating or implying that it is an official version of Acrune Code when it is not will be pursued to the full extent of the law.**

See [TRADEMARK.md](./TRADEMARK.md) for the full trademark and branding policy.
