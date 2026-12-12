## Decisions

Cellar discovers packages from the filesystem. Delete the package and rely on existing unknown-package handling. Use herdr-usage for lifecycle tests because it has no hooks or keys. Keep historical references in other archives intact.

## Rollback

Revert the removal commit and reinstall the package. Local customizations remain outside version control.
