import * as vscode from 'vscode';
import * as path from 'path';
import * as fs from 'fs';

export class EditorManager {
    private panel: vscode.WebviewPanel | undefined;
    private context: vscode.ExtensionContext;
    private resolvePromise: ((value: string | undefined) => void) | undefined;
    private originalDocumentUri: vscode.Uri | undefined;
    private editorType: 'html' | 'markdown' = 'html';
    
    constructor(context: vscode.ExtensionContext) {
        this.context = context;
    }
    
    public async openEditor(content: string, metadata?: { fileName?: string; fileType?: 'html' | 'markdown' }): Promise<string | undefined> {
        this.editorType = metadata?.fileType || 'html';
        // Save reference to the currently active document
        const activeEditor = vscode.window.activeTextEditor;
        if (activeEditor) {
            this.originalDocumentUri = activeEditor.document.uri;
        }

        return new Promise((resolve) => {
            this.resolvePromise = resolve;

            if (this.panel) {
                this.panel.reveal(vscode.ViewColumn.One);
                this.updateContent(content);
            } else {
                this.createPanel(content, metadata);
            }
        });
    }

    /**
     * URI of the document currently loaded into the WYSIWYG editor panel,
     * or undefined when the panel is closed. Used by commands that operate
     * on the file backing the panel when no text editor is active.
     */
    public getCurrentFileUri(): vscode.Uri | undefined {
        return this.panel ? this.originalDocumentUri : undefined;
    }

    /**
     * Programmatically close the WYSIWYG editor panel if it is currently open.
     * Returns true if a panel was disposed, false if no panel was open.
     */
    public closePanel(): boolean {
        if (!this.panel) {
            return false;
        }
        this.panel.dispose();
        return true;
    }
    
    private createPanel(content: string, metadata?: { fileName?: string; fileType?: 'html' | 'markdown' }): void {
        const editorTypeLabel = this.editorType === 'markdown' ? 'Markdown' : 'HTML';
        const title = metadata?.fileName ? vscode.l10n.t('Editing: {0}', metadata.fileName) : vscode.l10n.t('Dew Drop {0} Editor', editorTypeLabel);
        
        this.panel = vscode.window.createWebviewPanel(
            'dewDropEditor',
            title,
            vscode.ViewColumn.One,
            {
                enableScripts: true,
                localResourceRoots: [
                    vscode.Uri.file(this.tinyMceDirectory),
                    vscode.Uri.file(path.join(this.context.extensionPath, 'webview'))
                ],
                retainContextWhenHidden: true
            }
        );
        
        this.panel.webview.html = this.getWebviewContent(content);
        
        // Handle panel visibility changes to restore focus
        this.panel.onDidChangeViewState(
            (e) => {
                if (e.webviewPanel.visible) {
                    // Panel became visible, request focus restoration
                    setTimeout(() => {
                        this.panel?.webview.postMessage({
                            command: 'focusEditor'
                        });
                    }, 200); // Delay to ensure panel is fully rendered
                }
            },
            null,
            this.context.subscriptions
        );
        
        this.panel.webview.onDidReceiveMessage(
            async (message) => {
                switch (message.command) {
                    case 'save':
                        // Save without closing, no formatting
                        await this.saveContent(message.content, false, false);
                        break;
                        
                    case 'saveAndClose':
                        // Save and close the editor, with formatting
                        await this.saveContent(message.content, true, true);
                        break;
                        
                    case 'saveAndPublish':
                        // Save with formatting, then publish
                        try {
                            await this.saveContent(message.content, false, true);
                            await this.saveAndPublishContent(message.content);
                        } catch (error) {
                            // saveContent may throw on failure - ensure panel still cleans up
                            console.error('Save and publish failed during save step:', error);
                            if (this.resolvePromise) {
                                this.resolvePromise(undefined);
                                this.resolvePromise = undefined;
                            }
                            this.panel?.dispose();
                        }
                        break;
                        
                    case 'cancel':
                        if (this.resolvePromise) {
                            this.resolvePromise(undefined);
                            this.resolvePromise = undefined;
                        }
                        if (this.panel) {
                            this.panel.dispose();
                        }
                        break;
                }
            },
            undefined,
            this.context.subscriptions
        );
        
        this.panel.onDidDispose(
            () => {
                if (this.resolvePromise) {
                    this.resolvePromise(undefined);
                    this.resolvePromise = undefined;
                }
                this.panel = undefined;
                this.originalDocumentUri = undefined;
            },
            undefined,
            this.context.subscriptions
        );
    }
    
