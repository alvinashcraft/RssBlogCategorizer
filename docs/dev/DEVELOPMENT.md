# Development Guide

This guide contains developer-specific instructions for building, testing, and contributing to the Dev Feed Curator extension.

## Prerequisites

- Node.js 22 or later (required by `@vscode/vsce` 4.x and `ovsx`)
- Visual Studio Code
- TypeScript

## Development Setup

### Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/alvinashcraft/RssBlogCategorizer.git
   cd RssBlogCategorizer
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Compile TypeScript:
   ```bash
   npm run compile
   ```

4. Watch for changes during development:
   ```bash
   npm run watch
   ```

### Installation from Source

1. Clone this repository
2. Run `npm install` to install dependencies
3. Run `npm run compile` to build the extension
4. Press `F5` to launch a new Extension Development Host window

## File Structure

```text
src/
├── extension.ts        # Main extension entry point
├── rssProvider.ts     # RSS parsing and tree data provider
├── exportManager.ts   # HTML/Markdown export functionality
└── wordpressManager.ts # WordPress REST API publishing
l10n/
├── bundle.l10n.json    # Runtime default (English) localization bundle
├── bundle.l10n.es.json # Runtime Spanish localization bundle
├── bundle.l10n.de.json # Runtime German localization bundle
├── bundle.l10n.fr.json # Runtime French localization bundle
├── bundle.l10n.it.json # Runtime Italian localization bundle
├── bundle.l10n.pt.json # Runtime Portuguese localization bundle
├── bundle.l10n.nl.json # Runtime Dutch localization bundle
└── bundle.l10n.sv.json # Runtime Swedish localization bundle
package.nls.json        # Extension manifest default (English) localization
package.nls.es.json     # Extension manifest Spanish localization
package.nls.de.json     # Extension manifest German localization
package.nls.fr.json     # Extension manifest French localization
package.nls.it.json     # Extension manifest Italian localization
package.nls.pt.json     # Extension manifest Portuguese localization
package.nls.nl.json     # Extension manifest Dutch localization
package.nls.sv.json     # Extension manifest Swedish localization
categories.json        # Category configuration
books.json            # Book recommendations for exports
package.json          # Extension manifest
```

## Localization

Version 3.7.0 introduced localized UI support for English and Spanish. Version 3.8.0 expanded support to include German, French, Italian, and Portuguese. Version 3.10.0 added initial Dutch and Swedish locale files.

### Supported Languages

The extension includes 8 locale bundles:
- English (en) - Default
- Spanish (es / Español)
- German (de / Deutsch)
- French (fr / Français)
- Italian (it / Italiano)
- Portuguese (pt / Português)
- Dutch (nl / Nederlands) - Initial locale file
- Swedish (sv / Svenska) - Initial locale file

### Localization Surfaces

- `package.json` contribution strings use `%key%` and resolve via `package.nls*.json`
- TypeScript runtime strings use `vscode.l10n.t()` and resolve via `l10n/bundle.l10n*.json`
- Webview editor controls use template placeholders injected from `editorManager.ts`

### Adding or Updating Localized Strings

1. Add or update the English source string in code (`vscode.l10n.t(...)`) or `package.json` key references
2. Add corresponding entries in all language files:
  - `l10n/bundle.l10n.json`, `l10n/bundle.l10n.es.json`, `l10n/bundle.l10n.de.json`, `l10n/bundle.l10n.fr.json`, `l10n/bundle.l10n.it.json`, `l10n/bundle.l10n.pt.json`, `l10n/bundle.l10n.nl.json`, `l10n/bundle.l10n.sv.json` for runtime strings
  - `package.nls.json`, `package.nls.es.json`, `package.nls.de.json`, `package.nls.fr.json`, `package.nls.it.json`, `package.nls.pt.json`, `package.nls.nl.json`, `package.nls.sv.json` for contribution metadata
3. For webview text, update placeholders in:
  - `webview/editor.html` and/or `webview/markdown-editor.html`
  - Replacement logic in `src/editorManager.ts`
4. Run `npm run compile` and verify UI in all display languages

### Localization Documentation

See `docs/LOCALIZATION.md` for comprehensive localization documentation and `docs/LOCALIZATION_TESTING.md` for testing procedures.

## Testing

The extension includes comprehensive unit and integration tests.

### Running Tests

```bash
# Run unit tests (recommended for development)
npm run test:unit

# Run all tests including integration tests
npm test

# Compile and run unit tests
npm run compile-tests
npm run test:unit:compiled
```

### Test Structure

- `src/test/unit/` - Unit tests for individual components
- `src/test/suite/` - Integration tests in VS Code environment  
- `src/test/mocks/` - Mock data and VS Code API implementations

