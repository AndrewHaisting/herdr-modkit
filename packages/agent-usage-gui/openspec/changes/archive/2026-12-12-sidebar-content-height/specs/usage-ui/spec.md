## ADDED Requirements

### Requirement: Content-driven sidebar block height

When mounted in a Herdr layout block, the sidebar usage widget SHALL request a block height that fits its rendered content and padding in both expanded and collapsed modes. It SHALL express the requested height in layout pixels and target the block identified by `props.block`, defaulting to `agent-usage-gui`.

#### Scenario: A quota pool appears or disappears

- **WHEN** the visible quota pools change in expanded mode
- **THEN** the widget updates its block height to fit the current rows and padding

#### Scenario: Sidebar mode changes

- **WHEN** the sidebar switches between expanded and collapsed modes
- **THEN** the widget fits the block to the content and padding of the current mode

#### Scenario: Widget uses a custom block ID

- **WHEN** the widget is configured with `props.block` matching its layout block ID
- **THEN** the widget applies its measured height to that block
