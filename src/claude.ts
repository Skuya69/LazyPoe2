/** What to add to the Claude app's claude_desktop_config.json: it then starts this program itself. */
export const claudeConnection = (program: string) => JSON.stringify({ mcpServers: { lazypoe2: { command: program, args: ["--mcp"] } } }, null, 2);