See [src/test/README.md](src/test/README.md) for detailed testing documentation.

### Manual Testing

1. Press `F5` to launch Extension Development Host
2. Test the extension functionality
3. Check the Debug Console for logs

## Building VSIX Package

The Marketplace icon, `images/rssBlogIcon.png`, is a 256 x 256 PNG.
Keep it below the Marketplace's 1024 KB file-size limit when replacing it.
Run `npm run test:basic` to check the configured icon's size and dimensions.
After changing the icon, rebuild the VSIX; existing packages retain the old image.

```bash
# Install dependencies (includes local @vscode/vsce from package.json)
npm install

# Package the extension with local VSCE
npm run vsce:package
```

For dependency-only updates, run `npm run compile`, `npm run test:basic`,
and `npm run vsce:package`. The basic tests cover RSS and Atom XML parsing
contracts as well as Marketplace assets. Packaging builds a local VSIX
without publishing it.

The project intentionally ignores `package-lock.json`. Update dependency
minimums in `package.json` so clean installs receive the intended fixes.

## Publishing

Releases are published to both the VS Code Marketplace and the Open VSX
Registry by the [Publish Extension](../../.github/workflows/publish.yml)
GitHub Actions workflow using **Trusted Publishing** (OpenID Connect). No
Personal Access Tokens are stored in the repository: each registry exchanges
the workflow's short-lived GitHub OIDC token for a publishing credential that
expires within minutes.

### Publishing a release

1. Update the version in `package.json` and merge the release PR into `main`.
1. Create a GitHub release with a tag matching the version (for example,
   `v3.12.0`). Mark it as a pre-release to publish a pre-release build.
1. Publishing the release triggers the workflow, which installs dependencies,
   runs `npm run test:basic`, packages the VSIX, publishes it to the
   Marketplace (`vsce publish --oidc`), then to Open VSX
   (`ovsx publish --trusted-publishing`), and attaches the VSIX to the release.

The workflow fails if the release tag doesn't match `package.json`. It can
also be started manually from the **Actions** tab (`workflow_dispatch`), with
an optional pre-release toggle; manual runs upload the VSIX as a workflow
artifact instead of a release asset.

If publishing or release attachment fails, choose **Re-run failed jobs** in
the original workflow run. Successful jobs are not repeated, and the remaining
jobs download the original VSIX. Do not start a new run to recover a partially
published release.

### Trusted Publishing configuration

Both registry publishing jobs run in the `publish` GitHub environment. Approve
deployment requests if prompted. Both registries have a trusted-publisher
policy with these values:

| Field | Value |
| ----- | ----- |
| Repository owner | `alvinashcraft` |
| Repository | `RssBlogCategorizer` |
| Workflow | `publish.yml` |
| Environment | `publish` |

