# Rollback

Before release save the current Git revision, encrypted database archive and independent R2 object backup. Preserve configuration securely without committing it.

Rollback code by deploying the previous verified build. If published content is wrong, correct and republish through CMS or restore a verified database archive into a separate instance and switch MONGODB_URI only after checks. Seed does not overwrite edits and cannot roll back data. Never overwrite the only production database or delete volumes as a rollback shortcut.

Restore referenced R2 objects before switching to a database snapshot containing their keys. Rebuild web with the approved CDN origin. Rotate SESSION_SECRET if sessions need invalidation; all previous session token hashes then become unusable. Check health, owner login, draft isolation, three original projects, forms and media after rollback. Record release/recovery times. Production recovery remains an unperformed operator acceptance test.
