# Agent skills

My personal agent skills. Each folder in `skills/` has a `SKILL.md` with YAML front matter (`name`, `description`) and a Markdown body, plus any scripts or references it uses. This is the open Agent Skills format, so any agent or harness that reads `SKILL.md` folders can use these skills.

## Install

Link the skills into the skills folder of each agent you use:

```sh
./link.sh ~/.claude/skills
```

The script creates one symlink per skill. It skips a name that already exists as a real folder. Run it again after you add a skill.

Edit a skill here, not through the symlink target path, and commit the change.

## Notes

Some front matter keys only work in one harness. For example, `disable-model-invocation` in `bro` is a Claude Code key. Other harnesses ignore keys they do not know.
