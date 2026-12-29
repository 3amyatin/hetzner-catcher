# Integrate pull requests by fast-forwarding main

Date: 2026-12-02 (commit 8b2f891). Decided by: the owner.

**Context.** The repository is public, and every commit must carry the owner's GitHub noreply address.

**Decision.** A reviewed pull request is integrated by fast-forwarding `main` to its branch and pushing, never with GitHub's merge button.

**Reason.** The merge button writes the address of the account into a new commit; a fast-forward keeps the commits as they are, and GitHub still marks the pull request as merged.

**Rejected.** Squash or merge commits through the web interface, for the same reason.

**Reopen when** GitHub lets the merge button use the noreply address for every merge strategy.
