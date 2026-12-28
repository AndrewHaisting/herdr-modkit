# Daily Driver Layout

Build a desktop layout for switching between projects and their active agents. Use the current Herdr theme. The preview illustrates the arrangement with fictional sessions.

Use a collapsible 268 px left column with a draggable brand and search bar, a scrolling directory tree, Agent Usage in side mode and Herdr’s built-in machine selector and Settings gear in a 32 px footer. Group directories by machine. List each agent and terminal under the Git checkout or folder it is running in, and move it when it changes directory. Nest worktrees under their main checkout and sub-agents under their parent. Show activity, context, model, effort and branch changes close to each agent. Support drag ordering of agents, directories and machines, and keep the active item visible. Right-clicking an agent or terminal offers pin, mark unread, rename and close. Ask before closing anything pinned.

Start the terminal area at the top without a tab strip. Show the tab title and each pane’s sidebar icon in its header. Use rounded panes with a visible header, an accent focus border and 8 px gaps. Keep the shipped workspace status strip below. Omit the Files and Changes panel.

Use the folder picker to open local directories and open shells at the root of the focused terminal's directory. Keep opening remote directories native. Install the sibling agent-usage-gui package for the quota widget. Read README.md for shortcuts, local tools, Git fetches and the optional runtime data supplied by Antigravity.
