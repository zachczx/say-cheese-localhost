# Agent Guidelines

## Git Commit Conventions

- Use [Conventional Commits](https://www.conventionalcommits.org/) (e.g., `feat: ...`, `fix: ...`, `chore: ...`, `docs: ...`, `refactor: ...`, `test: ...`).
- **No scope**: Do not include scopes in commit messages. Use `<type>: <description>` format without parentheses (e.g., use `feat: add feature` instead of `feat(scope): add feature`).

## Agent Attribution

- Do not add agent attribution to commit messages, pull request titles or bodies, or squash-merge messages: no `Claude-Session:` session links, `Co-Authored-By:` agent trailers or "Generated with" lines. The checked-in `.claude/settings.json` turns off Claude Code's own attribution; when a squash merge would carry such a line over from a branch commit, remove it from the merge message.
