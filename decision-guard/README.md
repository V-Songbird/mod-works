# decision-guard

![Mod Kit preview of decision-guard holding a fast reply with sample data, light and dark: the band says the decision will change billing and was answered in under 5 seconds, with Wait while you read and Continue](../assets/decision-guard.png)

*Light and dark, drawn by [Mod Kit](https://github.com/V-Songbird/mod-kit)'s Desktop preview from the mod's own code. The band shows only when it holds a reply.*

A mod for Claude Code. It watches one thing: the question the Claude desktop app shows in its next-step box when a turn ends.

When you answer with one of that box's buttons faster than the turn's last message can be read, a small model (Haiku) reads the question, the button you chose and the end of that message. If it judges the choice approves something high-stakes, such as how money is charged, security, deleting data, publishing or deploying, your reply is held. A band above the prompt says what the decision will change and asks again:

- **Wait while you read (Recommended)** clears the band. Nothing is sent.
- **Continue** sends your reply as it was.

"Fast" means under 5 seconds after the turn ends: the band says so, since a decision that fast suggests it was not read. A slower answer, a typed answer that matches no button, and a routine decision pass without asking the model. If the model fails or times out, the reply passes too. Each question is checked once, and each action is warned about once: the model also sees the last five warnings of the session, and a reply that approves the same action or intention again passes.

Typing anything else while a reply is held drops the held reply. The band speaks English or Spanish, following the desktop app's interface language, or else Claude Code's `language` setting.

It does not guard the box's app buttons (commit, create PR, merge and the like), which run without sending a reply, nor answers to a question dialog opened during a turn.

## Install

In Claude Code (2.1.275 or later):

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install decision-guard@mod-works
```

Or from a terminal:

```bash
claude plugin marketplace add V-Songbird/mod-works
claude plugin install decision-guard@mod-works
claude plugin list
# The list returns decision-guard@mod-works with Status: ✔ enabled
```

## Add a language

All of the band's words are in `hooks/register.tsx`. `EN` holds the English table and `ES` the Spanish one.

1. Copy `ES`, name it after the language, such as `PT`, and type it `typeof EN`. Then the type check names any key you missed.
2. Translate every value. Set `language` to the language's English name, such as `Portuguese (Brazil)`: the model writes its sentence in it.
3. Add it to `STRINGS` under its ISO 639-1 code: `{ en: EN, es: ES, pt: PT }`.

Nothing else changes. The band then picks the language from a tag such as `pt-BR` or a name such as `Português` or `Portuguese`.

## Cost

One Haiku call, at most 200 output tokens, only for a fast button reply to a box question.
