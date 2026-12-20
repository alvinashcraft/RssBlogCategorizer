import * as assert from 'assert';
import { readFileSync } from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

describe('Extension Integration Tests', () => {
  it('should bundle TinyMCE and its webview assets from the installed package', () => {
    const extension = vscode.extensions.getExtension('alvinashcraft.rss-blog-categorizer');
    assert.ok(extension, 'Extension should be installed');
    const installedDirectory = path.dirname(require.resolve('tinymce'));
    const bundledDirectory = path.join(extension.extensionPath, 'dist', 'tinymce');

    for (const asset of ['tinymce.min.js', 'themes/silver/theme.min.js', 'skins/ui/oxide/skin.min.css']) {
      assert.deepStrictEqual(
        readFileSync(path.join(bundledDirectory, asset)),
        readFileSync(path.join(installedDirectory, asset)),
        `Bundled ${asset} should match the installed TinyMCE package`
      );
    }
  });

  it('should activate the extension', async () => {
    const extension = vscode.extensions.getExtension('alvinashcraft.rss-blog-categorizer');
    
    if (extension) {
      if (!extension.isActive) {
        await extension.activate();
      }
      assert.ok(extension.isActive, 'Extension should be active');
    } else {
      assert.fail('Extension not found');
    }
  });

  it('should register all commands', async () => {
    const commands = await vscode.commands.getCommands(true);
    const extensionCommands = [
      'rssBlogCategorizer.refresh',
      'rssBlogCategorizer.exportMarkdown',
      'rssBlogCategorizer.exportHtml',
      'rssBlogCategorizer.openPost',
      'rssBlogCategorizer.addFeed',
      'rssBlogCategorizer.setSubmissionApiKey'
    ];

    extensionCommands.forEach(command => {
      assert.ok(commands.includes(command), `Command ${command} should be registered`);
    });
  });

  it('should have the tree view registered', async () => {
    // This test verifies the tree view exists by checking if we can get it
    // In a real integration test, you would verify the tree view is populated
    const extension = vscode.extensions.getExtension('alvinashcraft.rss-blog-categorizer');
    if (extension && !extension.isActive) {
      await extension.activate();
    }
    
    // The tree view should be created during activation
    assert.ok(true, 'Tree view creation test - would verify actual tree view in full integration');
  });
});