# Commit and push rules

`main` is the live site. Every push to it is built by Vercel and replaces https://bol-ke-order.vercel.app within about a minute. These rules exist so that a push never breaks the site, never leaks a key, and never leaves a change nobody can explain later.

The repository is public. GitHub enforces one of the rules: its push protection refuses a push that contains a key it recognises (rule 1). It does not guard `main`: branch protection is free for a public repository but is not set up, so `main` takes any push. Two git hooks catch the costliest mistakes on your own machine, CI checks the result after the fact, and the rest is habit.

## The rules

1. **Never commit a secret.**
2. **Work on a branch.** `main` changes only by merging one.
3. **One change per commit, with a message that says what and why.**
4. **Run the checks before anything reaches `main`.**
5. **Never rewrite `main`.**
6. **Commit as the repository owner.**
7. **Change the database with a new migration file.**
8. **After pushing `main`, confirm the deploy.**
9. **Delete a branch once it is merged.**

## What runs by itself

| When | What | Stops |
|---|---|---|
| Before a commit | `scripts/check-staged.mjs` reads what is staged | An env file other than `.env.example`; a secret given a value in `.env.example`; a value from your own `.env.local`; a string shaped like a well-known key |
| Before a push | Typecheck, lint and tests, about 6 seconds | A push while any of them fails |
| When a push reaches GitHub | GitHub's push protection | A push that contains a key in a format GitHub recognises, from any machine. Secret scanning also raises an alert for any such key found in the history |
| After a push to `main`, and on every pull request | CI runs the same three | Nothing: it reports, and by then `main` is already deploying |

- `npm install` switches the hooks on. They live in `.husky/`.
- `--no-verify` skips a hook. Use it for a false alarm on a commit; never for a push to `main`.
- The push hook checks the files on disk, not the commits being sent. Commit or stash unfinished work before pushing.
- The hooks only run on a machine where `npm install` has run. An edit made on GitHub's website skips them. GitHub's push protection still checks every push, but only for key formats it knows; your own `.env.local` values are checked by the commit hook alone.

## 1. Never commit a secret

- Keys live in `.env.local`, which git ignores. `.env.example` lists the names with no values.
- No passwords, tokens or session cookies anywhere in the repository, including tests and documents. Tests use obvious placeholders such as `sb_secret_test`.
- No real people's data: phone numbers, voice clips, transcripts or order exports.
- The commit hook knows the keys in your own `.env.local` and a few well-known key formats, and nothing else. So still read what you are about to commit, every time:

```bash
git diff --staged
```

If a secret is committed and pushed, treat it as leaked: the repository is public, so anyone may already have a copy. Act in this order:

1. Replace the key at the vendor, so the old one stops working.
2. Put the new key in `.env.local` and run `npm run vercel:setup`.
3. Only then remove it from the files. Deleting the commit alone does not make a key safe again.

## 2. Work on a branch

- Start from the current `main`:

```bash
git switch main && git pull && git switch -c fix/pause-length
```

- Name it `<kind>/<short-description>`: `feature/whatsapp-po`, `fix/pause-length`, `docs/architecture`.
- Keep a branch short-lived: a day or two, one purpose.
- Pushing a branch is always safe. Vercel builds `main` only.

## 3. One change per commit

- A commit does one thing, and the app still works after it.
- Do not mix unrelated changes, such as a fix and a reformat of other files.
- The message has a subject line and, when the reason is not obvious, a body:

```
Deploy only main on Vercel

The Vercel project is now connected to this repository, so a push to
main deploys to production. Turn off builds for every other branch:
the keys are set for Production only, and a build without them fails.
```

- **Subject:** what the commit does, as an instruction ("Add", "Fix", "Document"), under about 60 characters, no full stop.
- **Body:** why, and anything a reader cannot see from the change itself.
- A commit names its author only: no `Co-Authored-By` line for an AI assistant.

## 4. Run the checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

Some changes need more:

| If you changed | Also run |
|---|---|
| Dependencies, `next.config.ts` or the environment schema | `npm run build` |
| `domain/prompts.ts`, the model or a threshold | `npm run eval`, which must pass nine in ten or better. It calls the real model once per phrase, so it is not part of CI |
| Anything in the voice flow | Three spoken phrases through to a sent order, on a phone |
| Text on a screen | Nothing extra: `npm test` fails if a string has no translation |

The push hook runs the first three before every push, and CI runs them again on every pull request and every push to `main`. If typecheck names a route file that no longer exists, delete `.next/dev/types` and run it again.

Getting a branch onto `main`:

- **Working alone:** once the checks pass, move `main` forward and push.

```bash
git switch main && git merge --ff-only fix/pause-length && git push origin main
```

- **Two or more people:** open a pull request, and merge when CI is green and one other person has read it.

## 5. Never rewrite `main`

- No `git push --force` to `main`, and no amending a commit that is already there.
- A mistake on `main` is undone with a new commit:

```bash
git revert <commit>
```

- Rewriting your own branch before it is merged is fine.

## 6. Commit as the repository owner

Vercel only builds a commit whose author is the GitHub account that owns the Vercel project, `RakshitSathvara`. A commit made with any other email shows up there as "Blocked" and the live site does not change. Set this once in each clone:

```bash
git config user.email "6728581+RakshitSathvara@users.noreply.github.com"
```

## 7. Change the database with a new migration file

- Add a file to `supabase/migrations/`, named with a timestamp like the ones there. Never edit a migration that has already been applied.
- Keep it backward-compatible: the code that is live now must still work after the migration runs. Add a column before the code uses it; remove one only after no code does.
- Apply the migration before pushing the code that needs it.
- Until production has its own database, a seed script run from a laptop changes the live site's data.

## 8. Confirm the deploy

After pushing `main`:

```bash
curl -s https://bol-ke-order.vercel.app/api/health
```

It should answer `{"ok":true,"env":true,"db":true}`, and the commit on GitHub should show a green Vercel check.

If the live site breaks, roll back to the previous deployment in Vercel first, then fix the problem on a branch. A rollback does not undo database changes, which is why rule 7 asks for migrations that the previous code can live with.

## 9. Delete a branch once it is merged

```bash
git branch -d fix/pause-length && git push origin --delete fix/pause-length
```

`git branch -d` refuses if the branch is not fully merged, so it cannot lose work.

## What never goes in the repository

- `.env.local`, or any file holding a real key.
- `.vercel/`, `node_modules/`, `.next/` and `voice-samples/`. Git already ignores these.
- Large files that are not needed to build or run the app.
