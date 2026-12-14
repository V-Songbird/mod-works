# Security Policy

## Supported Versions

Security fixes apply to the latest version of each mod listed in [`.claude-plugin/marketplace.json`](.claude-plugin/marketplace.json).

## Reporting a Vulnerability

Please do not report security vulnerabilities through public GitHub issues.

Use [GitHub Private Vulnerability Reporting](https://github.com/V-Songbird/mod-works/security/advisories/new) on this repository and include:

- The affected mod and version (from `<mod>/.claude-plugin/plugin.json`).
- Steps to reproduce or a minimal proof of concept.
- The potential impact.

You will receive an acknowledgement and a follow-up plan as soon as the report is reviewed.

## Security Model

Mods in this repository run inside Claude Code's plugin host with the capabilities declared by their hooks:

- External commands invoked via `$.process.run` use argument vectors without a shell and carry explicit timeouts.
- Mods do not persist prompt contents, secrets, or credentials, and make no unrequested network calls.
- User-controlled text (such as Git commit messages, branch names, or file paths) is treated as untrusted data and rendered without HTML or command injection.
