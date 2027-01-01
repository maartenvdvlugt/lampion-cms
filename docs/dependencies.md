# Dependencies

Every package we use can break, stop or be hijacked, and its own packages can too. So we keep the list short, and write down why each one is on it. [AGENTS.md](../AGENTS.md#before-you-add-a-dependency-or-a-component) has the questions we ask first.

## What websites get

| Part | Packages |
| --- | --- |
| `packages/core` | None |

## What we only use to build and test Lampion

These never end up in a website.

| Package | Why | Instead of |
| --- | --- | --- |
| `typescript` | Finds mistakes before they run, and tells developers which fields they have | – |
| `@types/node` | Lets TypeScript understand Node.js | – |
| `firebase-tools` | Firebase's own test database, the only way to test the rules without a real project. Brings by far the most packages | – |
| `@firebase/rules-unit-testing` | Firebase's own helper to act as different people | Making login tokens ourselves |
| `firebase` | Needed by the package above. The admin will use it too | – |

Left out: a test runner (Node.js has one), a build tool (nothing to build yet), and a package to check data such as Zod (the content model is ours to build, and it has to repair content, not only refuse it).

## Decided for later steps

| Package | For | Why not ourselves |
| --- | --- | --- |
| Firebase Auth | Login | Never build login yourself |
| ProseMirror | Typing inside a text block | Browsers and phone keyboards all behave differently there |
| React Aria | Menus, dialogs and date pickers in the admin | Keyboard and screen reader support is hard to get right |

## How we keep them safe

- Exact versions, so an update is always a visible change.
- `.npmrc` skips versions of less than 7 days old, and stops packages from running code during installation.
- Dependabot proposes updates, and tests have to pass.
