# Releasing

All packages have the same version and are released together.

1. `node scripts/versions.mjs 3.1.0` writes the version everywhere it stands. Run `bun install` after it, and add the release to `CHANGELOG.md`. Merge that as a pull request.
2. Look at what the last version on npm had and this one does not: `npm pack` in each package, and compare the `.d.ts` files. Tests share modules, so run them in a few other orders too: `bun test --cwd packages/core src/__tests__/*.test.ts --randomize --seed=1`.
3. Push the tag `v3.1.0`, or start the Publish workflow by hand on `main`. It runs every check, then publishes what npm does not have yet, the core first. A version that is there already is skipped, so it can be started again after a failure.

A version with a suffix, `3.1.0-beta.1`, goes to the `next` channel and nobody gets it who did not ask for it.

## A new package

npm lets a workflow publish without a token once a package trusts it, and only a package that exists can. So the first version of a new one goes up by hand, by somebody who may publish under `@pairlens` and has two-factor sign-in:

```bash
npm login
cd packages/<name>
npm publish --tag next
npm trust github @pairlens/fast-financial-charts-<name> \
  --repo Pairlens/fast-financial-charts --file publish.yml --allow-publish
```

The others are built against the core, so run `bun install` and `bun run build` at the root first. Use a version such as `3.1.0-beta.0` for it. The real one then comes from the workflow, with the record of where it was built. The workflow publishes nothing at all while npm does not know one of the packages.
