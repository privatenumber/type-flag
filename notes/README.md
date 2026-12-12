# Engineering research notes

Tracked maintainer references for the conventions and decisions that shape type-flag. These notes are not published to npm: `package.json#files` lists only `dist` and `skills`.

## Index

| Folder | Owns |
| --- | --- |
| [argv](./argv/README.md) | Nine-parser survey, adapter differences and versioned results |
| [type-flag](./type-flag/README.md) | Consumer requirements, parsing decisions and the [dash-prefixed value comparison](./type-flag/dash-prefixed-values.md) |

## Evidence

Cite upstream facts beside the claim using primary sources, preferably pinned releases or commits. Ground project behavior in repository source or tests, and label decisions with their rationale. Distinguish documented and observed behavior from inference. Keep executable contracts in the test suite.

## Maintenance

When upstream evidence changes, update the notes and identify affected project decisions and tests.
