# Contributing to Kratel

Thanks for helping improve Kratel. Bug reports, feature proposals, documentation, translations, and code contributions are welcome.

## Before you start

- For a bug, include steps to reproduce it, expected behavior, actual behavior, and relevant logs or screenshots. Remove private data first.
- For a larger change, open an issue or discussion before starting so we can agree on the approach.
- Keep pull requests focused and explain the user-visible change and how you tested it.

## Development setup

Kratel requires Go 1.18 or later to build. No Node.js or Docker installation is needed for normal development.

```bash
make build
./kratel --demo
```

The browser smoke tests are optional and require Node.js 20+ and Playwright's Chromium browser:

```bash
npm ci
npx playwright install chromium
make build
npm run test:browser
```

## Checks before submitting

Run the checks relevant to your change. For Go changes, the CI checks include:

```bash
gofmt -w <changed-go-files>
go vet ./...
go test -race -short ./internal/... ./cmd/... ./web/...
CGO_ENABLED=0 go build -ldflags="-s -w" -o kratel ./cmd/kratel
```

For UI changes, run the browser smoke test when possible. For translation changes, verify JSON syntax and that all locale files have the same keys as `web/locales/en.json`. See [Contributing Translations](docs/CONTRIBUTING_I18N.md) for the full localization workflow.

## Pull requests

- Describe the problem and the solution.
- List the tests or checks you ran, and note anything you could not run.
- Update relevant documentation and translations when behavior or user-facing text changes.
- Do not include generated binaries, local databases, credentials, or unrelated formatting changes.

Kratel is licensed under GPL-3.0. By submitting a contribution, you agree that it can be distributed under this project license.