    private updateContent(content: string): void {
        if (this.panel) {
            this.panel.webview.postMessage({
                command: 'updateContent',
                content: content
            });
        }
    }
    
    private getWebviewContent(content: string): string {
        if (!this.panel) {
            throw new Error('Panel not initialized');
        }
        
        if (this.editorType === 'markdown') {
            return this.getMarkdownWebviewContent(content);
        } else {
            return this.getHtmlWebviewContent(content);
        }
    }
    
    private get tinyMceDirectory(): string {
        return path.join(this.context.extensionPath, 'dist', 'tinymce');
    }

    private getHtmlWebviewContent(htmlContent: string): string {
        if (!this.panel) {
            throw new Error('Panel not initialized');
        }
        
        const tinyMcePath = path.join(this.tinyMceDirectory, 'tinymce.min.js');
        const tinyMceUri = this.panel.webview.asWebviewUri(vscode.Uri.file(tinyMcePath));
        const baseUrl = this.panel.webview.asWebviewUri(
            vscode.Uri.file(this.tinyMceDirectory)
        ).toString();
        
        // Extract only the body content from the HTML file
        const bodyContent = this.extractBodyContent(htmlContent);
        
        // Load webview HTML template
        const templatePath = path.join(this.context.extensionPath, 'webview', 'editor.html');
        let html = fs.readFileSync(templatePath, 'utf8');
        
        // Replace placeholders
        html = html.replace(/{{cspSource}}/g, this.panel.webview.cspSource);
        html = html.replace(/{{tinyMceUri}}/g, tinyMceUri.toString());
        html = html.replace(/{{baseUrl}}/g, baseUrl);
        html = html.replace('{{initialContent}}', this.escapeHtml(bodyContent));
        
        // Replace i18n placeholders
        html = html.replace(/{{i18nLoading}}/g, vscode.l10n.t('Loading editor...'));
        html = html.replace(/{{i18nCancel}}/g, vscode.l10n.t('Cancel'));
        html = html.replace(/{{i18nCancelTooltip}}/g, vscode.l10n.t('Close without saving'));
        html = html.replace(/{{i18nSave}}/g, vscode.l10n.t('Save'));
        html = html.replace(/{{i18nSaveTooltip}}/g, vscode.l10n.t('Save changes to file (keep editor open)'));
        html = html.replace(/{{i18nSaveClose}}/g, vscode.l10n.t('Save & Close'));
        html = html.replace(/{{i18nSaveCloseTooltip}}/g, vscode.l10n.t('Save changes and close editor'));
        html = html.replace(/{{i18nSavePublish}}/g, vscode.l10n.t('Save & Publish'));
        html = html.replace(/{{i18nSavePublishTooltip}}/g, vscode.l10n.t('Save and prepare for WordPress publishing'));
        html = html.replace(/{{i18nUnsavedChanges}}/g, vscode.l10n.t('You have unsaved changes. Are you sure you want to close?'));
        html = html.replace(/{{i18nLastSavedFormat}}/g, vscode.l10n.t('Last saved: {0}', '{time}'));
        
        return html;
    }
    
