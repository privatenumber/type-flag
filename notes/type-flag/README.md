# type-flag

Start with the [consumer requirements](./requirements.md) for the parser redesign. The [argv survey](../argv/README.md) records how other parsers resolve ambiguous inputs.

The [internal scanner](./requirements.md#internal-scanner) determines which arguments belong to each option before a consumer converts values or selects a command.

The [typed parser](./requirements.md#typed-parser) separates schema preparation from the results of each call.

## Decisions through 5.0.0-beta.28

These notes explain the published beta. Proposals in them are not part of the release.

| Note | Verdict |
| --- | --- |
| [Dash-prefixed flag values](./dash-prefixed-values.md) | `--range -5..10` takes a value. A standalone `-5` is a flag. `--` ends option parsing even after a value-taking flag. |
| [Short flag values](./short-flag-values.md) | Decision: `-nfoo` and `-c5` give the value to the flag, as POSIX and getopt do. |
| [Boolean flag values](./boolean-values.md) | Fixed: explicit values accept only `true` and `false`; `--no-x=value` is unknown when `no-x` is not defined. |
| [Flag names and aliases](./flag-names.md) | Unicode flag starts work; partially consumed groups retain their original order except for removal of a `--` remainder, with documented forwarding limitations. |
| [Error messages](./error-messages.md) | Fixed: `FlagParseError` names the flag by its definition. |
| [`ignore` and flag values](./ignore.md) | Fixed: an ignored defined flag keeps its value in argv. |
| [`getFlag` consistency](./get-flag.md) | Fixed: last occurrence wins, dash forms match exactly, and invalid search names throw. |
| [Missing flag values](./missing-values.md) | Kept: a missing value gives `""` to the type function. |