Policies are managed on the Marketplace publisher's **Trusted Publishing**
page (<https://marketplace.visualstudio.com/manage>) and under Open VSX
**Settings > Trusted Publishers**. Renaming the workflow file or environment
requires updating both policies.

If a publish fails with an authentication error, check that the job has
`id-token: write`, that the policy values match exactly, and that `publisher`
in `package.json` is the Marketplace publisher ID (`alvinashcraft`).

### Local publishing (fallback)

The npm scripts below still publish from a local machine using Personal
Access Tokens read from `VSCE_PAT` (VS Code Marketplace) and `OVSX_PAT`
(Open VSX). Marketplace publishing with a global Azure DevOps PAT stops
working on January 27, 2027; use the Trusted Publishing workflow instead.

```bash
# Publish to the VS Code Marketplace only (uses VSCE_PAT)
npm run vsce:publish

# Publish to the Open VSX Registry only (uses OVSX_PAT)
npm run ovsx:publish

# Publish to both marketplaces from a single .vsix
npm run vsce:package
npm run publish:all
```

`publish:all` runs [scripts/publish-all.mjs](../../scripts/publish-all.mjs), which locates the most recent `rss-blog-categorizer-*.vsix` in the repo root and uploads that exact artifact to the VS Code Marketplace (via `vsce publish --packagePath`) and then to Open VSX (via `ovsx publish`). It fails fast: if the Marketplace publish fails, Open VSX is skipped so the registries don't drift out of sync. Pre-release variants (`vsce:package:prerelease`, `vsce:publish:prerelease`, `ovsx:publish:prerelease`, `publish:all:prerelease`) are also provided.

## Configuration Schema

The extension uses the following configuration schema:

```json
{
  "rssBlogCategorizer.feedUrl": {
    "type": "string",
    "default": "https://dev.to/feed",
    "description": "Single RSS feed URL to monitor"
  },
  "rssBlogCategorizer.recordCount": {
    "type": "number", 
    "default": 100,
    "minimum": 10,
    "maximum": 500,
    "description": "Number of records to retrieve from RSS feed"
  },
  "rssBlogCategorizer.minimumDateTime": {
    "type": "string",
    "default": "",
    "description": "Minimum datetime for blog posts in UTC (ISO format)"
  },
  "rssBlogCategorizer.refreshInterval": {
    "type": "number",
    "default": 30,
    "description": "Refresh interval in minutes"
  },
  "rssBlogCategorizer.enableAutoRefresh": {
    "type": "boolean",
    "default": false,
    "description": "Enable automatic refresh of RSS feed data"
  },
  "rssBlogCategorizer.useNewsblurApi": {
    "type": "boolean",
    "default": false,
    "description": "Use NewsBlur API for enhanced functionality"
  },
  "rssBlogCategorizer.wordpressBlogUrl": {
    "type": "string",
    "default": "",
    "description": "WordPress blog URL for publishing"
  },
  "rssBlogCategorizer.wordpressUsername": {
    "type": "string",
    "default": "",
    "description": "WordPress username for publishing"
  },
  "rssBlogCategorizer.wordpressCategories": {
    "type": "array",
    "default": ["Daily Links", "Development"],
    "description": "Default WordPress categories for published posts"
  },
  "rssBlogCategorizer.openLinksInNewTab": {
    "type": "boolean",
    "default": false,
    "description": "Open links in a new browser tab when clicked"
  }
}
```

## Customizing Categories

Edit the `categories.json` file to customize post categorization:

```json
{
  "categories": {
    "Web Development": [
      "javascript", "react", "vue", "angular", "typescript"
    ],
    "AI": [
      "ai", "machine learning", "openai", "copilot"
    ]
  },
  "defaultCategory": "General"
}
```

**How it works:**

- Categories are checked in JSON order (first match wins)
- Only post titles are searched (case-insensitive)
- Unmatched posts go to the default category

See [CATEGORIES.md](CATEGORIES.md) for detailed configuration instructions.

## Available Scripts

| Script | Description |
|--------|-------------|
| `npm run compile` | Compile TypeScript to JavaScript |
| `npm run watch` | Watch for changes and recompile |
| `npm run package` | Build production package |
| `npm run vscode:prepublish` | Pre-publish script (runs package) |
| `npm run vsce:package` | Build a `.vsix` package with `@vscode/vsce` |
| `npm run vsce:package:prerelease` | Build a pre-release `.vsix` |
| `npm run vsce:publish` | Publish to the VS Code Marketplace (uses `VSCE_PAT`) |
| `npm run vsce:publish:prerelease` | Publish a pre-release to the VS Code Marketplace |
| `npm run ovsx:publish` | Publish to the Open VSX Registry (uses `OVSX_PAT`) |
| `npm run ovsx:publish:prerelease` | Publish a pre-release to Open VSX |
| `npm run publish:all` | Publish the latest local `.vsix` to both registries |
| `npm run publish:all:prerelease` | Publish a pre-release `.vsix` to both registries |

## Contributing

We welcome contributions! Here's how to get started:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Code Style

- Follow existing TypeScript conventions
- Use meaningful variable and function names
- Add comments for complex logic
- Ensure proper error handling

### Testing Guidelines

- Test all new features thoroughly
- Verify the extension works in both development and packaged modes
- Check that configuration changes work as expected
- Validate export functionality with different feed formats
- Test WordPress publishing with different authentication methods

## Troubleshooting

### Common Issues

1. **Extension not loading**: Check the Debug Console for errors
2. **Feed parsing errors**: Verify RSS feed URL and format
3. **Export failures**: Ensure proper file permissions in target directory

### Debug Mode

Press `F5` to launch the Extension Development Host with debug capabilities:

- Set breakpoints in TypeScript files
- Use `console.log()` for debugging output
- Check the Debug Console for extension logs

## Release Process

1. Update version in `package.json`
2. Update CHANGELOG if applicable
3. Run tests to ensure everything works
4. Build VSIX package: `npm run vsce:package`
5. Test the packaged extension
6. Merge to `main` and create a GitHub release tagged `v<version>`; the
   [Publish Extension](../../.github/workflows/publish.yml) workflow publishes
   to both registries and attaches the VSIX (see [Publishing](#publishing))

## Architecture Overview

The extension follows a modular architecture:

- **extension.ts**: Entry point, registers commands and providers
- **rssProvider.ts**: Handles RSS feed parsing and tree view data
- **exportManager.ts**: Manages HTML and Markdown export functionality
- **wordpressManager.ts**: Handles WordPress REST API publishing and authentication

The extension uses VS Code's TreeDataProvider API to display categorized posts, integrates with the workspace file system for exports, and provides secure WordPress publishing via REST API.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
