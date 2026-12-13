## Context
The shortcut package also supplies installer coverage and a title suffix convention.

## Goals / Non-Goals
Preserve generic installer behavior, unrelated usage tracking and existing conversations.

## Decisions
Use a temporary package to exercise shortcut restoration. Remove suffix-based ownership so only recorded names and default titles qualify. Clean the standalone local install directly after checking its contents and binding.

## Risks / Trade-offs
Previously generated titles without ownership records will be preserved. Users can clear them to resume automatic naming.
