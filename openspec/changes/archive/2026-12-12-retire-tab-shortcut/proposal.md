## Why
The custom Cmd+Shift+T action is being retired. Its title convention can cause manual tab names to be overwritten.

## What Changes
- Remove the shortcut package, catalog entry and references in existing documentation and archives.
- Preserve generic installer tests using temporary fixtures.
- Restore the local new-tab action and remove obsolete mod files and metadata.

## Capabilities
### Modified Capabilities
- `tab-namer` uses recorded ownership for nonnumeric titles.

## Impact
Affects package discovery, installer tests, tab naming and the requesting user's Herdr setup.
