> [!IMPORTANT]
> This README is intended to be read by humans.
# herdr-modkit

A collection of herdr mods. Take what you want, leave what you don't
## Packages

| Package                                                         | Stability           | What it does                                                                                                             |
| --------------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| [daily&#8209;driver&#8209;layout](packages/daily-driver-layout) | In&nbsp;Development | A custom layout that uses the sidebar for navigation instead of tabs. Includes `agent-usage-gui` as part of the sidebar. |
| [agent&#8209;usage&#8209;gui](packages/agent-usage-gui)         | In&nbsp;Development | Track quotas, pace, tokens, projects, models, and activity across various agentic CLIs and subscriptions.                |
| [quota&#8209;lab](packages/quota-lab)                           | Experimental        | Estimate how much your subscription is really worth.                                                                     |

## Quickstart

Clone the repository:

```sh
git clone https://github.com/AndrewHaisting/herdr-modkit.git
```

Install packages you want:

```sh
./herdr-modkit install daily-driver-layout   # includes agent-usage-gui
./herdr-modkit install agent-usage-gui       # standalone usage GUI
./herdr-modkit install quota-lab
```

To update linked files, run this from the repository directory.

```sh
git pull
```