    private getMarkdownWebviewContent(markdownContent: string): string {
        if (!this.panel) {
            throw new Error('Panel not initialized');
        }
        
        // Detect VS Code theme
        const theme = vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Dark ||
                     vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrast
                     ? 'dark' : 'light';
        
        // Load markdown editor HTML template
        const templatePath = path.join(this.context.extensionPath, 'webview', 'markdown-editor.html');
        let html = fs.readFileSync(templatePath, 'utf8');
        
        // Get URIs for external resources
        const editorCssUri = this.panel.webview.asWebviewUri(
            vscode.Uri.file(path.join(this.context.extensionPath, 'webview', 'markdown-editor.css'))
        );
        const editorJsUri = this.panel.webview.asWebviewUri(
            vscode.Uri.file(path.join(this.context.extensionPath, 'webview', 'markdown-editor.js'))
        );
        
        // Replace placeholders
        html = html.replace(/{{cspSource}}/g, this.panel.webview.cspSource);
        // Escape HTML for textarea content - this is correct and necessary because the content
        // is inserted into HTML source between <textarea> tags. The browser automatically unescapes
        // it when JavaScript reads textarea.value, preserving all markdown syntax including
        // angle brackets in code blocks, HTML entities, etc.
        html = html.replace('{{initialContent}}', this.escapeHtml(markdownContent));
        html = html.replace('{{theme}}', theme);
        html = html.replace('{{editorCssPath}}', editorCssUri.toString());
        html = html.replace('{{editorJsPath}}', editorJsUri.toString());
        
        // Replace i18n placeholders (HTML template)
        html = html.replace(/{{i18nLoading}}/g, vscode.l10n.t('Loading Editor...'));
        html = html.replace(/{{i18nCancel}}/g, vscode.l10n.t('Cancel'));
        html = html.replace(/{{i18nCancelTooltip}}/g, vscode.l10n.t('Close without saving'));
        html = html.replace(/{{i18nSave}}/g, vscode.l10n.t('Save'));
        html = html.replace(/{{i18nSaveTooltip}}/g, vscode.l10n.t('Save changes to file (keep editor open)'));
        html = html.replace(/{{i18nSaveClose}}/g, vscode.l10n.t('Save & Close'));
        html = html.replace(/{{i18nSaveCloseTooltip}}/g, vscode.l10n.t('Save changes and close editor'));
        html = html.replace(/{{i18nSavePublish}}/g, vscode.l10n.t('Save & Publish'));
        html = html.replace(/{{i18nSavePublishTooltip}}/g, vscode.l10n.t('Save and prepare for WordPress publishing'));
        // Replace i18n placeholders (data attributes for external JS)
        html = html.replace(/{{i18nEditorLoadingError}}/g, this.escapeHtml(vscode.l10n.t('Editor Loading Error')));
        html = html.replace(/{{i18nRetry}}/g, this.escapeHtml(vscode.l10n.t('Retry')));
        html = html.replace(/{{i18nFailedToLoadMarkdownEditor}}/g, this.escapeHtml(vscode.l10n.t('Failed to load the markdown editor. Please check your internet connection and try again.')));
        html = html.replace(/{{i18nFailedToInitMarkdownEditor}}/g, this.escapeHtml(vscode.l10n.t('Failed to initialize the markdown editor: {0}', '{error}')));
        html = html.replace(/{{i18nLastSavedFormat}}/g, this.escapeHtml(vscode.l10n.t('Last saved: {0}', '{time}')));
        
        return html;
    }
    
    private extractBodyContent(htmlContent: string): string {
        // Extract content between <body> tags
        const bodyStartMatch = htmlContent.match(/<body[^>]*>/i);
        const bodyEndMatch = htmlContent.match(/<\/body>/i);
        
        if (bodyStartMatch && bodyEndMatch) {
            const bodyStartIndex = bodyStartMatch.index! + bodyStartMatch[0].length;
            const bodyEndIndex = bodyEndMatch.index!;
            return htmlContent.substring(bodyStartIndex, bodyEndIndex).trim();
        }
        
        // If no body tags found, return the whole content
        return htmlContent;
    }
    
