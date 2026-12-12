## Why

The maintainer is pursuing a different OpenSpec interface. Retire the current viewer in a single PR.

## What Changes

- **BREAKING** Remove cellar-openspec-gui, its package docs, tests and embedded OpenSpec history from the distribution.
- Use remaining packages in examples and installer tests.

## Impact

Existing users should run `./cellar remove cellar-openspec-gui` before updating and remove custom layout references. Git retains prior versions.
