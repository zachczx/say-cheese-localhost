# Agent Guidelines

## Git Commit Conventions

- Use [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat: ...`, `fix: ...`, `chore: ...`, `docs: ...`, `refactor: ...`, `test: ...`).
- **No scope**: Do not include scopes in commit messages. Use `<type>: <description>` format without parentheses (e.g., use `feat: add feature` instead of `feat(scope): add feature`).
- Keep commit subjects to 72 characters. Give any non-trivial commit a body: a short paragraph on why if it helps, then `- ` bullets saying what changed and why it matters.
- Do not hard-wrap commit bodies at 72 columns or any other width. Write each paragraph and each bullet as one line.

## Pull Requests

- Titles follow the same unscoped format as commits. Keep them to 65 characters, so GitHub does not cut them off once a squash merge adds ` (#123)`.
- Use the commit messages as the description: copy the commit bodies in full, without summarising, shortening or hard-wrapping them, and without a separate write-up. After them, add only the checks that were run, known risks, and screenshots for visual changes.

## Agent Attribution

- Do not add agent attribution to commit messages, pull request titles or bodies, or squash-merge messages: no `Claude-Session:` session links, `Co-Authored-By:` agent trailers or "Generated with" lines. The checked-in `.claude/settings.json` turns off Claude Code's own attribution; when a squash merge would carry such a line over from a branch commit, remove it from the merge message.