    private async saveContent(content: string, closeAfterSave: boolean = false, formatAfterSave: boolean = false): Promise<void> {
        if (!this.originalDocumentUri) {
            const error = vscode.l10n.t('No document to save to.');
            console.error(error);
            vscode.window.showErrorMessage(error);
            return;
        }
        
        try {
            // Open the document
            const document = await vscode.workspace.openTextDocument(this.originalDocumentUri);
            const originalContent = document.getText();
            
            let newContent: string;
            
            if (this.editorType === 'markdown') {
                // For markdown files, replace entire content
                newContent = content;
            } else {
                // For HTML files, find the body tags and replace only the content between them
                const bodyStartMatch = originalContent.match(/<body[^>]*>/i);
                const bodyEndMatch = originalContent.match(/<\/body>/i);
                
                if (bodyStartMatch && bodyEndMatch) {
                    // HTML file with proper structure - replace only body content
                    const bodyStartIndex = bodyStartMatch.index! + bodyStartMatch[0].length;
                    const bodyEndIndex = bodyEndMatch.index!;
                    
                    const beforeBody = originalContent.substring(0, bodyStartIndex);
                    const afterBody = originalContent.substring(bodyEndIndex);
                    newContent = beforeBody + '\n' + content + '\n' + afterBody;
                } else {
                    // HTML fragment without body tags - replace entire content
                    newContent = content;
                }
            }
            
            // Create an edit to replace all content
            const edit = new vscode.WorkspaceEdit();
            const fullRange = new vscode.Range(
                document.positionAt(0),
                document.positionAt(originalContent.length)
            );
            edit.replace(this.originalDocumentUri, fullRange, newContent);
            
            // Apply the edit and save
            const success = await vscode.workspace.applyEdit(edit);
            if (success) {
                await document.save();
                
                // Format the document only if requested (on close/publish)
                if (formatAfterSave) {
                    await this.formatDocument(document);
                }
                
                if (closeAfterSave && this.resolvePromise) {
                    this.resolvePromise(content);
                    this.resolvePromise = undefined;
                    this.panel?.dispose();
                }
            } else {
                throw new Error('Failed to apply changes');
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            console.error('Failed to save changes:', errorMessage, error);
            vscode.window.showErrorMessage(vscode.l10n.t('Failed to save changes: {0}', errorMessage));
            throw error; // Re-throw to let caller handle if needed
        }
    }
    
    private async formatDocument(document: vscode.TextDocument): Promise<void> {
        try {
            // Skip formatting for markdown files
            if (this.editorType === 'markdown') {
                return;
            }
            
            // Get HTML formatting settings
            const config = vscode.workspace.getConfiguration('html.format');
            const originalWrapAttributes = config.get('wrapAttributes');
            const originalWrapLineLength = config.get('wrapLineLength');
            
            // Temporarily update settings to prevent aggressive wrapping
            await config.update('wrapAttributes', 'preserve', vscode.ConfigurationTarget.Global);
            await config.update('wrapLineLength', 0, vscode.ConfigurationTarget.Global);
            
            try {
                // Format the document using the formatting API without showing it
                const edits = await vscode.commands.executeCommand<vscode.TextEdit[]>(
                    'vscode.executeFormatDocumentProvider',
                    document.uri,
                    { tabSize: 4, insertSpaces: true }
                );
                
                if (edits && edits.length > 0) {
                    const workspaceEdit = new vscode.WorkspaceEdit();
                    workspaceEdit.set(document.uri, edits);
                    await vscode.workspace.applyEdit(workspaceEdit);
                    await document.save();
                }
            } finally {
                // Restore original settings
                await config.update('wrapAttributes', originalWrapAttributes, vscode.ConfigurationTarget.Global);
                await config.update('wrapLineLength', originalWrapLineLength, vscode.ConfigurationTarget.Global);
            }
        } catch (error) {
            // Formatting might fail if no formatter is available, but that's okay
            console.log('Could not format document:', error);
        }
    }
    
    private async saveAndPublishContent(content: string): Promise<void> {
        // First ensure we save the content
        await this.saveContent(content);
        
        // Trigger WordPress publishing
        const result = await vscode.window.showInformationMessage(
            vscode.l10n.t('Content saved! Would you like to publish to WordPress?'),
            vscode.l10n.t('Yes'),
            vscode.l10n.t('No')
        );
        
        if (result === vscode.l10n.t('Yes') && this.originalDocumentUri) {
            try {
                // Ensure the original document is open and active before publishing
                const document = await vscode.workspace.openTextDocument(this.originalDocumentUri);
                await vscode.window.showTextDocument(document);
                
                // Now execute the publish command - it will find the active editor
                await vscode.commands.executeCommand('rssBlogCategorizer.publishToWordpress');
            } catch (error) {
                vscode.window.showErrorMessage(vscode.l10n.t('Failed to open document for publishing: {0}', String(error)));
            }
        }
        
        // Close the editor after the publish workflow is complete (or cancelled)
        // Resolve with undefined to suppress the generic 'Content updated successfully!' message
        // in the caller - the publish workflow already provides its own feedback
        if (this.resolvePromise) {
            this.resolvePromise(undefined);
            this.resolvePromise = undefined;
        }
        this.panel?.dispose();
    }
    
    private escapeHtml(html: string): string {
        return html
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }
}
