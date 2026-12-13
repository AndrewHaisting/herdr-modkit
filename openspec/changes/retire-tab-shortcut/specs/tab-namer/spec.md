## ADDED Requirements

### Requirement: Tab ownership preservation across fresh sessions
The hook SHALL rename a tab only when its current name is empty, numeric, matches the session's last recorded name, or matches the tab's last hook-recorded name. Tabs with any other name SHALL be left untouched and logged as skipped.

#### Scenario: Fresh session overwrites previous hook-named tab
- **WHEN** a new session starts in a tab whose current name matches the tab's last hook-recorded name (`tab-<id>.json`)
- **THEN** the hook renames the tab for the new session and updates `tab-<id>.json`

#### Scenario: Manually named tab is preserved
- **WHEN** a tab has a user-chosen name that does not match numeric, empty, session state, or tab state
- **THEN** the hook does not rename the tab and logs a skip message

## REMOVED Requirements

### Requirement: Tab ownership preservation across fresh sessions and forks
**Reason** The retired shortcut no longer needs an ownership exception.
**Migration** Apply the replacement ownership rule above.
